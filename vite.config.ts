import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api/payments': {
        target: process.env.VITE_PAYMENT_API_URL || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_PORTAL_API_URL || 'http://localhost:8091',
        changeOrigin: true,
      },
    },
  },
})
