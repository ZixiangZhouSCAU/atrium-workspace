import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
const target='http://127.0.0.1:3001'
export default defineConfig({
  plugins:[react(),tailwind()],
  server:{port:5173,strictPort:true,proxy:{'/api':target,'/uploads':target}},
  build:{rollupOptions:{output:{
    manualChunks(id){if(id.includes('/node_modules/zrender/')) return 'zrender'}
  }}}
})
