import { defineConfig } from "vite";

// Vite runs inside server.js (middleware mode) during `npm run dev`, so the
// app, the API and HMR all share one port and one HTTPS tunnel.
export default defineConfig({
  root: ".",
  build: { outDir: "dist", emptyOutDir: true },
  server: {
    // IP addresses (phone on the same Wi-Fi) are always allowed. These cover
    // the common tunnels used for phone testing.
    allowedHosts: [
      "localhost",
      ".ngrok-free.app",
      ".ngrok-free.dev",
      ".ngrok.app",
      ".ngrok.io",
      ".trycloudflare.com",
    ],
  },
});
