const { randomBytes, randomUUID } = require("node:crypto");
const bcrypt = require("bcryptjs");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const jwt = require("jsonwebtoken");

const SESSION_COOKIE = "interviewninja_session";
const SESSION_MAX_AGE = 24 * 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH = "$2b$12$hp5SDWGICMC.hhMuJZls8.0vNWO/QMqRC/7TkGH1hB.Gy2AxlsXCC";
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE_PATTERN = /^\+[1-9]\d{7,14}$/;

function getJwtSecret() {
  const configuredSecret = process.env.JWT_SECRET?.trim();
  if (configuredSecret) {
    if (Buffer.byteLength(configuredSecret) < 32) {
      throw new Error("JWT_SECRET must be at least 32 bytes.");
    }
    return configuredSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be configured in production.");
  }
  return randomBytes(32).toString("hex");
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    mobile: user.mobile,
    role: "candidate",
  };
}

function getCookie(request, name) {
  const prefix = `${name}=`;
  const cookie = (request.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!cookie) return "";
  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return "";
  }
}

function createAuthMiddleware(secret) {
  return (request, response, next) => {
    const token = getCookie(request, SESSION_COOKIE);
    if (!token) return response.status(401).json({ error: "Please sign in to continue." });
    try {
      const claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
      if (
        typeof claims !== "object" ||
        typeof claims.sub !== "string" ||
        typeof claims.username !== "string"
      ) {
        return response.status(401).json({ error: "Your session is invalid. Please sign in again." });
      }
      request.user = {
        id: claims.sub,
        username: claims.username,
        email: typeof claims.email === "string" ? claims.email : "",
        mobile: typeof claims.mobile === "string" ? claims.mobile : "",
        role: "candidate",
      };
      return next();
    } catch {
      return response.status(401).json({ error: "Your session has expired. Please sign in again." });
    }
  };
}

function createAuthRouter({ store, secret, secureCookies = false }) {
  const router = express.Router();
  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many sign-in attempts. Try again in 15 minutes." },
  });

  function setSessionCookie(response, user) {
    const token = jwt.sign({
      username: user.username,
      email: user.email,
      mobile: user.mobile,
      role: "candidate",
    }, secret, {
      algorithm: "HS256",
      subject: user.id,
      expiresIn: "24h",
    });
    response.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: secureCookies,
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
  }

  router.post("/signup", authRateLimit, async (request, response) => {
    const username = typeof request.body?.username === "string" ? request.body.username.trim() : "";
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const mobile = typeof request.body?.mobile === "string"
      ? request.body.mobile.replace(/[\s().-]/g, "")
      : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";

    if (!USERNAME_PATTERN.test(username)) {
      return response.status(400).json({ error: "Username must be 3-32 letters, numbers, or underscores." });
    }
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
      return response.status(400).json({ error: "Enter a valid email address." });
    }
    if (!MOBILE_PATTERN.test(mobile)) {
      return response.status(400).json({ error: "Enter a mobile number with country code, such as +14155552671." });
    }
    if (Array.from(password).length < 9 || Buffer.byteLength(password) > 72) {
      return response.status(400).json({ error: "Password must be at least 9 characters and no more than 72 bytes." });
    }

    try {
      const passwordHash = await bcrypt.hash(password, 12);
      const user = await store.createUser({
        id: randomUUID(),
        username,
        email,
        mobile,
        passwordHash,
      });
      setSessionCookie(response, user);
      return response.status(201).json({ user: publicUser(user) });
    } catch (error) {
      if (error?.code === "23505" || error?.code === "USER_EXISTS") {
        return response.status(409).json({ error: "An account already uses that username, email, or mobile number." });
      }
      console.error("[auth] Signup failed.", error);
      return response.status(503).json({ error: "Could not create your account right now." });
    }
  });

  router.post("/login", authRateLimit, async (request, response) => {
    const identifier = typeof request.body?.identifier === "string"
      ? request.body.identifier.trim()
      : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    if (!identifier || identifier.length > 254 || !password || Buffer.byteLength(password) > 72) {
      return response.status(400).json({ error: "Enter your username, email, or mobile number and password." });
    }

    try {
      const normalizedIdentifier = identifier.startsWith("+")
        ? identifier.replace(/[\s().-]/g, "")
        : identifier.toLowerCase();
      const user = await store.findUserByIdentifier(normalizedIdentifier);
      const passwordMatches = await bcrypt.compare(password, user?.passwordHash || DUMMY_PASSWORD_HASH);
      if (!user || !passwordMatches) {
        return response.status(401).json({ error: "The sign-in details do not match." });
      }

      setSessionCookie(response, user);
      return response.json({ user: publicUser(user) });
    } catch (error) {
      console.error("[auth] Login failed.", error);
      return response.status(503).json({ error: "Could not sign in right now." });
    }
  });

  router.post("/logout", (_request, response) => {
    response.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      secure: secureCookies,
      sameSite: "strict",
      path: "/",
    });
    return response.status(204).end();
  });

  return router;
}

module.exports = { createAuthMiddleware, createAuthRouter, getJwtSecret };
