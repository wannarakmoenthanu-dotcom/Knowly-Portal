import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// ตอนพัฒนา: คำขอที่ขึ้นต้นด้วย /api จะถูกส่งต่อไปที่ Backend (พอร์ต 3000)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
