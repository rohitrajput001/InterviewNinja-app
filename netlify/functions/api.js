const http = require("node:http");
const { initializeApp } = require("../../index");

// Keep one local Express listener for each warm function instance.
let listener;
function getListener() {
  if (!listener) {
    listener = initializeApp().then((app) => new Promise((resolve, reject) => {
      const server = app.listen(0, "127.0.0.1", () => resolve(server));
      server.once("error", reject);
      server.unref();
    })).catch((error) => {
      listener = undefined;
      throw error;
    });
  }
  return listener;
}

function applicationPath(event) {
  let path = event.path || "/";
  const prefix = "/.netlify/functions/api";
  if (path.startsWith(prefix)) {
    const suffix = path.slice(prefix.length) || "/";
    path = suffix === "/ping" ? "/ping" : `/api${suffix}`;
  }
  const query = event.rawQueryString || new URLSearchParams(event.queryStringParameters || {}).toString();
  return query ? `${path}?${query}` : path;
}

exports.handler = async (event, context) => {
  if (context) context.callbackWaitsForEmptyEventLoop = false;
  const server = await getListener();
  const body = event.body ? Buffer.from(event.body, event.isBase64Encoded ? "base64" : "utf8") : undefined;
  const headers = { ...event.headers };
  for (const name of Object.keys(headers)) {
    if (["content-length", "transfer-encoding", "connection"].includes(name.toLowerCase())) delete headers[name];
  }
  if (body) headers["content-length"] = String(body.length);

  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: "127.0.0.1",
      port: server.address().port,
      method: event.httpMethod || "GET",
      path: applicationPath(event),
      headers,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => {
        const resultHeaders = {};
        const multiValueHeaders = {};
        for (const [name, value] of Object.entries(response.headers)) {
          if (value === undefined || ["connection", "transfer-encoding", "content-length"].includes(name)) continue;
          if (Array.isArray(value)) multiValueHeaders[name] = value;
          else resultHeaders[name] = String(value);
        }
        resolve({
          statusCode: response.statusCode || 500,
          headers: resultHeaders,
          multiValueHeaders,
          body: Buffer.concat(chunks).toString("base64"),
          isBase64Encoded: true,
        });
      });
    });
    request.on("error", reject);
    request.end(body);
  });
};
