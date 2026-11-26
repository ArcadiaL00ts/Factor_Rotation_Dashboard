import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fetchAll } from "./scripts/fetch-core";

// POST /api/refresh reruns the data fetch (each source isolated) so the UI can refresh without a restart.
function refreshApi(): Plugin {
  let running: ReturnType<typeof fetchAll> | null = null;
  return {
    name: "refresh-api",
    configureServer(server) {
      server.middlewares.use("/api/refresh", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end();
        }
        try {
          running ??= fetchAll().finally(() => (running = null));
          const report = await running;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: true, report }));
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), refreshApi()],
  server: { watch: { ignored: ["**/public/data/**"] } },
  worker: { format: "es" },
});
