const { timingSafeEqual } = require("node:crypto");
const { logAuditEvent } = require("./audit-log");

function getAccessAccounts() {
  const configuredAccounts = process.env.APP_ACCESS_USERS_JSON?.trim();
  if (configuredAccounts) {
    try {
      const parsed = JSON.parse(configuredAccounts);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { error: "APP_ACCESS_USERS_JSON must be a JSON object of usernames and access codes." };
      }

      const accounts = Object.entries(parsed).map(([username, value]) => ({
        username: username.trim(),
        password: typeof value === "string" ? value : value?.password,
        role: typeof value === "object" && value ? value.role : "candidate",
      }));
      const normalizedUsernames = accounts.map(({ username }) => username.toLowerCase());
      if (
        accounts.length === 0 ||
        new Set(normalizedUsernames).size !== normalizedUsernames.length ||
        accounts.some(({ username, password }) =>
          !username ||
          username.length > 64 ||
          /[\u0000-\u001f\u007f:]/.test(username) ||
          typeof password !== "string" ||
          !password ||
          !["candidate", "mentor", "recruiter", "admin"].includes(accounts.find((item) => item.username === username)?.role)
        )
      ) {
        return { error: "APP_ACCESS_USERS_JSON contains an invalid account." };
      }

      return { accounts };
    } catch {
      return { error: "APP_ACCESS_USERS_JSON is not valid JSON." };
    }
  }

  const legacyPassword = process.env.APP_ACCESS_PASSWORD;
  return legacyPassword
    ? { accounts: [{ username: "interview", password: legacyPassword, role: "candidate" }] }
    : { accounts: [] };
}

function isLoopbackAddress(address = "") {
  return address === "127.0.0.1" || address === "::1" || address.startsWith("::ffff:127.");
}

function isLoopbackHost(host = "") {
  const hostname = host.toLowerCase().replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

function createAccessGate() {
  return (request, response, next) => {
    const requestPath = request.path || request.url?.split("?")[0];

    if (request.method === "GET" && requestPath === "/ping") return next();
    const redirectFavicon = () => {
      if (request.method !== "GET" || requestPath !== "/favicon.ico") return false;
      response.statusCode = 302;
      response.setHeader("Location", "/favicon.svg");
      response.end();
      return true;
    };

    const isLocalRequest =
      isLoopbackAddress(request.socket?.remoteAddress) && isLoopbackHost(request.headers.host);
    const access = getAccessAccounts();
    if (access.error) {
      console.error(`[auth] ${access.error}`);
      response.statusCode = 503;
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      return response.end("The access account configuration is invalid.");
    }

    if (access.accounts.length === 0) {
      if (isLocalRequest) {
        return redirectFavicon() || next();
      }
      response.statusCode = 503;
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      return response.end("Configure APP_ACCESS_USERS_JSON before allowing access from other devices.");
    }

    const authorization = request.headers.authorization || "";
    const match = authorization.match(/^Basic\s+([A-Za-z0-9+/]+={0,2})$/i);
    let suppliedUsername = "";
    let suppliedPassword = "";

    if (match) {
      try {
        const credentials = Buffer.from(match[1], "base64").toString("utf8");
        const separator = credentials.indexOf(":");
        if (separator >= 0) {
          suppliedUsername = credentials.slice(0, separator);
          suppliedPassword = credentials.slice(separator + 1);
        }
      } catch {
        suppliedPassword = "";
      }
    }

    const account = access.accounts.find(
      ({ username }) => username.toLowerCase() === suppliedUsername.trim().toLowerCase()
    );
    const expected = Buffer.from(account?.password || "");
    const supplied = Buffer.from(suppliedPassword);
    const passwordMatches = Boolean(account) &&
      supplied.length === expected.length &&
      timingSafeEqual(supplied, expected);

    if (account && passwordMatches) {
      request.user = { username: account.username, role: account.role };
      if (request.method === "GET" && requestPath === "/") {
        logAuditEvent("login_success", { account: account.username });
      }
      return redirectFavicon() || next();
    }

    if (authorization && suppliedUsername.trim()) {
      logAuditEvent("login_failed", {
        account: suppliedUsername.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 64),
      });
    }

    response.statusCode = 401;
    response.setHeader("WWW-Authenticate", 'Basic realm="InterviewNinja", charset="UTF-8"');
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    return response.end("Enter the InterviewNinja access password to continue.");
  };
}

module.exports = { createAccessGate };
