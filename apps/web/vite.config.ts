import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: "open-forms-site-verification",
      apply: "build",
      transformIndexHtml() {
        if (
          process.env.CF_PAGES !== "1" ||
          process.env.VITE_API_URL !== "https://open-forms.pages.dev"
        ) return [];
        return [
          {
            tag: "meta",
            attrs: {
              name: "google-site-verification",
              content: "helNeK2M4E_5jSNu30BTIQCEBisafKCnuRaz__lVNPs",
            },
            injectTo: "head",
          },
        ];
      },
    },
  ],
  server: {
    proxy: {
      "/api": {
        target:
          loadEnv(mode, process.cwd(), "VITE_").VITE_API_URL ||
          "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
    port: 5173,
    host: "127.0.0.1",
    strictPort: true,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
}));
