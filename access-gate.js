const { timingSafeEqual } = require("node:crypto");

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

    const configuredPassword = process.env.APP_ACCESS_PASSWORD;
    const isLocalRequest =
      isLoopbackAddress(request.socket?.remoteAddress) && isLoopbackHost(request.headers.host);

    if (!configuredPassword) {
      if (isLocalRequest) {
        return redirectFavicon() || next();
      }
      response.statusCode = 503;
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      return response.end("Set APP_ACCESS_PASSWORD before allowing access from other devices.");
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

    const expected = Buffer.from(configuredPassword);
    const supplied = Buffer.from(suppliedPassword);
    const passwordMatches =
      supplied.length === expected.length && timingSafeEqual(supplied, expected);

    if (suppliedUsername === "interview" && passwordMatches) {
      return redirectFavicon() || next();
    }

    response.statusCode = 401;
    response.setHeader("WWW-Authenticate", 'Basic realm="InterviewNinja", charset="UTF-8"');
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    return response.end("Enter the InterviewNinja access password to continue.");
  };
}

module.exports = { createAccessGate };
