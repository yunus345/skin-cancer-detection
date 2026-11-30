# Derma Analiz: frontend

React + Vite + TypeScript. Tasarım: [`docs/design/DESIGN.md`](../docs/design/DESIGN.md), API sözleşmesi: [`docs/api.md`](../docs/api.md).

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (giriş: "Demo girişi"; ya da /analiz?demo)
npm run build      # tip denetimi + üretim derlemesi (dist/)
npm run lint
```

## API: mock ya da gerçek

- `VITE_API_URL` tanımlı değilse uygulama **mock** istemciyle çalışır (`src/api/mock.ts`, cevaplar api.md ile aynı biçimde).
  Adres çubuğunda `?senaryo=1..4` belirli bir senaryoyu, `?senaryo=503|413|415` bir hatayı zorlar.
- Gerçek backend (W3): uç noktalar `/api` altında, `VITE_API_URL=/api`. Backend derlenmiş frontend'i de aynı adresten
  sunar; geliştirmede Vite `/api` isteklerini backend'e yönlendirir (W3e'de eklenecek).
  Bu dosya repoya girmez.

## Klasörler

- `src/api/`: tipler (`types.ts`, api.md'nin karşılığı), mock, gerçek istemci (`http.ts`), dosya kontrolü.
- `src/components/`: ortak bileşenler (`ui.tsx`), üst menü + üç sütun (`AppShell.tsx`), ikonlar (`Icon.tsx`).
- `src/pages/`: Giriş, Yeni Analiz, Hasta Kayıtları, Ayarlar.
- `src/styles/tokens.css`: renk ve ölçü token'ları (DESIGN.md "Renkler").
- `src/assets/`: Figma'dan indirilen ikonlar, Geist fontu (SIL OFL 1.1, `GEIST-LICENSE.txt`).

Kayıtlar ve ayarlar yalnızca tarayıcıda tutulur (IndexedDB / localStorage); sunucuya hasta verisi gitmez.
