import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";

import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const __dirname = dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiProxy = {
    target: env.VITE_API_PROXY_TARGET || "http://localhost:8000",
    changeOrigin: true,
    secure: false,
  };

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        "@": resolve(__dirname, "./src"),
      },
    },
    server: {
      port: 5174,
      proxy: {
        "/health": apiProxy,
        "/registry": apiProxy,
        "/specimens": apiProxy,
        "/atlas": apiProxy,
        "/meshes": apiProxy,
        "/ome-zarr": apiProxy,
      },
    },
  };
});
