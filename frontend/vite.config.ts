import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // @react-pdf/renderer tek başına ~1,3 MB'lık bir parça. Ana pakete girmez: yalnızca "PDF rapor"a basılınca
    // dinamik import ile indirilir (src/report/generate.tsx). Uyarı bu bilinçli parça için susturuldu.
    chunkSizeWarningLimit: 1400,
  },
})
