import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';

// the build's commit, for crash reports (GitHub Actions gives it; locally, git does)
function build() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  // Relative paths, so the build works on any host or sub-path.
  base: './',
  define: {
    __BUILD__: JSON.stringify(build()),
  },
  server: {
    host: true, // reachable from a phone on the same Wi-Fi
  },
  build: {
    chunkSizeWarningLimit: 6000, // Rapier ships its physics engine inline
    // source maps, for reading crash reports' stacks (scripts/crash-stack.mjs): made, but not
    // pointed to from the build, so players never download them
    sourcemap: 'hidden',
  },
});
