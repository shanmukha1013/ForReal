import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// The API lives on another host. Opening that connection while the HTML is
// still being read saves the wait in front of the first request.
const preconnectApi = (apiUrl) => ({
  name: 'preconnect-api',
  transformIndexHtml: () => (/^https?:\/\//.test(apiUrl || '')
    ? [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(apiUrl).origin, crossorigin: 'use-credentials' }, injectTo: 'head-prepend' }]
    : []),
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), preconnectApi(process.env.VITE_API_URL || loadEnv(mode, __dirname, 'VITE_').VITE_API_URL)],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        // Stable vendor chunks stay cached across deploys of app code.
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/ },
            { name: 'realtime', test: /node_modules[\\/](socket\.io-client|engine\.io-client|socket\.io-parser|engine\.io-parser|@socket\.io)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      // Proxy static uploads from the backend
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      // Proxy websockets
      '/socket.io': {
        target: 'http://localhost:5000',
        ws: true,
      },
    },
  },
}))
