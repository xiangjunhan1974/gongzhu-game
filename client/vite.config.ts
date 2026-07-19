import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://106.15.79.104:3000',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://106.15.79.104:3000',
        changeOrigin: true,
        ws: true
      }
    }
  }
})
