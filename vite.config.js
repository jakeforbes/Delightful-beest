import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build works on any host or sub-path.
  base: './',
  server: {
    host: true, // reachable from a phone on the same Wi-Fi
  },
  build: {
    chunkSizeWarningLimit: 6000, // Rapier ships its physics engine inline
  },
});
