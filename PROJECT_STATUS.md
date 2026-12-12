# Proje Durumu

Son güncelleme: 2026-12-12. Ayrıntılı plan: [ROADMAP.md](ROADMAP.md). Denetim raporu (2026-10-26, üzerine
yazılmaz): [docs/AUDIT_2026-10-26.md](docs/AUDIT_2026-10-26.md). Deney geçmişi: [EXPERIMENTS.md](EXPERIMENTS.md).

## Nerede kaldık

**Aşama A (v1 kapanış) neredeyse bitti.** final_v1 dondurulmuş ve bir kez ölçülmüş:
iç test F1 0.829 / BA 0.832, dış test (ISIC 2018, ikinci bakış) F1 0.795 / BA 0.796.
README, EXPERIMENTS.md ve sınırlamalar yazıldı. Temiz klonda iç test sonuçları birebir yeniden üretildi.

`baselines/` düzenlendi (2026-11-17): final tarif + iki üye üstte, diğer 10 deney `baselines/_archive/`'de; bağımlı betiklerin
çıktıları taşıma öncesiyle birebir aynı.

A'dan kalanlar (B'yi bekletmez):
- `requirements.txt` sürümleri: bir sonraki Kaggle koşusunda `pip freeze` alınacak.
- Dersin teslim beklentisi (format, tarih, demo) öğrenilecek.
- Ağırlıkların üçüncü kopyası (Hugging Face Hub): B1 ile birlikte.

## Sabit kurallar (özet; tamamı ROADMAP'te)

**v2 bitiş kuralı (hangisi önce gelirse):**
- **Hedef tuttu:** 5-fold CV'nin fold dışı (OOF) tahminlerinde macro F1 ve balanced accuracy, ikisi de baseline + 0.02. Baseline ölçülünce hedef bir kez mutlak sayıya çevrilip kilitlenir.
- **Bütçe bitti:** baseline CV dışında en fazla 3 deney.
- Koruma şartı: melanom recall baseline'ın altına düşmeyecek.

**Deney kuralı:** tek değişiklik; kabul kriteri önceden yazılır (5 fold'un en az 4'ünde daha iyi ve ortalama fark > 0.01); CV'de en iyi epoch seçilmez, son epoch alınır; sonuç ne çıkarsa kaydedilir.

**Sıra:** A (v1 kapanış) → B (arayüz, en fazla 3 oturum) → C (v2: baseline CV, temiz dış test, en fazla 3 deney, final) → D (isteğe bağlı).

## Aşama B (arayüz) durumu

- [x] B1 model paketi: `python -m src.inference.package_model` → `models/final_v1/` (git'te değil). Arayüz yalnızca
  `src.inference.predictor.Predictor`'ı kullanır. `python -m src.inference.verify_package`: val'de 992 görüntünün
  olasılıkları kayıtlı sayılarla aynı (MPS'te fark 0, CPU'da 1e-7), kararların %100'ü aynı.
- [x] B2a Grad-CAM: `Predictor.gradcam()` + `overlay()`, seed 42 üzerinde, elle yazıldı (kütüphane yok). Val'de her sınıftan
  bir görüntüde haritalar lezyonun üstünde; sınıfa göre değişiyor (mel/bkl korelasyon -0.01, mel/nv 0.53). Mac'te ~0.2 s.
- [x] B2b Gradio uygulaması (`python app.py`, yerelde): ilk 3 sınıf, karar, normal/tarama, Grad-CAM ve sınıf seçimi,
  uyarılar, metrikler. "Emin değilim" eşiği val'de τ = 0.85 (`baselines/final_v1/uncertainty.json`): vakaların %24'ü
  doktora yönlendirilir, emin olunanlarda doğruluk 0.954; ama 102 melanomdan 8'i "emin" iken kaçıyor.
- [x] Model HF Hub'da: https://huggingface.co/emreozkn/skin-lesion-convnext-v1 (`v1` etiketi, model kartı). Ağırlıkların
  üçüncü kopyası. Hub'dan indirilen model MD5 kontrolünden geçti, yereldeki paketle aynı sonucu veriyor.
- [ ] Kalıcı demo: Gradio Space ücretsiz CPU'da artık HF PRO istiyor (HTTP 402, 2026-11-17). **Karar (kullanıcı):** para
  verilmeyecek. Kalıcı ve ücretsiz bir seçenek v2'den sonra, sunumdan önce araştırılacak (ör. kendi küçük site + ücretsiz
  sunucu). Hiçbiri olmazsa sunum günü `SHARE=1 .venv/bin/python app.py` (geçici herkese açık link, 72 saat, Mac açıkken).
  Space dosyaları hazır: `hf/build_space.py`.

**Aşama B kapandı** (yerel demo çalışıyor; kalıcı link sunuma bırakıldı).

## Aşama C (v2) durumu

- [x] C0a: `splits/cv5_v1.csv` (MD5 `e8e35f94bd974356390d3f2aba045587`), `python -m src.data.make_cv_folds`. Train+val = 9029 görüntü,
  6723 lezyon, 5 fold (~1806 görüntü); lezyon iki fold'da yok, test (986) dışarıda; sınıf oranları fold'lar arasında ±0.001.
- [x] C0b: `train.py --cv-folds splits/cv5_v1.csv --fold k`. CV modunda `best_model.pt` yazılmaz; `last_model.pt` (son epoch) ve
  `oof_fold{k}.npz` (fold k'nin fp32 logit'leri) yazılır; test tahmin edilmez. Mac'te küçük denemede (5×40 görüntü, 1+1 epoch)
  OOF kimlikleri = fold k, test görüntüsü 0, OOF F1 = son epoch val F1.
- [x] C0c koşu 1 (Version 11, T4, ~1 saat/fold): fold 0/1/2 OOF macro F1 0.776 / 0.791 / 0.780, BA 0.749 / 0.795 / 0.773,
  melanom recall 0.60 / 0.69 / 0.66. Çıktılar `baselines/cv5_baseline/` (ağırlıklar Kaggle çıktısında, git'te değil).
- [x] C0c koşu 2 (Version 12): fold 3/4 OOF macro F1 0.796 / 0.778. Ortam koşu 1 ile aynı.
- [x] **C0d: hedef kilitlendi (2026-11-18)**, `baselines/cv5_baseline/target.json`. Baseline birleşik OOF (9029): macro F1 0.785,
  BA 0.779, melanom recall 0.662. **Hedef: F1 ≥ 0.8048 ve BA ≥ 0.7993, melanom recall ≥ 0.662.** Aynı şekilde ölçülür: 5 fold,
  fold başına tek model, son epoch, argmax (ayrıntı `baselines/cv5_baseline/README.md`). Fold 2×std: F1 0.018, BA 0.038.
- [x] `v1` tag'i (`092bcf4`). C2'den itibaren her deney kendi branch'inde (ROADMAP, genel kurallar 8).
- [x] Arayüz görsel olarak yenilendi (karar kartı, olasılık çubukları, Grad-CAM kaydırıcısı).

- [x] C1 atlandı (kullanıcı kararı, 2026-11-18): yeni dış test seti kurulmayacak; ISIC 2018 dış testi C5'te bir kez,
  "üçüncü bakış" olarak ölçülecek (şartlar ROADMAP C1'de).

- [x] C2 önceden kaydedildi (`EXPERIMENTS.md` [C2]): SCC/UNK çıkarılır, AK → akiec; ID + dHash (Hamming ≤ 12) ile tekrar ayıklama;
  sınıf ağırlığı baseline kuralı; **fold 0 pilotu**: devam için F1 ≥ 0.796, BA ≥ 0.769, melanom recall ≥ 0.599.
- [x] **C2 reddedildi (2026-11-19, fold 0 pilotu, Version 13):** F1 0.766 (eşik 0.796, baseline 0.776), BA 0.730 (eşik 0.769,
  baseline 0.749), melanom recall 0.624. Kalan fold'lar koşulmadı, branch kodu main'e girmedi. Kayıt: `baselines/c2_isic2019_pilot/`.
  Bütçe: 3 deneyden 1'i harcandı.

- [x] C3 atlandı (kullanıcı kararı, 2026-11-19): PanDerm'de sızıntı doğrulanamıyor ve lisans ND; DINOv2 alana özel değil ve yavaş.
  Serbest deney hakkı kullanılmadı. **v2 deneyleri bitti, kazanan yok: v1 tarifi kalır.**

- [x] **C4/C5 (2026-11-19): final_v2 = baseline CV'nin 5 fold ensemble'ı** (yeni eğitim yok, eşikler 9029 OOF'ta).
  Tek ölçüm: iç F1 0.826 / BA 0.817, dış F1 0.813 / BA 0.794. Önceden yazılan kural (dördü de v1'den düşük olmamalı)
  tutmadı: **v1 kalır, arayüz değişmez.** `baselines/final_v2/README.md`. Fold ağırlıkları `models/cv5_baseline/` (git'te değil).

**Aşama C (v2) bitti.**

## Aşama W (web) durumu

ROADMAP sürüm 2 (2026-11-19): A → C → W (web uygulaması) → R (rapor). A ve C bitti.

- [x] W0 tasarım: `docs/design/DESIGN.md` (Figma "Arayüz v3 (onaylı)"), W1 sözleşme: `docs/api.md`.
- [x] W4 frontend, mock API ile (`feature/web`, React + Vite + TS): Giriş (demo), Yeni Analiz, Hasta Kayıtları
  (IndexedDB, JSON dışa/içe aktarma, isimsiz seçeneği), Ayarlar, PDF rapor (tarayıcıda). EXIF temizliği test edildi.
- [x] Analiz ekranında sabit uyarı (W3a, 2026-11-30). API sözleşmesi: `/api` öneki, durumsuz sunucu, tek işçi.
- [x] W3b kurallar `server/rules.py` + ortak vakalar `tests/server/rule_cases.json` (pytest + vitest).
- [x] W3c FastAPI `/api/health`, `/api/model`, `/api/predict` (`python -m server`). Testler: parity (val, PNG, RGBA,
  EXIF), eşzamanlılık. `pytest tests/server` 60 test.
- [x] W3d hata kodları (400/413/415/422/429/503), piksel sınırı 50 MP, istek sınırı (`DERMA_RATE_LIMIT`, varsayılan 10),
  yükleme diske düşmez. `pytest tests/server` 80 test.
- [x] W3e FastAPI arayüzü de sunar (`python -m server`, tek adres), Vite `dev:api` proxy, uçtan uca tarayıcı testi
  (`bash tests/e2e/run.sh`: analiz, yenileme, 429, 503, açılış), ölçüm (MPS ~0,12 s, CPU ~1,7 s), README.
- [x] W5 dar kapsam (2026-12-02, canlıya alınmadı): tünel arkasında gerçek IP (W5a, `pytest tests/server` 91 test),
  CPU Dockerfile + `.gitattributes` + README Mac/Windows/tünel/Olmazsa (W5b). Konteynerde uçtan uca test geçti.

- [x] W6 asistan (LLM, RAG yok), `feature/chat` (2026-12-03): `POST /api/chat` (Gemini ücretsiz katman + yedek model,
  imzalı geçmiş, kodla sayı/hüküm koruması), serbest soru kutusu; sohbet saklanmaz. Üç ekran tek ızgara (2026-12-03).
  Canlı test (2026-12-09): son iki koşuda 10 sorunun her biri en az bir kez geçti (son koşu 9/10); hiçbir cevapta gerçek
  hüküm, tedavi önerisi ya da uydurma sayı yok. Başarısızlıkların hepsi korumanın yanlış alarmıydı ("kesinlikle iyi huylu
  olduğu söylenemez" gibi reddeden cümleler); gerçek metinlerle birim testine girdi. pytest 185, vitest 37, e2e 5/5.
  `main`'e birleşti, etiket `web-v1.1`.
- [x] W8 sunum hazırlığı, `feature/demo` (2026-12-10): kayıt silme (tek kayıt + tümü, onaylı), 4 örnek görüntü (iç test,
  gerçek tanı satırı), Grad-CAM mock haritası düzeldi (e2e pikselden kontrol), Normal modda melanom etiketi. vitest 45,
  pytest 185, e2e 6/6. Sunum görselleri `sunum_gorselleri/` (git'te değil). `main`'e birleşti (2026-12-12); birleştirme sonrası
  testler yeniden geçti.

## Sıradaki tek adım

**Sunum ve rapor düzeltmeleri** (repo dışında, `sunum_gorselleri/`; 2026-12-12 doğruluk kontrolü): önce iki kritik
madde: iç testin erken kararlarda (9-13 Ekim) kullanıldığını yazmak (denetim K1) ve Slayt 19'daki mock ekran
görüntüsünü gerçeğiyle değiştirmek. Sonra **R (rapor): outline.** Önce yalnızca bölüm başlıkları ve her bölümde hangi sayının hangi dosyadan geleceği (yeni ölçüm
yok). Ayrıntı: ROADMAP "Aşama R". Fikirler: `IDEAS.md`.

Not (canlı test, anahtar): `read -s` ile yapıştırılan anahtarın başına görünmez kaçış karakteri girebiliyor; Google
HTML 400 verir. Kontrol: `print -r -- ${GEMINI_API_KEY//[A-Za-z0-9_-]/x} | cat -v` başta `^[` göstermemeli.
