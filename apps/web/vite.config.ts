import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The dev server forwards the API and the WebSocket to apps/server, so the browser
// sees a single origin and the login cookie just works.
const server = process.env.VITE_API_PROXY ?? 'http://127.0.0.1:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': server,
      '/socket.io': { target: server, ws: true },
      // Voz e vídeo das aulas: LiveKit do docker-compose.yml.
      '/rtc': { target: 'http://127.0.0.1:7880', ws: true },
    },
  },
})
