# Derma Analiz: tasarım belgesi (W0 kapanışı)

Onaylı tasarım: Figma `SdfmOlYDzagXCLbz2aMwi3`, bölüm **"Arayüz v3 (onaylı)"** (node `17:1344`). "Eski sürüm (mavi)"
sayfası kullanılmaz. Ekran görüntüleri (2026-11-26) `docs/design/figma/screens/`, ikonlar (SVG) `docs/design/figma/icons/`.
Yerleşim fikri başka bir üründen ilham aldı; renkler, ikonlar, metinler bizim, dışarıdan görsel ya da logo alınmadı.

Frontend bu belgeye göre yazılır. Figma'ya tekrar bakmak gerekmesin diye ölçüler buraya geçirildi.

## Figma'dan farklar (kullanıcı kararları, Figma güncellenmedi)

- **Uygulama adı yok (2026-11-26):** "Derma Analiz" yazısı hiçbir ekranda yok. Halka ikonu da 2026-12-03'te kaldırıldı
  (aşağıda "Yerleşim düzeltmesi"). Tarayıcı sekmesi başlığı: **"Cilt lezyonu analizi"**. (Kod içindeki `derma-analiz` depolama
  anahtarları yalnızca teknik ad, ekranda görünmez.)
- **Demo hekim profili (2026-11-26):** "Dr. Ayşe Demir / AD" yerine **"Dr. Y. Emre Özkan"**, avatar **"YÖ"**, alt yazı
  "Demo hesabı". Mock veriler ve PDF şablonu da bu adı kullanır (`frontend/src/demo.ts` → `DOCTOR`).
- **Hasta adı gösterimi (2026-11-26):** her kelimenin baş harfi büyük, Türkçe kurala göre (`toLocaleUpperCase('tr-TR')`,
  "i" → "İ"). Kayıtta hekimin yazdığı hal değişmez.
- **Ayarlar:** "Asistan" ve "Gizlilik ve veri" bölümleri bilgi satırları içerir (Figma'da yalnızca "Analiz varsayılanları"
  çizili); Gizlilik kartında "API anahtarı sunucuda" maddesi yerine "Görüntüler EXIF'ten arındırılır" (v1'de LLM yok).
- **Hasta Kayıtları:** "Bu tarayıcıdaki kayıtlar" paneli (JSON dışa/içe aktarma, "İsimleri çıkar" seçeneği) eklendi.
- **Gizlilik, isimsiz ≠ anonim (2026-11-30):** "İsimleri çıkar" ve PDF'teki "İsimsiz" seçeneği adı kayıt numarasıyla
  değiştirir; bu takma addır (pseudonymous), anonim değildir: numara klinik kaydıyla eşleşince kişiye dönülür, fotoğraf
  (dövme, iz) ve tarih-saat de kişiyi daraltabilir. Bu yüzden arayüzde "İsimsiz" yazar, hiçbir yerde "Anonim" yazmaz.
- **PDF rapor (2026-11-30):** Hasta Kayıtları başlığında "PDF rapor" butonu + "İsimsiz" seçeneği; Yeni Analiz'de kayıttan
  sonra "Rapor taslağı" çipi aynı raporu (isimli) indirir. Tek sayfa A4, Geist gömülü. İçerik: hasta (ya da "İsimsiz
  (Kayıt #0003)"), kayıt no, tarih, hekim, mod; orijinal fotoğraf + "Grad-CAM: <sınıf> için" + ABCDE işaretlemesi; karar,
  en olası sınıf, risk ve nedeni + genel kural, tarama uyarısı (eşik aşıldıysa), diğer modun kararı (tek satır); 7 sınıf;
  model sürümü, eşikler, dış test, seed 42 notu; altta "Karar destek amaçlıdır, tanı hekime aittir." Rapor kaydın
  kaydedildiği modla üretilir. Dosya adında ve PDF metadata'sında hasta adı yoktur (`rapor-0003.pdf`).
- **Yerleşim düzeltmesi (2026-12-03, kullanıcı isteği):** ekranlar simetrik ve orantılı değildi; kök sebep üç sütunun
  bağımsız uzaması ve kartların içeriğe göre değil sütun boyuna göre esnemesiydi. Yeni Analiz, Hasta Kayıtları ve
  Ayarlar'da aynı ilke:
  - Üst menüde **halka amblemi yok**; siyah menü şeridi sola hizalı, arama ve profil sağda.
  - İçerik **en fazla 1440 px, ortalı** (`--icerik-max`); geniş ekranda yayılmaz.
  - **Kartlar içerik kadar (hug).** Sütunlar `align-items: start`; hiçbir kart sütunu doldurmak için uzamaz. Sol
    sütunun altı boş kalabilir. Risk ve Melanom olasılığı kartları kompakt: sayı, çubuk ve açıklama alt alta, aralarında
    esneyen boşluk yok.
  - **Orta sütun satır mantığıyla:** aynı satırdaki kartlar aynı yükseklikte, üstten hizalı (grid satırı). Fotoğraf ile
    "Olası sınıflar" yan yana; Figma'daki "kart fotoğrafın üstüne biner" düzeni kalktı. Fotoğraf kutusu **fotoğrafın
    en-boy oranında** (`LesionImage` akışta, genişlik %100, yükseklik orandan); üstünde/altında boş alan yok, Grad-CAM
    katmanı aynı `viewBox` ile tam oturur. Sınıf kartı 260 px; bu genişlikte 4:3 bir fotoğraf (HAM10000) kartla aynı
    boydadır. Fotoğraf daha uzunsa kart uzar ve butonları altta kalır. Daha basıksa (ör. 16:9) satırı kart belirler ve
    fotoğrafın altında boşluk kalır; fotoğraf gerilmez. Boş durumda yükleme alanı ile "Nasıl çalışır?" aynı boyda;
    yükleme alanı içerik kadar.
  - **Asistan paneli sabit yükseklikte:** ekran yüksekliğine göre, 480 ile 760 px arası. Mesajlar panelin içinde kayar,
    soru kutusu altta sabit; sohbet uzayınca sayfa uzamaz. Sınıf olasılıkları (Hasta Kayıtları'nda kayıt geçmişi)
    panelin altında.
  - **Tek boşluk ölçüsü:** kartlar ve sütunlar arası 16 px (`--bosluk`), kart iç dolgusu 24 px (`--ic`). Sütunlar: sol
    260, orta esnek, sağ 380.
  - Kabul: 1440×900 ve 1920×1080'de dört ekranda (Yeni Analiz boş ve sonuç, Hasta Kayıtları, Ayarlar) ölçüldü. Aynı
    satırdaki kartların üst ve alt kenarları piksel olarak aynı.
  - Bu maddelerin bir kısmı aşağıdaki "Yeni Analiz ızgarası" ve "Üç ekran tek ızgara" ile değişti (sınıf kartı 300 px,
    basık fotoğraf ortalı, asistan satır boyunda, sınıf olasılıkları şerit, üç ekran satırlı ızgarada).
- **Yeni Analiz ızgarası (2026-12-03, ikinci yerleşim düzeltmesi, kullanıcı isteği):** üç sütun bağımsız uzadığı için
  sağ sütun (asistan + 7 satırlık tablo) uzun, sol sütun kısa kalıyordu; 1440×900'de sayfa kayıyordu. Sayfa artık
  satırlı bir ızgara: sütunlar 260 / esnek / 380, aralık 16.

  | Satır | Sol (260) | Orta (esnek) | Sağ (380) |
  |---|---|---|---|
  | 1 | Hasta bilgisi kartı + sabit uyarı | Mod seçici; yükleme alanı ya da fotoğraf + "Nasıl çalışır?" ya da "Olası sınıflar" | Asistan (satır 1-2) |
  | 2 | Hekim kontrol listesi | Risk seviyesi + Melanom olasılığı | (asistan) |
  | 3 | Sınıf olasılıkları şeridi, tam genişlik | | |

  - **Satır yüksekliği içerikten gelir.** Aynı satırdaki hücreler satır boyuna uzar (stretch). Böylece üç sütunun alt
    kenarı aynı çizgide ve hiçbir sütunun altında boşluk kalmaz. Kart uzarsa eylemleri ve açıklamaları altta kalır
    (`margin-top: auto`). Bu, önceki "hug" ilkesinin Yeni Analiz'deki istisnası: kart içeriğinden bağımsız uzamaz,
    yalnızca satırdaki en uzun komşusu kadar uzar.
  - **Asistan satır 1-2'yi tam kaplar.** Üst kenarı satır 1 ile, alt kenarı Risk/Melanom kartlarının alt kenarıyla
    hizalıdır. Panel hücrede mutlak konumludur (`inset: 0`), bu yüzden uzun sohbet satırları büyütmez: mesajlar içeride
    kayar, soru kutusu altta sabit. (Boş durum ve öneriler: "Üç ekran tek ızgara".)
  - **Hasta kartı dikey** (içeriği "Üç ekran tek ızgara"da değişti). Sabit uyarı ("Araştırma amaçlıdır…") kartın
    altında, her durumda görünür.
  - **"Son analizler" ve "Yüksek riskli kayıtlar" Yeni Analiz'den kalktı.** 900 px yükseklikte yerleri yok; aynı bilgi
    Hasta Kayıtları'nda (risk filtresiyle) var.
  - **Sınıf olasılıkları yatay şerit:** 7 eşit hücre. Her hücrede sınıf adı; kod, tür noktası ve tür (öncül / kötü
    huylu / iyi huylu); sağda yüzde; altta 4 px çubuk. **Sıra sabittir** (`/model` sınıf sırası): olasılığa göre
    sıralansaydı hücreler her analizde yer değiştirir, hekim aynı sınıfı her seferinde yeniden arardı. Seçili modda
    modelin kararı olan sınıfın hücresi 1.5 px koyu kenarlıkla vurgulanır. Analizden önce "—". 1100 px altında 4 + 3,
    640 px altında 2'li.
  - **Basık fotoğraf satırda dikeyde ortalı.** Fotoğraf oranını korur; satırı yandaki kart belirliyorsa fotoğrafın
    üstünde ve altında eşit boşluk kalır.
  - **Sınıf kartı 300 px** (`--sinif-karti`): 1440'ta fotoğraf 404 px genişlik alır; 4:3 fotoğraf (404×303) kartla aynı
    boydadır. Tarama eşiği aşıldığında "(tarama eşiği aşıldı)" karar satırından alt satıra indi: karar tek satır kalır.
  - ~~Tarama notu Melanom kartında.~~ Sınıf kartına taşındı ("Üç ekran tek ızgara").
  - **Kompakt ölçüler (yalnızca bu ızgarada):** metrik kartları dolgusu 16/24 ve değeri 36 px. Hekim kontrol listesi
    dolgusu 16/24, onay kutusu 16 px, notu "ABCDE · modele gönderilmez, skora çevrilmez." (iç başlık "ABCDE
    değerlendirmesi" kaldırıldı: kart başlığıyla aynı işi yapıyordu).
  - **Üst menü aynı 1440 px kapsayıcıda.** Menünün sol kenarı sol sütunla, profilin sağ kenarı sağ sütunla aynı
    çizgide; menü solda kalır.
  - ~~Ayarlar sol menüsü tek satır.~~ Menü kaldırıldı ("Üç ekran tek ızgara").
  - Kabul (ölçüldü): 1440×900'de Yeni Analiz boş ve sonuç durumunda kaydırma yok (sayfa yüksekliği 900). 4 senaryo ×
    Normal/Tarama modu denendi; en uzun içerikte (tarama eşiği aşıldı + "Emin değil") şeridin alt kenarı 896 px'te.
    Üç sütunun alt kenarı aynı, şeridin sol ve sağ kenarı sol ve sağ sütunla aynı. Menünün sol kenarı ve profilin sağ
    kenarı da sütunlarla aynı çizgide: 1440'ta 24 / 1416, 1920'de 264 / 1656 px.
- **Üç ekran tek ızgara (2026-12-03, üçüncü yerleşim düzeltmesi, kullanıcı isteği):** ızgara yalnızca Yeni Analiz'deydi,
  bazı öğeler iki kez vardı ve kullanıcının tarayıcısındaki ~1280×720 boyut hiç denenmemişti. Genel kural (üç ekranda):
  her ekran aynı 1440 px kapsayıcıda; sütunların alt kenarları aynı çizgide; aynı satırdaki kartlar eşit yükseklikte ve
  içlerinde büyük boşluk yok; **bir şey iki yerde olmaz**. `AppShell` artık yalnızca üst menü + sayfanın ızgarası; ortak
  üç sütun gövdesi kaldırıldı.
  - **Kart uzayınca boşluk dağıtılır.** Kart satır boyuna uzarsa fazlalık tek yerde toplanmaz: "Nasıl çalışır?" ve
    "Olası sınıflar"da adımlar/sınıf satırları yüksekliği eşit paylaşır (`flex: 1`); Risk/Melanom kartlarında öğeler
    arasına paylaştırılır (`space-between`); Ayarlar kartlarında satırlar eşit paylaşır.
  - **Yeni Analiz, Hasta kartı:** başlık "Hasta" + durum etiketi, hasta adı alanı, tarih, kayıt no ("—" ya da "#0004"),
    Kaydet + "+" (yeni analiz). **Kaydetmenin tek yeri.** Yükle ve kamera butonları kalktı (ortadaki "Dosya seç" ve
    "Kameradan çek" ile aynı işi yapıyordu), küçük resim kalktı (fotoğraf hemen yanında). Ad analizden önce de
    yazılabilir; Kaydet sonuç gelene kadar pasif. Ad yeni dosyada silinmez, yalnızca "+" ile silinir.
  - **Risk ve Melanom kartlarının metni sabit:** analizden önce de görünür; boşta yalnızca sayı "—" ve çubuklar gri
    (eşik çizgisi boşta da var). Boş ve sonuç durumunda kartlar aynı boyda. Risk: kuralın kısa hâli (uzunu PDF'te).
    Melanom: "Siyah çizgi: tarama eşiği (%28), kalibre edilmiş olasılık. Normal modda karar en yüksek olasılıktır;
    Tarama modunda %28 ve üstünde melanom kararı verilir." Kullanıcının metnindeki "%28 üstü", kuralla aynı olsun diye
    "%28 ve üstünde" yazıldı (eşik ≥). Etiket satırı sabit 24 px: sonuçta etiket gelince boy değişmez. (2026-12-10'dan
    beri ızgarada 52 px, iki satır: bkz. "Sunum hazırlığı".)
  - **Tarama notu sınıf kartında** ("Karar: Melanom" altında): "Eşik %28 aşıldı: inceleme önerilir; bu uyarıların %47'si
    yanlış alarm." Melanom kartında kalsaydı metni sabit olmazdı. "En olası: …" yazılmaz: hemen altındaki listede 01.
    Uzun not PDF raporda aynen duruyor.
  - **Asistan:** tek öneri grubu, soru kutusunun hemen üstünde. Şablon çipler + LLM açıkken ve sonuç varken bir serbest
    soru örneği ("Melanom olasılığı neden bu düzeyde?"). Diğer iki eski örnek soru şablon çiplerle aynı işi yapıyordu
    ("Tarama modu ne değiştirir?", "Benzer sınıflar"): kaldırıldı. Boş durumda "Henüz analiz yok" mesaj alanının
    ortasında (dikey ve yatay). Asistan yalnızca Yeni Analiz'de.
  - **Hasta Kayıtları** (aynı ızgara, 260 / esnek / 380):

    | Satır | Sol (260) | Orta (esnek) | Sağ (380) |
    |---|---|---|---|
    | 1 | Hastalar: filtre + liste (satır 1-2; liste içinde kayar) | Mod seçici; fotoğraf + sınıf kartı | Hasta adı + kayıt geçmişi tablosu (içinde kayar) |
    | 2 | (liste) + en altta küçük Dışa/İçe aktar kartı | Risk + Melanom | Hekim kontrol listesi (kayıttaki değerler, salt okunur) |
    | 3 | Sınıf olasılıkları şeridi, tam genişlik | | |

    Asistan bu ekrandan kalktı: sohbet kaydedilmiyor, burada soru da sorulamıyordu, panel boş duruyordu. "Rapor taslağı"
    çipi ile "PDF rapor" butonu aynı işi yapıyordu: tek buton "Rapor taslağı (PDF)" + "İsimsiz", sınıf kartının altında.
    Tarih seçici kalktı (kayıt geçmişi tablosu aynı işi yapıyor). Yatay hasta başlık kartı kalktı (ad kayıt geçmişi
    kartının başlığında). Kontrol listesi salt okunur (değiştirmek Yeni Analiz'de, kaydetmeden önce/sonra).
  - **Ayarlar:** sol menü kalktı (sağdaki kartları tekrar ediyordu). Üstte tek satır: "Ayarlar" + Kayıtlı/Kaydedilmedi
    etiketi + kısa not | Sıfırla, Kaydet. Altında 2fr / 1fr ızgara, satırlar eşit yükseklikte: satır 1 Analiz
    varsayılanları | Model hakkında (4 metrik tek satırda, sınırlamalar kısa); satır 2 Profil + Asistan (yan yana) |
    Gizlilik (eski "Gizlilik ve veri" bölümü ile gizlilik kartı birleşti). "Otomatik özet" yalnızca Asistan kartında.
    Eski "Model hakkında" bölümündeki eşikler ve Grad-CAM notu zaten koyu kartta: tekrar yok.
  - **1280×720:** 1360 px altında sınıf kartı 260 px (fotoğraf sıkışmasın). Kaydırma var (kabul edildi), hizalar aynı.
  - Kabul (ölçüldü, Chrome headless, `?demo`, mock API; Yeni Analiz boş / sonuç (Normal) / eşik aşıldı (Tarama), Hasta
    Kayıtları, Ayarlar, Giriş):

    | Boyut | Sayfa yüksekliği | Sütun alt kenarları | Aynı satırdaki kartlar | Kart içi en büyük boşluk |
    |---|---|---|---|---|
    | 1280×720 | 895–932 (kayar, izinli) | eşit | eşit | 38 px (Hasta kartı, boş durum) |
    | 1440×900 | 900, hepsi (kaydırma yok) | eşit: Yeni Analiz 479/479, 723/723/723 (asistan 91–723); Kayıtlar 494/494, 722/722/722 (aktarma kartı 722) | eşit (Ayarlar 374/374, 310/310/310) | 31 px (yükleme alanı, içerik bilerek ortalı); diğerleri ≤ 17 |
    | 1920×1080 | 1080, hepsi | eşit (1440 ile aynı) | eşit | 1440 ile aynı |

    Boşluk ölçümü: kart içinde içerik olmayan en büyük dikey aralık (dolgu ve kartın kendi aralığı düşülür). Kayan
    alanların içindeki boşluk (asistanın mesaj alanı, hasta listesi, kayıt geçmişi tablosu) bu ölçüme girmez; o alan
    içerik geldikçe dolar.
- **Sunum hazırlığı (2026-12-10, kullanıcı isteği, `feature/demo`):**
  - **Melanom kartı etiketi moda göre.** Normal modda karar melanom değilken eşik aşılmışsa etiket **"Tarama modunda karar
    melanom olur"** (uyarı rengi). Eskiden "Eşik %28 aşıldı" yazıyordu: eşik yalnızca Tarama modunun kuralı, Normal'de bu
    yazı kararın melanom olduğunu ima ediyordu. Tarama modunda (ve Normal'de karar zaten melanomsa) "Eşik %28 aşıldı",
    eşiğin altında "Eşiğin altında": değişmedi. Uzun etiket alt satıra iner; Risk ve Melanom kartlarının başlık yeri
    ızgarada 52 px (iki satır): iki kartın büyük sayıları ("Orta" / "%37") aynı hizada kalır (1440 ve 1920'de ölçüldü:
    578/578, 590/590; 1280'de iki açıklama metni farklı sayıda satıra kırıldığı için 5 px fark, önceden de vardı).
  - **Kayıt silme.** Hasta Kayıtları > kayıt geçmişi tablosunda her satırın sonunda küçük "Sil"; tıklanınca satır
    "Kayıt #0003 kalıcı olarak silinsin mi? [Sil] [Vazgeç]" olur (uyarı zemini). `window.confirm` yerine satır içinde:
    hangi kaydın silineceği aynı satırda yazar, tasarımla uyumlu, test edilebilir. Tablo kendi içinde kaydığı için düzen
    büyümez. Silinen kayıt seçiliyse aynı hastanın kalan en yeni kaydı seçilir; hastanın son kaydıysa hasta listeden düşer
    (hasta ayrı saklanmaz, kayıtlardan türetilir). Numara geri verilmez (silinen #0003 başka kayda verilmez).
    Ayarlar > Gizlilik > "Hasta kayıtları" satırında "Yönet" yanında **"Tümünü sil"**: aynı satır "N kayıt silinsin mi? Geri
    alınamaz. [Sil] [Vazgeç]" olur, sonra "N kayıt silindi.". Yeni satır açılmadı (kart uzarsa 1440×900'de kaydırma
    çıkardı). Tümünü silmek kayıt sayacını da sıfırlar (sunum öncesi temizlik: sonraki kayıt yine #0001).
  - **Örnek görüntüler.** Yükleme alanında "ya da örnekle deneyin" + 4 küçük resim (48×36) + kaynak notu "HAM10000
    (Tschandl ve ark., 2018), CC BY-NC 4.0". Etiket sınıfı söylemez ("Örnek 3"), dosya adı da (`ornek-3.jpg`). Tıklanınca
    normal `/api/predict` akışı; otomatik kayda girmez. Örnek analizde fotoğrafın sol altında kaynak notu, fotoğrafın
    altında **"Gerçek tanı (HAM10000 etiketi): Melanom"** + seçili modun kararıyla karşılaştırma etiketi ("Karar aynı"
    vurgu / "Karar farklı" uyarı). Satır sınıf kartının içinde değil fotoğrafın altında: fotoğraf karttan kısa, orada boş
    yer var; kartın içinde iki satır daha sayfayı 1440×900'de 922 px'e uzatıyordu. Görüntüler ve beklenen sonuçlar:
    `frontend/src/samples.ts`.
  - **Yükleme alanı sıkıştı** (örneklere yer): ikon kutusu 64 → 52 px, aralık 16 → 12 px; 1360 px altında ikon gizli,
    "ya da örnekle deneyin" kendi satırında, dört küçük resim tek satırda.
  - **Grad-CAM (mock).** Mock haritası tasarım renkleriyle (soluk kırmızı/sarı/yeşil) çiziliyordu: fotoğrafa renk filtresi
    gibi biniyor, ısı haritasına benzemiyordu ("Grad-CAM seçili, etiket var, harita yok" şikâyeti). Artık sunucuyla aynı
    kodlama: renk jet, alfa = değer. Gerçek sunucuda harita zaten çiziliyordu; e2e artık pikselden doğruluyor (Grad-CAM
    açık / Orijinal karşılaştırması: değişen piksel > %5, doygun "ısı haritası rengi" piksel artışı > %1; eski mock'ta
    doygun piksel %0'dı).
  - Kabul (ölçüldü, Chrome headless, `?demo`, mock API; Yeni Analiz boş / örnek 3 / örnek 4 Normal ve Tarama, Hasta
    Kayıtları ve silme onayı, Ayarlar ve tümünü silme onayı):

    | Boyut | Sayfa yüksekliği | Satır alt kenarları |
    |---|---|---|
    | 1280×720 | Yeni Analiz boş 974, örnek sonucu 919; Kayıtlar 917; Ayarlar 943 (onayda 926). Kayar (izinli) | eşit (ör. örnek 4: 479/479, 747/747/747) |
    | 1440×900 | 900, hepsi (kaydırma yok) | eşit (boş: 479/479, 723/723/723; örnek 4: 482/482, 726/726/726) |
    | 1920×1080 | 1080, hepsi | eşit |

    1280'de yükseklik arttı (önceden 895–932): yükleme alanına örnekler, metrik kartlarına iki satırlık başlık eklendi.
- Giriş ekranı demo (buton "Demo girişi", alanlar isteğe bağlı), Ayarlar'da oturum zaman aşımı yok, akiec adı, risk
  skalası renkleri, 7 sınıflık tablo, karar ile en olası sınıfın ayrı gösterimi: ayrıntılar aşağıda ve "Adım 2" bölümünde.

## Ekranlar

| # | Ekran | Figma node | Görüntü |
|---|---|---|---|
| 1 | Giriş (demo) | `17:1247` | `screens/01_giris_17-1247.png` |
| 2 | Yeni Analiz, boş | `17:390` | `screens/02_yeni_analiz_bos_17-390.png` |
| 3 | Yeni Analiz, sonuç | `17:30` | `screens/03_yeni_analiz_sonuc_17-30.png` |
| 4 | Hasta Kayıtları | `17:723` | `screens/04_hasta_kayitlari_17-723.png` |
| 5 | Ayarlar | `17:1045` | `screens/05_ayarlar_17-1045.png` |
| - | Bileşenler (buton, chip) | `17:21` | `screens/06_bilesenler_17-21.png` |
| - | Tasarım notları | `17:1337` | `screens/07_tasarim_notlari_17-1337.png` |
| 6 | Yükleniyor, hata (Figma'da yok) | - | Bu belgede tanımlandı, aşağıda |

## Temel kurallar

- **Font:** Geist (Regular 400, Medium 500, SemiBold 600). Açık lisanslı (OFL), npm paketi `geist` ile yerelde.
- **Köşe yuvarlaklığı her yerde 0.** Menü, buton, form alanı, kart, etiket, küçük resim dahil.
- **Gölge çok az:** yalnızca menü şeridi, açılır kartlar (sınıf kartı) ve yükleme alanı.
- **Animasyon yok** (giriş ekranı dahil). Durum geçişleri anlık.
- **Lezyon çizimi yok.** Fotoğraf alanları ve küçük resimler yer tutucudur, yüklenen gerçek fotoğraf gelir. Grad-CAM açılınca
  ısı haritası fotoğrafın üstüne biner.
- **Uydurma skor yok.** Ekranda yalnızca modelin gerçek çıktıları ve onlardan sabit bir kuralla türetilen değerler (risk
  seviyesi, "emin değil") görünür. ABCDE kontrol listesi hekimin kendi işaretlemesidir, skor değildir.
- **Demo:** isimler uydurmadır; gerçek hasta verisi yok. Kayıtlar yalnızca tarayıcıda (IndexedDB) saklanır.

## Renkler (token adları frontend'de CSS değişkeni olur)

| Token | Değer | Kullanım |
|---|---|---|
| `--zemin` | `#ECEBE6` | sayfa zemini |
| `--kart` | `#F6F5F1` | panel / kart zemini, arama kutusu, profil |
| `--beyaz` | `#FFFFFF` | iç kutular, form alanı, satır, chip |
| `--metin` | `#141414` | ana metin, siyah buton |
| `--metin-2` | `#77756F` | ikincil metin |
| `--metin-3` | `#A3A19B` | soluk metin, yer tutucu, tablo başlığı |
| `--cizgi` | `#E6E4DE` | tablo ayırıcı, küçük resim zemini |
| `--vurgu` | `#D6CFC2` | avatar, "Tamamlandı" / "Emin" etiketi, ikon kutusu |
| `--vurgu-metin` | `#4A4236` | vurgu zemini üstündeki yazı |
| `--acik` | `#E9E7E1` | açık buton, nötr etiket, boş çubuk / skala |
| `--menu` | `#161616` | üst menü şeridi, seçili satır, Model hakkında kartı |
| `--menu-pasif` | `#D2D0CA` | menüde pasif sekme yazısı |
| `--koyu-metin-2` | `#A9A7A1` | koyu zeminde ikincil yazı |
| `--koyu-kart` | `#232323` | koyu kartın içindeki metrik kutuları |
| `--risk-dusuk` | `#8FA876` | düşük risk noktası / skala |
| `--risk-orta` | `#D4AE5C` | orta risk |
| `--risk-yuksek` | `#D0584F` | yüksek risk |
| `--melanom` | `#E8968A` | melanom olasılık çubuğu |
| `--uyari-zemin` | `#FBE3D6` | "Emin değil", "Eşik aşıldı", "Kaydedilmedi" etiketi zemini |
| `--uyari-metin` | `#B4541A` | aynı etiketlerin yazısı |

Ek tonlar (Figma'dan): onay kutusu çerçevesi `#C9C6BE`, yükleme alanı kesikli çerçeve `#BDBAB2`, fotoğraf alanı çerçevesi
`#D6D3CC`, pasif gönder butonu `#CFCCC5`, koyu etiket `#2E2E2E`, koyu zeminde metin `#C9C7C1` / `#8E8C86`.
Skala ve çubuklarda pasif bölümler aynı rengin %30 saydamıdır (örn. `rgba(212,174,92,.3)`).

Giriş ekranı sol paneli: `linear-gradient(124deg, #D0CBC0 0%, #E3E1DA 36%, #ECEBE6 71%)` ve iki bulanık yumuşak ışık
(`icons/yumusak-isik-1.svg`, `-2.svg`), hareketsiz.

## Yazı ölçüleri

| Rol | Boyut / ağırlık | Not |
|---|---|---|
| Giriş başlığı | 58 px Medium, satır 1.04, harf aralığı −2.32 px | |
| Form başlığı | 36 px Medium, −1.44 px | "Tekrar hoş geldiniz" |
| Metrik değeri | 42 px Medium, satır 1.05, −1.68 px | "Orta", "%38" |
| Sayfa başlığı | 23 px Medium, −0.69 px | "Analiz #0142" |
| ~~Logo yazısı~~ | ~~21 px Medium~~ | Kaldırıldı (bkz. "Figma'dan farklar") |
| Panel başlığı | 17 px Medium, −0.17 px | "Son analizler" |
| Menü sekmesi | 15 px (aktif Medium, pasif Regular) | |
| Gövde / satır adı | 14–14.5 px | buton 14.5 px Medium |
| İkincil satır | 12.5–13.5 px Regular | |
| Etiket / tablo başlığı | 11.5 px | |

## Yerleşim (masaüstü, tasarım genişliği 1440 px)

> 2026-12-03'ten beri geçerli ölçüler "Figma'dan farklar > Yerleşim düzeltmesi"nde; bu bölüm Figma'nın orijinali.

- Sayfa: dolgu üst 22, yan 24, alt 24. Üst menü ile gövde arası 18.
- **Üst menü:** solda logo (30 px ikon + yazı, 330 px alan); ortada siyah şerit (`--menu`, dolgu 5, sekmeler arası 2,
  gölge `0 8px 20px rgba(26,23,13,.18)`), aktif sekme beyaz zemin + ikon + koyu yazı; sağda arama (220×48, `--kart`) ve
  profil kutusu (avatar 38 px `--vurgu`).
- **Gövde: üç sütun**, aralar 16: sol **290 px**, orta esnek, sağ **400 px**. Sütun içi kartlar arası 14.
- Kart iç dolgusu 14–18; satırlar dolgu 7/10, küçük resim 40 px.
- Görüntü alanı yüksekliği 540: üstte mod seçici + model rozeti, altında fotoğraf alanı (356×476) ve sağında üstüne
  binen **sınıf kartı** (300 px, beyaz, gölge `0 14px 34px rgba(26,23,13,.14)`).
- **Dar ekran (< 1100 px):** sütunlar alt alta (orta, sağ, sol sırasıyla), menü yatay kaydırılabilir. Telefonda
  (< 640 px) görüntü alanı tam genişlik, sınıf kartı fotoğrafın altına iner.

## Bileşenler

| Bileşen | Ölçü / görünüm | Ekran |
|---|---|---|
| Buton/Siyah | yükseklik 46 (girişte 54), yan dolgu 22, `--metin` zemin, beyaz 14.5 px Medium | hepsi |
| Buton/Açık | aynı ölçü, `--acik` zemin, koyu yazı | hepsi |
| İkon butonu | 46×46 siyah ya da açık; 36×36 beyaz (asistan başlığı) | 2, 3, 4 |
| Chip (öneri) | beyaz, dolgu 7/12, 13 px link ikonu + 12 px Medium | asistan |
| Etiket | dolgu 3/9, 11.5 px Medium; türleri: nötr (`--acik`), vurgu (`--vurgu`), uyarı (`--uyari-*`) | hepsi |
| Seçici (segment) | `--kart` zemin, dolgu 4; aktif öğe siyah + beyaz yazı | mod, tarih, Ayarlar |
| Model rozeti | `--kart`, 8 px yeşil nokta + "Model hazır" / "ConvNeXt-T · v1" | 2, 3, 4 |
| Liste satırı | küçük resim 40 + ad + alt satır + 8 px risk noktası; seçili satır beyaz + hafif gölge | 2, 3, 4 |
| Yükleme alanı | beyaz %60, 1.5 px kesikli çerçeve, 52 px siyah ikon kutusu (1360 px altında yok), iki buton, 4 örnek küçük resim (48×36) + kaynak notu | 2 |
| Fotoğraf alanı | `--kart`, 1 px çerçeve; yüklenen fotoğraf + Grad-CAM katmanı; Grad-CAM açıkken sol üstte "Grad-CAM: <sınıf> için" etiketi; örnek görüntüde sol altta kaynak notu, altında gerçek tanı satırı | 3, 4 |
| Sınıf kartı | ilk 3 sınıf; 1. satır siyah, diğerleri `--kart`; sıra kutusu 30 px; altta Grad-CAM / Orijinal | 3, 4 |
| Risk kartı | 42 px değer, 3 parçalı skala (20 px yükseklik, ara 5), "Düşük · Orta · Yüksek"; altında kural açıklaması (metin `docs/api.md`) | 3, 4 |
| Melanom kartı | 42 px yüzde, `--acik` çubuk üstünde `--melanom` dolgu, siyah 2×28 eşik çizgisi; etiket: "Eşiğin altında" / "Eşik %28 aşıldı" / Normal modda karar melanom değilken "Tarama modunda karar melanom olur" | 3, 4 |
| Sınıf olasılıkları şeridi | 7 eşit hücre, sabit sıra: ad; kod + tür noktası + tür; yüzde; 4 px çubuk; karar sınıfı koyu kenarlık (Figma'da tablo; bkz. "Yeni Analiz ızgarası") | 2, 3, 4 |
| Asistan paneli | başlık (44 px siyah ikon), mesaj balonları (asistan beyaz, hekim siyah), chip'ler, soru kutusu | 2, 3 |
| Hekim kontrol listesi | ABCDE, 16 px onay kutuları (seçili siyah + beyaz tik); Hasta Kayıtları'nda salt okunur | 2, 3, 4 |
| Kayıt geçmişi tablosu | Tarih / Sonuç / Risk / Mod / "Sil" (satır içi onay) | 4 |
| Anahtar (toggle) | 46×28 | 5 |
| Kaydırıcı | 180 px, 6 px ray | 5 |
| Model hakkında kartı | `--menu` zemin, 4 metrik kutusu (`--koyu-kart`), eşik etiketleri, Grad-CAM notu (seed 42) | 5 |

## Ekran notları ve kararlar

**1. Giriş (demo).** Form görünür ama gerçek kimlik doğrulama yok. "Giriş yap" butonu **"Demo girişi"** olur ve doğrudan
Yeni Analiz'e gider; e-posta ve şifre alanları kaldırılmaz ama zorunlu değildir. Alttaki "Güvenli bağlantı · 15 dk işlem
yapılmazsa oturum kapanır" satırı **"Demo: gerçek hesap yok, veriler yalnızca bu tarayıcıda"** olur. "Şifremi unuttum"
ve "Beni hatırla" kaldırılır.

**2. Yeni Analiz, boş.** (Yerleşim 2026-12-03'ten beri ızgara: "Figma'dan farklar > Yeni Analiz ızgarası" ve "Üç ekran
tek ızgara"; aşağıdaki Figma tarifinden farkları orada.) Sol: son analizler ve yüksek riskli kayıtlar (IndexedDB'den), hekim kontrol listesi. Orta:
yükleme alanı ve "Nasıl çalışır?" 3 adım kartı. Yükleme alanı altında sabit uyarı: **"Yalnızca dermoskopi görüntüsü
yükleyin. JPG veya PNG, en fazla 10 MB."** Dermoskopi algılayıcısı yok; yalnızca dosya türü ve boyutu kontrol edilir.
Sağ: asistan "Henüz analiz yok", chip'ler "Model nasıl çalışır?" ve "Hangi görüntüler uygun?"; soru kutusu pasif.

**3. Yeni Analiz, sonuç.** Başlıkta analiz numarası, tarih, **hasta adı alanı + Kaydet** (kayıt IndexedDB'ye gider).
Sınıf kartı ilk 3 sınıfı ve "Emin değil" etiketini gösterir. Grad-CAM / Orijinal geçişi. Risk ve melanom kartları,
asistan şablon özeti, 7 sınıflık şerit.

**4. Hasta Kayıtları.** (2026-12-03'ten beri Yeni Analiz ızgarası; asistan ve tarih seçici yok: "Üç ekran tek
ızgara".) Figma'da: Sol: hasta listesi + risk filtresi (Tümü / Yüksek / Orta / Düşük). Orta: seçili hastanın kaydı;
tarih seçici yalnızca hangi kaydın gösterildiğini değiştirir (fotoğraf karşılaştırma yok). Sağ: asistan (seçili kayıt
hakkında) ve kayıt geçmişi tablosu. Panelin altında not: **"Kayıtlar yalnızca bu tarayıcıda saklanır."**

**5. Ayarlar.** (2026-12-03'ten beri sol menü yok, 2 sütunlu ızgara: "Üç ekran tek ızgara".) Analiz varsayılanları: varsayılan mod, Grad-CAM açık başlasın, Grad-CAM yoğunluğu, "emin değilim"
uyarısı, asistan otomatik özet. **"Oturum zaman aşımı" satırı kaldırılır.** Sol menüde "Gizlilik ve veri" alt yazısı
"Arşiv, oturum süresi" yerine "Tarayıcıdaki arşiv"; "Profil" alt yazısı "Ad, unvan" (şifre yok). Sağda Model hakkında
(v1 sayıları) ve gizlilik maddeleri. Ayarlar da tarayıcıda (localStorage) saklanır.

### Asistan v1 (LLM yok)

- Analizden sonra **şablon özet**: cümle kalıpları sabit, sayılar doğrudan model çıktısından. Örnek: "En olası sınıf
  melanositik nevüs (%52). Melanom olasılığı %38, tarama eşiğinin (%28) üzerinde. Risk: Orta. Model emin değil; hekim
  incelemesi önerilir."
- Chip'ler sabit cevap ya da sabit eylem tetikler: "Tarama modu ne değiştirir?" (sabit metin), "Benzer sınıflar" (ilk 3
  sınıf), "Rapor taslağı" (PDF), "Model nasıl çalışır?", "Hangi görüntüler uygun?", "Grad-CAM'i yorumla" (Grad-CAM'in ne
  olduğunu anlatan sabit metin; görüntüye özel yorum **yok**).
- ~~"Soru yazın…" kutusu W6'ya kadar pasif~~: W6'da açıldı, aşağıda "Asistan v2".
- Figma'daki örnek sohbette asistan Grad-CAM için "sol üst kenardaki düzensiz koyu pigment" diyor. Bu, görüntüyü yorumlayan
  bir model gerektirir; v1'de yapılmaz, örnek metin yalnızca görsel amaçlıdır.

### Asistan v2: serbest soru (W6, 2026-12-03)

- **Kutu yalnızca Yeni Analiz'de ve sonuç varken açık**, ve yalnızca sunucuda LLM anahtarı varsa (`/model`
  `assistant.llm`). Anahtar yoksa pasif: "Serbest soru kapalı (sunucuda LLM anahtarı yok)". Hasta Kayıtları'nda pasif.
- Kutunun altında sunucudan gelen **gizlilik uyarısı** (`assistant.notice`, ör. Gemini ücretsiz sürüm uyarısı), 11 px gri.
- Cevap beklenirken asistan balonunda italik "Yazıyor…", kutu kilitli. En fazla 500 karakter, Enter ile gönderilir.
- `fallback: true` cevabın altında 11 px gri not: "Otomatik cevap kontrolden geçmedi; yerine sonuç özeti gösterildi."
- Asistan yoğun / ulaşılamıyor (503): **uyarı renkli balon** (uyarı zemini) = sunucunun mesajı + "Sonuç özeti: …" (şablon).
  Çipler çalışmaya devam eder.
- 429: balonda sunucunun mesajı; kutu `Retry-After` kadar kilitli, yer tutucu geri sayar ("Çok fazla soru: N saniye
  sonra tekrar sorabilirsiniz"). **Otomatik tekrar deneme yok.**
- **Gizlilik: sohbet saklanmaz.** Yalnızca sayfa açıkken bellekte (React state) durur; yeni analizde ve sayfa
  değişiminde silinir. Hasta kaydına, JSON dışa aktarmaya ve PDF rapora **hiç girmez** (soru metni hasta bilgisi
  içerebilir). Ayarlar > Gizlilik'te "Asistan sohbeti" satırı bunu söyler.
- **Bu bir demo kararıdır; maliyeti var (2026-12-03, rapora "sınırlama" olarak girer).** Sayfa yenilenince ya da yeni
  analizde sohbet kaybolur; hekim sonradan asistanın ne dediğini göremez, PDF'te yoktur. Gerçek klinik kullanımda kabul
  edilmezdi: sistemin hekime ne söylediği **denetim kaydının parçasıdır (izlenebilirlik)**. O durumda sohbet kayda
  şifreli, erişim kontrollü, saklama süresi tanımlı ve onaylı (kurum/etik kurul) olarak eklenmeliydi.
- Geçmiş olarak yalnızca sunucunun imzaladığı LLM cevapları ve soruları gönderilir (son 3 çift); çip cevapları ve hata
  mesajları gönderilmez. Görüntü ve Grad-CAM hiç gönderilmez.

## Figma'da olmayan durumlar (aynı tasarım diliyle)

| Durum | Görünüm |
|---|---|
| **Yükleniyor** | Fotoğraf alanında yüklenen fotoğraf soluk (%50 opaklık) görünür; ortasında `--kart` kutu: "Analiz ediliyor…" + ince, animasyonsuz 3 parçalı ilerleme (yükleme → model → Grad-CAM, biten parça siyah). Başlık etiketi "Analiz ediliyor" (nötr). Sınıf kartı, metrik kartları ve tablo "—" ile kalır. Butonlar pasif. |
| **Hata: dosya** | Yükleme alanının altında uyarı etiketi zemininde satır: "Bu dosya yüklenemedi: yalnızca JPG veya PNG, en fazla 10 MB." Yükleme alanı boş durumda kalır. |
| **Hata: sunucu** | Görüntü alanında `--kart` kutu, 46 px açık ikon kutusu, "Analiz yapılamadı" (15 px Medium), "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin." + Buton/Siyah "Tekrar dene". Model rozeti kırmızı nokta + "Model ulaşılamıyor". |
| **Emin değil** | Sınıf kartında ve risk kartı yanında uyarı etiketi "Emin değil"; asistan özetinin son cümlesi "Model emin değil; hekim incelemesi önerilir." (Figma 17:30 bu durumu gösteriyor.) |
| **Kayıt yok** | Hasta Kayıtları'nda listede "Henüz kayıt yok", ortada "Bir analizi hasta adıyla kaydedince burada görünür." |

## Adım 2'de (W1, `docs/api.md`) karara bağlanacak açık konular

1. ✅ **Risk seviyesi kuralı (kullanıcı kararı, 2026-11-26).** Yalnızca model çıktısı ve mevcut eşikler (tarama 0.28,
   güven 0.85):
   - **Yüksek:** karar kötü huylu (mel veya bcc). Tarama modunda mel ≥ 0.28 ise karar mel.
   - **Orta:** karar akiec, ya da karar iyi huylu ama en yüksek olasılık < 0.85 (emin değil).
   - **Düşük:** karar iyi huylu (nv, bkl, df, vasc) ve en yüksek olasılık ≥ 0.85.
   Kural `docs/api.md`'de; risk kartının altında kısa açıklaması yazar.
2. ✅ **Tarama modunda karar ile en olası sınıf ayrı gösterilir (kullanıcı kararı).** Örnek: "Karar: Melanom (tarama
   eşiği aşıldı)" ve altında "En olası sınıf: nevüs %52". Figma 17:30'daki örnekte risk **Orta değil Yüksek** olmalı
   (karar mel).
3. ✅ **akiec adı:** "Aktinik keratoz / Bowen" (HAM10000'de akiec ikisini kapsar).
4. ✅ **Risk skalası:** aktif parça risk rengini alır (`--risk-dusuk` / `--risk-orta` / `--risk-yuksek`), diğerleri %30 saydam.
5. ✅ **Sınıf olasılıkları:** 7 sınıfın hepsi (Figma 5 satır gösteriyor). 2026-12-03'ten beri yatay şerit, sabit sıra.
6. ✅ **PDF rapor tarayıcıda üretilir** (kayıt tarayıcıda, sunucuya veri gitmez); backend'de rapor uç noktası yok.
7. ✅ **Grad-CAM sınıfa göre:** iki modun kararı için ayrı harita (aynıysa tek). Görüntünün üstünde "Grad-CAM: <sınıf>
   için" etiketi. Model hakkında kartına not: "Grad-CAM yalnızca seed 42 modelinden üretilir; olasılıklar iki modelin
   ortalamasıdır."
