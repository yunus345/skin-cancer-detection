# Fikirler

Henüz plana (ROADMAP.md) girmemiş fikirler. Bir fikir plana alınınca buradan silinir ve ROADMAP'e taşınır.

## Web: hazır örnek görüntüler (2026-12-02)

Kullanıcı gerçek hasta görüntüsü yüklememeli; denemek için elinde dermoskopi görüntüsü de yok. Analiz ekranında
"Örnek görüntüyle dene" seçeneği:

- **Test setinden 3 görüntü.** Model eğitimde ve eşik seçiminde bunları görmedi (train/val değil), sonuç dürüst olur.
  Mevcut Gradio örnekleri (`assets/examples/`) validation setinden; web için yeniden seçilecek. Öneri: biri doğru
  tahmin edilen benign (ör. nv), biri doğru yakalanan melanom, biri modelin yanıldığı vaka (sınırlamayı gösterir).
- **Gerçek tanı satırı.** Sonucun yanında "Gerçek tanı (histopatoloji / uzman): …". Kullanıcı modelin tahminini
  gerçekle karşılaştırabilir; yanlış vakada bu satır modelin hata yapabildiğini açıkça gösterir.
- **Kaynak notu.** HAM10000 (Tschandl, Rosendahl, Kittler, 2018), (c) ViDIR Group, Medical University of Vienna,
  CC BY-NC 4.0. Not ekranda görüntünün altında ve README'de.

Açık sorular: görüntüler frontend'e mi gömülür (`public/`) yoksa sunucudan mı gelir; dosya adında sınıf adı olmasın
(ağ sekmesinden cevap okunmasın) mı; örnek analiz kayıtlara (IndexedDB) yazılsın mı.
