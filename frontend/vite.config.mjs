import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const require = createRequire(import.meta.url);
const { createAccessGate } = require("../access-gate.js");
dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

export default defineConfig({
  plugins: [
    react(),
    {
      name: "interview-access-gate",
      configureServer(server) {
        server.middlewares.use(createAccessGate());
      },
    },
  ],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    allowedHosts: [".trycloudflare.com", ".loca.lt", ".localhost.run", ".app.lhr.life"],
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/ping": "http://127.0.0.1:3000",
    },
  },
});
