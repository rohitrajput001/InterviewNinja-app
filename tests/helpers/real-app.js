const net = require("node:net");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const projectRoot = path.resolve(__dirname, "../..");

async function findFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function startRealApp() {
  const port = await findFreePort();
  const url = `http://127.0.0.1:${port}`;
  const output = [];
  const child = spawn(process.execPath, ["index.js"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      DATABASE_URL: "",
      JWT_SECRET: randomBytes(32).toString("hex"),
      NODE_ENV: "test",
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => output.push(chunk.toString()));
  child.stderr.on("data", (chunk) => output.push(chunk.toString()));

  try {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (child.exitCode !== null) {
        throw new Error(`App exited before becoming ready:\n${output.join("")}`);
      }
      try {
        const response = await fetch(`${url}/ping`);
        if (response.ok) return { child, url, output };
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    throw new Error(`App did not become ready:\n${output.join("")}`);
  } catch (error) {
    child.kill();
    throw error;
  }
}

async function stopRealApp(child) {
  if (child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, 5000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill();
  });
}

async function createAccount(baseUrl, details) {
  const response = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(details),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Signup failed (${response.status}): ${JSON.stringify(data)}`);
  return { user: data.user, cookie: response.headers.get("set-cookie").split(";")[0] };
}

async function apiRequest(baseUrl, cookie, route, { method = "GET", body } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      Cookie: cookie,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const responseText = response.status === 204 ? "" : await response.text();
  let data = null;
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { error: responseText };
    }
  }
  return { response, data };
}

module.exports = { apiRequest, createAccount, startRealApp, stopRealApp };
