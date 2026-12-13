import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true, // lets phones on the same network open the game
    port: 5173,
    strictPort: true,
    proxy: {
      '/socket.io': { target: 'http://localhost:3001', ws: true },
    },
  },
});
