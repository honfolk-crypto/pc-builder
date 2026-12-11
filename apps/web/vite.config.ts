import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the API runs on :3001; in production nginx proxies /api to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
  // The 3D view (three.js, ~600 kB) is its own chunk and loads only when it is first shown.
  build: { chunkSizeWarningLimit: 700 },
});
