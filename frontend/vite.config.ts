import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // npm run dev:api: tarayıcı /api'ye sorar, Vite backend'e (python -m server, :8000) iletir. Sayfa ve API aynı
    // adreste görünür; üretimdeki gibi CORS gerekmez.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  build: {
    // @react-pdf/renderer tek başına ~1,3 MB'lık bir parça. Ana pakete girmez: yalnızca "PDF rapor"a basılınca
    // dinamik import ile indirilir (src/report/generate.tsx). Uyarı bu bilinçli parça için susturuldu.
    chunkSizeWarningLimit: 1400,
  },
})
