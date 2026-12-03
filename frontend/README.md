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
  Asistan (serbest soru): `?asistan=kapali|mesgul|hata|yedek|429` (mock'ta soru hiçbir yere gönderilmez).
- Gerçek backend: `npm run build` (`.env.production`) ve `npm run dev:api` (`.env.api`) `VITE_API_URL=/api` kullanır.
  Derleme repo kökünde `python -m server` ile aynı adresten sunulur; `dev:api`'de Vite `/api` isteklerini
  `127.0.0.1:8000`'e yönlendirir. Bu dosyalarda gizli bilgi yok (yalnızca yol); gizli bilgi frontend'e girmez.
- 429'da otomatik tekrar deneme yok: sunucunun mesajı gösterilir, "Tekrar dene" `Retry-After` dolana kadar kilitli ve
  geri sayar. Sunucu açılırken (503) sayfalar `/model`'i 3 s'de bir yeniden sorar (`src/api/useModelInfo.ts`).

## Klasörler

- `src/api/`: tipler (`types.ts`, api.md'nin karşılığı), mock, gerçek istemci (`http.ts`), dosya kontrolü.
- `src/components/`: ortak bileşenler (`ui.tsx`), üst menü + sayfanın kendi ızgarası (`AppShell.tsx`; Yeni Analiz ve Hasta Kayıtları ızgarası `pages/analiz/Analiz.module.css`, Ayarlar `pages/ayarlar/Ayarlar.module.css`), ikonlar (`Icon.tsx`).
- `src/pages/`: Giriş, Yeni Analiz, Hasta Kayıtları, Ayarlar.
- `src/styles/tokens.css`: renk ve ölçü token'ları (DESIGN.md "Renkler").
- `src/assets/`: Figma'dan indirilen ikonlar, Geist fontu (SIL OFL 1.1, `GEIST-LICENSE.txt`).

Kayıtlar ve ayarlar yalnızca tarayıcıda tutulur (IndexedDB / localStorage); sunucuya hasta verisi gitmez.
