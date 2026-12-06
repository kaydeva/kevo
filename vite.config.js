import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/enterprise-request': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
    watch: {
      // Ignore large media assets so Vite never locks on them
      ignored: ['**/public/*.mp4', '**/public/*.mov', '**/public/frames/**'],
    },
  },
})
