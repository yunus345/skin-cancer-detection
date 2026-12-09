# Derma Analiz API sözleşmesi (W1 taslağı)

Frontend (React + Vite) ve backend (FastAPI) bu belgeye göre birbirinden bağımsız geliştirilir. Frontend, backend
hazır olana kadar buradaki örnek cevaplarla çalışan sahte (mock) bir istemci kullanır; gerçek API'ye geçiş yalnızca
temel adresi (`VITE_API_URL`) değiştirmekle olur.

**Yol öneki (2026-11-30):** bütün uç noktalar `/api` altındadır (`/api/health`, `/api/model`, `/api/predict`); `/api`
altında olmayan bir adres `404 { "error": "bulunamadi" }` döner, arayüz sayfasına düşmez. Aynı
sunucu derlenmiş frontend'i de sunar; önek sayesinde sayfa adresleriyle (`/analiz`, `/kayitlar`) çakışmaz. Frontend
derlenirken `VITE_API_URL=/api`. Aşağıdaki başlıklarda kısalık için önek yazılmadı.

## İlkeler

- **Teşhisi/sınıflandırmayı her zaman CNN yapar.** Ekrandaki her sayı bu API'nin cevabından gelir; frontend hiçbir
  olasılığı yeniden hesaplamaz ya da uydurmaz. Risk seviyesi ve "emin değil" bayrağı backend'de, aşağıdaki sabit
  kurallarla üretilir.
- **Sunucu durumsuzdur, hasta verisi tutmaz (2026-11-30).** Görüntü diske yazılmaz, işlenip bellekten silinir; EXIF
  temizlenir. Analiz sonucu sunucuda **tutulmaz**: `/predict` her şeyi tek cevapta verir. `analysis_id` yalnızca log
  satırlarını eşlemek için (logda görüntü ya da ad yok). W6'da `/chat` gerekirse sonucu frontend isteğin içinde gönderir.
  Veritabanı yok.
- **Hasta kayıtları sunucuya hiç gelmez.** Hasta adı, ABCDE işaretlemesi ve arşiv tarayıcıda (IndexedDB) tutulur
  (aşağıda "İstemci tarafı kayıt şeması").
- Gizli bilgi (W6'daki LLM API anahtarı: `GEMINI_API_KEY` / `ANTHROPIC_API_KEY`) yalnızca backend'de, ortam
  değişkeninde durur; frontend'e gitmez, loglanmaz.
- **Dışarıya istek:** sunucu yalnızca LLM anahtarı verildiyse ve yalnızca `/chat`'te dışarıya istek atar (seçili LLM
  sağlayıcısına). Görüntü ve hasta adı asla gönderilmez; yalnızca sayısal sonuç ve soru gider (aşağıda "Gizlilik").
- Model: `final_v1` (2 × ConvNeXt-Tiny, kalibre olasılıkların ortalaması). Değerler `models/final_v1/config.json`'dan
  okunur; kodda sabit sayı yazılmaz.

## Sınıflar

| Kod | Ekranda | Tür |
|---|---|---|
| `akiec` | Aktinik keratoz / Bowen | öncül |
| `bcc` | Bazal hücreli karsinom | kötü huylu |
| `bkl` | Benign keratoz | iyi huylu |
| `df` | Dermatofibrom | iyi huylu |
| `mel` | Melanom | kötü huylu |
| `nv` | Melanositik nevüs | iyi huylu |
| `vasc` | Vasküler lezyon | iyi huylu |

Bu tablo backend'de tek yerde tutulur ve `GET /model` ile frontend'e verilir (frontend kendi kopyasını tutmaz).

## Karar, "emin değil" ve risk kuralları

Eşikler (config'den): **tarama eşiği `t = 0.28`** (melanom), **güven eşiği `τ = 0.85`**.

1. **Karar**
   - Normal mod: `karar = argmax(olasılıklar)`.
   - Tarama modu: `P(mel) ≥ 0.28` ise `karar = mel`, değilse `karar = argmax`.
   - `decision_reason = tarama_esigi_asildi` **yalnızca eşik kararı değiştirdiyse** (argmax ≠ mel). Argmax zaten melanomsa
     `argmax` döner; böylece "eşik aşıldı" ile "karar ≠ en olası sınıf" her zaman aynı şeydir (2026-11-30).
   - Eşitlikte argmax sınıf sırasında önce geleni seçer (akiec, bcc, bkl, df, mel, nv, vasc).
2. **En olası sınıf** her zaman `argmax`'tır. Tarama modunda karar ile en olası sınıf farklı olabilir; ekranda ikisi
   ayrı gösterilir: "Karar: Melanom (tarama eşiği aşıldı)" ve altında "En olası sınıf: Melanositik nevüs %52".
3. **Emin değil:** `max(olasılıklar) < 0.85`. Moddan bağımsızdır.
4. **Risk seviyesi** (yukarıdan aşağı ilk tutan kural geçerli):
   - **Yüksek:** karar kötü huylu (`mel` veya `bcc`).
   - **Orta:** karar `akiec`, ya da karar iyi huylu ama emin değil.
   - **Düşük:** karar iyi huylu (`nv`, `bkl`, `df`, `vasc`) ve emin (`max ≥ 0.85`).

   Risk kartının altındaki açıklama: *"Risk, modelin kararından ve iki sabit eşikten türetilir: kötü huylu karar →
   Yüksek; öncül ya da emin olunmayan iyi huylu karar → Orta; emin olunan iyi huylu karar → Düşük. Model risk skoru
   üretmez."*

5. **Yüzde gösterimi (2026-11-30): aşağı yuvarlama.** `yüzde = floor(100·p + 1e-9)`; 0.27996 → "%27", 0.8499 → "%84".
   En yakına yuvarlansaydı 0.27996 "%28" görünür ama eşik aşılmazdı (ekran ile karar çelişirdi). Eşikler tam yüzde
   olmalıdır (%28, %85); o zaman "ekranda ≥ %28" ile "p ≥ 0.28" her zaman aynıdır. `1e-9`: kayan nokta hatası
   (0.29 × 100 = 28.999999999999996). Bedeli: tablodaki yüzdelerin toplamı 100'den biraz az olabilir. Ham olasılıklar
   cevapta yuvarlanmadan gider; kural yalnızca gösterim (frontend `percent`, backend özet metni).

Bu kuralların ortak test vakaları: `tests/server/rule_cases.json` (sınırların iki yanı, yuvarlama tuzağı, iki modun aynı /
farklı kararı, akiec, bcc, eşitlik). Backend `pytest tests/server`, frontend mock `npm test` aynı dosyayı kullanır.

Kararlar ve risk iki mod için birlikte döner; mod değiştirmek yeni istek gerektirmez (görüntü sunucuda tutulmadığı için
de böyle olmalı).

---

## `GET /health`

"Model hazır" rozeti için. Frontend açılışta ve hatadan sonra çağırır.

```json
{ "status": "ok", "model": "final_v1", "version": "v1" }
```

Model yüklenemediyse `503` ve `{ "status": "unavailable" }`.

## `GET /model`

Ayarlar > Model hakkında kartı ve sınıf tablosu için. Sayılar `baselines/final_v1/` içindeki tek ölçümden gelir.

```json
{
  "name": "final_v1",
  "version": "v1",
  "description": "2 × ConvNeXt-Tiny · ImageNet-22k ön eğitim · 384 px · HAM10000, 7 sınıf",
  "huggingface": "https://huggingface.co/emreozkn/skin-lesion-convnext-v1",
  "thresholds": { "screening_mel": 0.28, "confidence": 0.85 },
  "gradcam_note": "Grad-CAM yalnızca seed 42 modelinden üretilir; olasılıklar iki modelin ortalamasıdır.",
  "classes": [
    { "code": "akiec", "name": "Aktinik keratoz / Bowen", "type": "oncul" },
    { "code": "bcc",   "name": "Bazal hücreli karsinom",  "type": "kotu" },
    { "code": "bkl",   "name": "Benign keratoz",          "type": "iyi" },
    { "code": "df",    "name": "Dermatofibrom",           "type": "iyi" },
    { "code": "mel",   "name": "Melanom",                 "type": "kotu" },
    { "code": "nv",    "name": "Melanositik nevüs",       "type": "iyi" },
    { "code": "vasc",  "name": "Vasküler lezyon",         "type": "iyi" }
  ],
  "metrics": {
    "external_test": { "set": "ISIC 2018, 1512 görüntü, eğitimde kullanılmadı",
                       "macro_f1": 0.795, "balanced_accuracy": 0.796, "macro_auc": 0.972,
                       "mel_recall_normal": 0.737, "mel_recall_screening": 0.813,
                       "mel_precision_screening": 0.531 }
  },
  "assistant": { "llm": true, "provider": "gemini", "model": "gemini-3.6-flash",
                 "notice": "Sorunuz Google Gemini'ye gönderilir; ücretsiz sürümde Google tarafından incelenebilir. Hasta adı ya da kişisel bilgi yazmayın." }
}
```

`assistant` (W6): `llm: false` ise sunucuda LLM anahtarı yoktur (diğer alanlar `null`); asistan şablon cevaplarla
çalışır, serbest soru kutusu pasif kalır. `notice` metin kutusunun altında aynen gösterilir; metni sağlayıcıya göre
sunucu verir (frontend yazmaz).

## `POST /predict`

**İstek:** `multipart/form-data`

| Alan | Tür | Zorunlu | Not |
|---|---|---|---|
| `image` | dosya | evet | yalnızca JPEG veya PNG, en fazla 10 MB |
| `gradcam` | `"true"` / `"false"` | hayır (varsayılan `true`) | Grad-CAM haritası istensin mi |

Mod istekte gönderilmez: iki modun sonucu birlikte döner, frontend seçili moda göre gösterir.

**Cevap `200`:**

```json
{
  "analysis_id": "a7f3c2e1-5b9d-4c8a-9e2f-1d6b0c4a8e57",
  "created_at": "2026-11-26T14:32:05Z",
  "model": { "name": "final_v1", "version": "v1" },
  "probabilities": {
    "akiec": 0.01, "bcc": 0.02, "bkl": 0.06, "df": 0.005, "mel": 0.38, "nv": 0.52, "vasc": 0.005
  },
  "top3": [
    { "code": "nv",  "probability": 0.52 },
    { "code": "mel", "probability": 0.38 },
    { "code": "bkl", "probability": 0.06 }
  ],
  "most_likely": { "code": "nv", "probability": 0.52 },
  "uncertain": true,
  "modes": {
    "normal": {
      "decision": "nv",
      "decision_reason": "argmax",
      "risk": "orta",
      "risk_reason": "iyi_huylu_emin_degil",
      "summary": "En olası sınıf melanositik nevüs (%52). Melanom olasılığı %38. Risk: Orta. Model emin değil; hekim incelemesi önerilir."
    },
    "tarama": {
      "decision": "mel",
      "decision_reason": "tarama_esigi_asildi",
      "risk": "yuksek",
      "risk_reason": "kotu_huylu_karar",
      "summary": "Karar: melanom (tarama eşiği %28 aşıldı; melanom olasılığı %38). En olası sınıf melanositik nevüs (%52). Risk: Yüksek. Model emin değil; hekim incelemesi önerilir."
    }
  },
  "gradcam": [
    { "class": "nv",  "modes": ["normal"], "image": "data:image/png;base64,iVBORw0KGgo..." },
    { "class": "mel", "modes": ["tarama"], "image": "data:image/png;base64,iVBORw0KGgo..." }
  ],
  "gradcam_model": "seed42",
  "image_size": { "width": 600, "height": 450 }
}
```

- `probabilities`: kalibre ortalama olasılıklar, toplamı 1. Ekranda yüzdeye yuvarlama frontend'de yapılır.
- `decision_reason`: `argmax` | `tarama_esigi_asildi`.
- `risk`: `dusuk` | `orta` | `yuksek`. `risk_reason`: `kotu_huylu_karar` | `oncul_karar` | `iyi_huylu_emin_degil` |
  `iyi_huylu_emin`.
- `summary`: şablon özet, backend'de sabit cümle kalıpları + yukarıdaki sayılarla üretilir (LLM yok).
- `gradcam`: Grad-CAM **sınıfa göre değişir** ("model bu sınıf için nereye baktı?"). İki modun kararı farklı olabildiği
  için (örnekte normal → nv, tarama → mel) her iki modun karar sınıfı için **ayrı** harita döner; kararlar aynıysa tek öğe
  döner ve `modes` iki modu birden içerir. Her öğede `class` haritanın hangi sınıfa ait olduğunu söyler. Frontend seçili
  modun öğesini gösterir ve görüntünün üstüne **"Grad-CAM: <sınıf adı> için"** yazar.
  PNG, yüklenen görüntünün en-boy oranında (uzun kenarı en fazla 512 px), renk haritası uygulanmış ve **saydam arka planlı**; bindirme ve saydamlık
  (Ayarlar > Grad-CAM yoğunluğu) frontend'de yapılır.
- `gradcam_model`: Grad-CAM **yalnızca seed 42 modelinden** üretilir (ensemble'ın iki üyesinden biri); olasılıklar ise iki
  modelin ortalamasıdır. Bu not Model hakkında kartında da yazar.

**Hatalar** (gövde her zaman `{ "error": "<kod>", "message": "<Türkçe açıklama>" }`):

| Kod | `error` | Ne zaman |
|---|---|---|
| 400 | `dosya_yok` | `image` alanı yok, istek multipart değil ya da birden fazla dosya var |
| 415 | `dosya_turu` | JPEG/PNG değil (uzantıya değil, dosya içeriğine bakılır) |
| 413 | `dosya_boyutu` | 10 MB'tan (10 × 1024 × 1024 bayt) büyük, ya da çözünürlük 50 megapikselden büyük (görüntü başlığından, çözmeden; decompression bomb) |
| 422 | `goruntu_okunamadi` | dosya bozuk ya da çözülemiyor |
| 429 | `istek_siniri` | istek sınırı aşıldı (IP başına dakikada 10 `/predict`); `Retry-After` başlığı kaç saniye beklenmesi gerektiğini söyler |
| 503 | `model_hazir_degil` | model yükleniyor (mesaj: birkaç saniye sonra deneyin) ya da yüklenemedi (mesaj: yönetici müdahalesi gerekir) |

**Sunucu işletimi (2026-11-30):**
- **Tek işçi:** uvicorn `workers=1`. Her işçi iki modeli ayrı yükler; birden fazla işçi 8 GB RAM'i doldurur.
- **Açılış:** modeller bir kez yüklenir (MD5 kontrolü) ve sahte bir görüntüyle ısınma tahmini + Grad-CAM yapılır. Bu
  bitene kadar `/health` → `unavailable`, `/predict` → `503`.
- **Eşzamanlılık:** model çağrıları bir kilitle (lock) sıraya girer. Grad-CAM ortak modele geçici hook takar; kilit
  olmasa paralel isteklerde bir isteğe diğerinin görüntüsünden hesaplanmış harita gidebilir. Testi: iki farklı
  görüntü paralel olarak çok kez gönderilir, haritalar tek tek gönderilen sonuçlarla karşılaştırılır.
- **İstek sınırı:** IP başına dakikada 10 `/predict` (kayan pencere, yalnızca kabul edilen istek sayılır); aşılırsa
  `429 istek_siniri`. `DERMA_RATE_LIMIT` ortam değişkeniyle değiştirilebilir, açılışta etkin değer loglanır. FastAPI
  dependency'sidir; testler `dependency_overrides` ile kapatır (canlı kodda kapatma bayrağı yok).
- **Hangi IP:** bağlantının adresi. Bağlantı 127.0.0.1 / ::1'den geliyorsa (aynı makinedeki Cloudflare tüneli) gerçek
  istemci `CF-Connecting-IP`'den, o yoksa `X-Forwarded-For`'un en sağındaki adresten okunur (`client_ip()`). Başka
  adresten gelen istekte bu başlıklar yok sayılır: istemci kendisi yazıp her istekte başka IP gibi görünebilirdi.
  uvicorn'un kendi vekil başlığı işleme kapalı (`proxy_headers=False`); karar tek yerde.
- **Kontrol sırası** (ucuzdan pahalıya, `server/limits.py`): istek sınırı (gövde okunmadan) → model hazır mı →
  `Content-Length` → okunan bayt sayacı (Content-Length yoksa ya da yanlışsa okumayı keser) → dosya türü (ilk baytlar)
  → piksel sınırı (başlık) → çözme → model.
- **Diske yazmama:** Starlette 1 MB'tan büyük yüklemeyi diskte geçici dosyaya yazar; eşik gövde sınırının üstüne
  çekildi, yükleme bellekte kalır (`tests/server/test_errors.py` doğrular).
- **Görüntü okuma** (`server/service.py` `decode_image`): EXIF yön etiketi uygulanır (telefon fotoğrafı yan görünmesin);
  saydam görüntü (RGBA, saydam paletli PNG) beyaz zemine bindirilir; gri görüntü 3 kanala kopyalanır. Tam opak ve etiketsiz
  görüntüde sonuç eğitimdeki `Image.open().convert('RGB')` ile aynıdır (testte doğrulandı).
- **Grad-CAM PNG:** jet renk haritası, alfa = harita değeri (modelin bakmadığı yer saydam).
- **Ön işleme** eğitimle birebir aynıdır (`build_transforms(train=False)`: Gray-World + 384×384). Testi: val
  görüntüleri `/predict`'e HTTP ile gönderilir, olasılıklar kayıtlı olasılıklarla aynı çıkmalı (`tests/server/test_parity.py`;
  JPEG, PNG, RGBA ve EXIF döndürülmüş vakalar; ölçülen fark MPS'te 0, CPU'da en büyük 1.1e-6, tolerans 1e-4).

Dermoskopi görüntüsü olup olmadığını anlayan bir algılayıcı **yoktur**; böyle bir hata kodu da yoktur. Frontend yükleme
alanında "Yalnızca dermoskopi görüntüsü yükleyin" uyarısını gösterir.

## `POST /chat` (W6, RAG yok)

Model çıktısını açıklayan asistan (`server/chat.py`, `server/llm.py`). Teşhis koymaz; yalnızca bu analizin sonucunu ve
kuralları açıklar. Çipler (öneri butonları) LLM'siz şablon cevaplarla çalışmaya devam eder.

**İstek** (JSON, en fazla 32 KB):

```json
{
  "result": { "probabilities": { "akiec": 0.01, "…": "…" }, "analysis_id": "…" },
  "mode": "tarama",
  "message": "Melanom olasılığı neden düşük çıktı?",
  "history": [
    { "role": "user", "content": "Bu ne demek?" },
    { "role": "assistant", "content": "…", "signature": "<önceki /chat cevabının signature alanı>" }
  ]
}
```

**Cevap `200`:**

```json
{ "answer": "… Tanı ve tedavi kararı hekime aittir.", "sources": [], "action": null,
  "signature": "<hmac>", "fallback": false }
```

- **`result` güvenilmez girdidir.** Yalnızca `probabilities` kullanılır: tam 7 sınıf, her biri 0-1, toplam 1 (± 0,001);
  değilse `422 sonuc_gecersiz`. Karar, risk ve "emin değil" sunucuda `rules.analyze()` ile yeniden hesaplanır; istekteki
  `modes`, `most_likely`, `summary` vb. yok sayılır. `gradcam` (görüntü) LLM'e gitmez.
- **İmzalı geçmiş.** Sunucu her cevabı HMAC-SHA256 ile imzalar (cevap metni + 7 olasılık; anahtar her açılışta
  rastgele). Frontend cevabı `signature` ile birlikte geçmişte geri gönderir. İmzasız ya da imzası tutmayan asistan
  mesajı (sahte "bu kesin melanom", başka analizin cevabı, değiştirilmiş metin) ve onun sorusu geçmişten atılır.
  Frontend'in şablon çip cevapları imzasızdır, LLM'e geçmiş olarak gitmez. Modele en fazla son 6 mesaj gider.
- **Sınırlar:** soru 1-500 karakter, geçmiş en fazla 20 öğe ve öğe başına 1000 karakter (`422 istek_gecersiz`);
  gövde 32 KB (`413 istek_boyutu`); IP başına dakikada 20 `/chat` (`429 istek_siniri`, `DERMA_CHAT_RATE_LIMIT`;
  `/predict` sayacından ayrı). Cevap ~120 kelime (prompt), en fazla 1024 token.
- **Çıktı korumaları (kodla).** Cevaptaki her yüzde, sonuçtaki olasılıklardan (ekrandaki gibi aşağı yuvarlanmış),
  eşiklerden ya da dış test melanom yakalama oranlarından biri olmalı; ondalık oran yazılmamalı. Hüküm ("kesinlikle
  melanom", "kanserdir", "bu kanser değil"), teselli ("endişelenmeyin") ve tedavi / kontrol aralığı kalıpları
  aranır. Tutmazsa, cevap kesilirse ya da sağlayıcı engellerse LLM cevabı atılır ve şablon özet döner
  (`fallback: true`). "Tanı ve tedavi kararı hekime aittir." cümlesini cevapta yoksa sunucu ekler.
- `sources` her zaman `[]`, `action` her zaman `null` (RAG ve ekranı değiştiren araçlar W7'de, isteğe bağlı).
- **Log:** soru ve cevap metni loglanmaz; yalnızca `analysis_id` (UUID biçimindeyse), koruma sonucu, token sayısı, süre.

**Hatalar** (`{ "error", "message" }`):

| Kod | `error` | Ne zaman |
|---|---|---|
| 413 | `istek_boyutu` | gövde 32 KB'tan büyük |
| 422 | `istek_gecersiz` | JSON bozuk, alan eksik/fazla uzun, `mode` geçersiz, soru boş |
| 422 | `sonuc_gecersiz` | olasılıklar geçersiz (7 sınıf, 0-1, toplam 1 değil) |
| 429 | `istek_siniri` | IP başına dakikada 20 `/chat` aşıldı; `Retry-After` |
| 503 | `model_hazir_degil` | model yükleniyor / yüklenemedi (eşikler model bilgisinden gelir) |
| 503 | `asistan_kapali` | sunucuda LLM anahtarı yok (`/model` `assistant.llm: false`) |
| 503 | `asistan_mesgul` | sağlayıcı kotası doldu ya da model geçici olarak yoğun (sağlayıcıdan 429, 503 ya da 504) |
| 503 | `asistan_hata` | sağlayıcıya ulaşılamadı ya da hata döndü |

**Sağlayıcı** (`DERMA_LLM_PROVIDER`): `gemini` (varsayılan, `GEMINI_API_KEY`, model `gemini-3.6-flash`, ücretsiz katman)
ya da `claude` (`ANTHROPIC_API_KEY`, model `claude-haiku-5-5`, `pip install anthropic`). Model `DERMA_LLM_MODEL` ile
değiştirilebilir. Seçili sağlayıcının anahtarı yoksa `assistant.llm: false`.

**Yedek model** (`DERMA_LLM_FALLBACK_MODEL`; Gemini için varsayılan `gemini-3.5-flash-lite`, Claude için yok, boş =
kapalı): ana model 429 / 503 / 504 verirse aynı istek **bir kez** yedek modelle denenir; o da olmazsa
`503 asistan_mesgul`. Başka tekrar deneme yok (SDK'ların kendi tekrar denemeleri kapalı; kota boşa harcanmaz). Yedeğin
cevabı da aynı sayı/hüküm korumalarından geçer. Cevabı hangi modelin verdiği yalnızca sunucu logunda görünür
(`sohbet <id> model=... koruma=...`, içerik yok).

**Gizlilik.** Anahtar verildiğinde soru ve sayısal sonuç seçili sağlayıcıya gönderilir; görüntü, Grad-CAM ve hasta adı
asla gönderilmez. **Gemini ücretsiz katmanında** gönderilen içerik Google ürünlerini geliştirmek için kullanılabilir ve
insan incelemeciler okuyabilir; Google'ın şartları ücretsiz hizmete hassas, gizli ya da kişisel bilgi gönderilmemesini
ister (Gemini API Additional Terms, 2026-12-02'de okundu). Bu yüzden metin kutusunun altında `/model` `assistant.notice`
uyarısı gösterilir. **Gerçek klinik kullanımda ücretli katman (içerik ürün geliştirmede kullanılmaz) ya da yerel bir
model gerekir;** bu uygulama araştırma prototipidir.

**Sohbet saklanmaz (istemci).** Sohbet yalnızca sayfa açıkken tarayıcı belleğinde durur; yeni analizde ve sayfa
değişiminde silinir. Hasta kaydına (IndexedDB), JSON dışa aktarmaya ve PDF rapora **girmez**. Sunucu da saklamaz
(durumsuz; geçmişi istemci her istekte imzalı olarak geri gönderir) ve loglamaz (yalnızca kimlik, model, koruma sonucu,
token, süre).

---

## İstemci tarafı kayıt şeması (IndexedDB, sunucuya gitmez)

Veritabanı adı `derma-analiz`, sürüm 1. Ekranda not: **"Kayıtlar yalnızca bu tarayıcıda saklanır."**

**`records` deposu** (anahtar `id`; dizinler `patient_key`, `created_at`, `risk`):

```ts
type RecordEntry = {
  id: string;              // istemcide üretilir (crypto.randomUUID)
  number: number;          // ekranda "Kayıt #0142", tarayıcı içinde artan sayı
  patient_name: string;    // hekimin yazdığı ad soyad (demoda uydurma)
  patient_key: string;     // ad soyadın küçük harfe çevrilip boşlukları sadeleştirilmiş hali; hastaları gruplamak için
  doctor: string;          // kaydı yapan demo hekim ("Dr. Y. Emre Özkan"); PDF şablonunda kullanılır
  created_at: string;      // ISO tarih
  mode: 'normal' | 'tarama';          // kaydedilirken seçili mod
  result: PredictResponse;            // /predict cevabı aynen (analysis_id dahil; yalnızca log eşlemesi için)
  decision: string;                   // result.modes[mode].decision (liste ve filtre için kopya)
  risk: 'dusuk' | 'orta' | 'yuksek';  // result.modes[mode].risk
  abcde: { a: boolean; b: boolean; c: boolean; d: boolean; e: boolean } | null; // hekimin işaretlemesi, skor değil
  image: Blob;             // yüklenen görüntünün küçültülmüş kopyası (uzun kenar en fazla 768 px, JPEG)
  thumbnail: Blob;         // 80 px küçük resim (listeler için)
  file_name: string;
};
```

**`meta` deposu** (anahtar `key`): `{ key: "counter", value: <son kayıt numarası> }`. Yeni kaydın numarası, kayıtla
**aynı transaction** içinde bu sayaçtan alınır; iki sekme aynı anda kaydetse de numaralar çakışmaz.

Kaydettikten sonra hekim ABCDE işaretlemesini değiştirirse kayıt güncellenir. Sonuç (`result`) ve mod değişmez.

**Dışa / içe aktarma (JSON, kayıtları başka bilgisayara taşımak için):**
`{ format: "derma-analiz-kayitlar", version: 1, exported_at, anonymized, count, records: [...] }`. Görüntüler base64
data URL. İçe aktarırken aynı `id` (uuid) varsa kayıt atlanır; eklenen kayıt bu tarayıcının sayacından yeni numara alır;
biçimi bozuk kayıt alınmaz; türetilmiş alanlar (`patient_key`, `decision`, `risk`) dosyaya güvenilmeden yeniden
hesaplanır. Ekranda eklenen / atlanan / bozuk sayısı gösterilir. **İsimsiz dışa aktarma** seçeneği: hasta adı yerine
"Kayıt #0003", dosya adı boş. Bu takma addır, anonim değildir (numara klinik kaydıyla eşleşir; fotoğraf ve tarih de
kişiyi daraltabilir); arayüzde "İsimsiz" yazar.

**PDF rapor:** tarayıcıda üretilir (`frontend/src/report/`, `@react-pdf/renderer`, yalnızca butona basılınca yüklenir);
sunucuya istek gitmez. Kaydın kaydedildiği modla üretilir; Grad-CAM o modun karar sınıfının haritası, fotoğraf
dikdörtgenine esnetilerek canvas'ta bindirilir. Dosya adı `rapor-0003.pdf` / `rapor-0003-isimsiz.pdf`; dosya adında ve
PDF metadata'sında (Title) hasta adı yoktur.

**EXIF:** kayıttaki görüntü ve küçük resim canvas'tan yeniden kodlanır; EXIF (konum, cihaz, tarih) taşınmaz (test edildi).

**Ayarlar** `localStorage` anahtarı `derma-analiz:ayarlar`:

```ts
type Settings = {
  default_mode: 'normal' | 'tarama';
  gradcam_on_start: boolean;
  gradcam_opacity: number;   // 0-1, varsayılan 0.6
  uncertain_warning: boolean;
  auto_summary: boolean;
};
```

**Demo girişi:** gerçek kimlik doğrulama yok; "Demo girişi" `sessionStorage`'a `derma-analiz:demo=1` yazar ve Yeni Analiz'e
geçer. Profil kutusundaki hekim adı sabit demo metnidir.

## Mock (backend hazır olana kadar)

`frontend/src/api/mock.ts`, bu belgedeki örnek cevapları döndürür. Birkaç sabit senaryo:
1. Yukarıdaki örnek (nv %52, mel %38): normal → Orta, tarama → Yüksek, emin değil.
2. Emin nevüs (nv %88): iki modda Düşük.
3. bcc kararı: Yüksek.
4. akiec kararı: Orta.

Mock, gecikmeyi (~1 s) ve hata durumlarını (`413`, `415`, `503`) da taklit edebilir. Grad-CAM için mock'ta düz bir yarı
saydam PNG kullanılır; gerçek harita backend gelince gelir.
