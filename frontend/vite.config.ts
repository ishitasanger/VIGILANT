import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react()],
    // The dev server forwards /api to FastAPI, so no CORS setup is needed.
    server: { proxy: { '/api': env.BACKEND_URL || 'http://localhost:8000' } },
  };
});
