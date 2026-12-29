import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
const admin = process.env.APP === "admin";
export default defineConfig({
  build: admin ? { outDir: "dist-admin", rollupOptions: { input: "admin.html" } } : {},
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { port: 5173, proxy: { "/trpc": "http://localhost:4000", "/img": "http://localhost:4000" } },
});
