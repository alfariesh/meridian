import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import netlify from "@netlify/vite-plugin";

// The Netlify plugin emulates Functions and the local Netlify Database in dev,
// so `pnpm dev` behaves like production without wrapping it in `netlify dev`.
// This app has no Edge Functions or Netlify Server, so those emulators stay off.
export default defineConfig({
  plugins: [
    react(),
    netlify({
      edgeFunctions: { enabled: false },
      server: { enabled: false },
      blobs: { enabled: false },
      images: { enabled: false },
    }),
  ],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
  },
});
