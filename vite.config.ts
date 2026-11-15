import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The import server (server/index.ts) runs on 8787; Vite forwards /api to it.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8787'
    }
  }
});
