const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const store = require("../data-store");
const { createAuthMiddleware, createAuthRouter } = require("../auth");

const secret = "test-jwt-secret-with-at-least-thirty-two-bytes";
let server;
let baseUrl;

before(async () => {
  process.env.NODE_ENV = "test";
  delete process.env.DATABASE_URL;
  await store.initializeDataStore();

  const app = express();
  app.use(express.json());
  app.use("/api/auth", createAuthRouter({ store, secret }));
  app.use("/api", createAuthMiddleware(secret));
  app.get("/api/me", (request, response) => response.json({ user: request.user }));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function post(path, body, cookie) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

test("signup enforces the password minimum and returns a protected session", async () => {
  const shortPassword = await post("/api/auth/signup", {
    username: "testuser",
    email: "testuser@example.com",
    mobile: "+14155550123",
    password: "short123",
  });
  assert.equal(shortPassword.status, 400);

  const response = await post("/api/auth/signup", {
    username: "testuser",
    email: "testuser@example.com",
    mobile: "+14155550123",
    password: "secure-password",
  });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.user.username, "testuser");
  assert.equal("passwordHash" in data.user, false);
  const storedUser = await store.findUserByIdentifier("testuser");
  assert.match(storedUser.passwordHash, /^\$2[aby]\$/);
  assert.notEqual(storedUser.passwordHash, "secure-password");

  const setCookie = response.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  const cookie = setCookie.split(";")[0];
  const sessionResponse = await fetch(`${baseUrl}/api/me`, { headers: { Cookie: cookie } });
  assert.equal(sessionResponse.status, 200);
  assert.equal((await sessionResponse.json()).user.username, "testuser");

  const unauthenticatedResponse = await fetch(`${baseUrl}/api/me`);
  assert.equal(unauthenticatedResponse.status, 401);
});

test("login accepts username, email, and mobile and rejects incorrect passwords", async () => {
  const invalid = await post("/api/auth/login", {
    identifier: "testuser",
    password: "incorrect-password",
  });
  assert.equal(invalid.status, 401);

  for (const identifier of ["testuser", "TESTUSER@example.com", "+1 (415) 555-0123"]) {
    const response = await post("/api/auth/login", { identifier, password: "secure-password" });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.username, "testuser");
  }
});

test("signup rejects duplicate account identifiers", async () => {
  const response = await post("/api/auth/signup", {
    username: "testuser",
    email: "another@example.com",
    mobile: "+14155550999",
    password: "secure-password",
  });
  assert.equal(response.status, 409);
});

test("login attempts are rate limited", async () => {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await post("/api/auth/login", {
      identifier: "missing-user",
      password: "incorrect-password",
    });
    if (attempt < 3) assert.equal(response.status, 401);
    else assert.equal(response.status, 429);
  }
});
