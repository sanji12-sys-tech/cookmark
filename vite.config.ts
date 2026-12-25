import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// The import server (server/index.ts) runs on 8787; Vite forwards /api to it.
// `npm run dev:phone` uses mode "phone": it serves https with a self-signed
// certificate, because iPhone only lets https pages share files (the
// "Send to email" button). Accept the warning once on the phone.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'phone' ? [basicSsl()] : [])],
  server: {
    port: 5173,
    proxy: {
      // changeOrigin off: the server must see which address was really opened.
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false }
    }
  }
}));
