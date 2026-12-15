import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ mode }) => {
  const embed = mode === "embed";
  return {
    root: path.resolve(__dirname, "web"),
    base: "./",
    publicDir: embed ? false : path.resolve(__dirname, "public"),
    plugins: [react(), tailwind(), ...(embed ? [viteSingleFile({ removeViteModuleLoader: true })] : [])],
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      outDir: path.resolve(__dirname, embed ? "dist/embed" : "dist/pages"),
      emptyOutDir: true,
      target: "es2022",
      chunkSizeWarningLimit: 6000,
      assetsInlineLimit: embed ? 100_000_000 : 4096,
      cssCodeSplit: !embed,
      sourcemap: false,
      rollupOptions: { input: path.resolve(__dirname, "web", embed ? "embed.html" : "index.html") },
    },
  };
});
