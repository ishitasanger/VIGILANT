import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const target = env.BACKEND_URL || 'http://127.0.0.1:8000';
  return {
    plugins: [react()],
    // The dev server forwards /api to FastAPI, so no CORS setup is needed.
    // preview.proxy inherits this, so `npm run preview` works the same way.
    server: {
      proxy: {
        '/api': target,
        '/openapi.json': target,
        '/backend-health': { target, rewrite: () => '/' },
      },
    },
  };
});
