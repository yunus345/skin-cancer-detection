// Hazır örnek görüntüler (IDEAS.md "Web: hazır örnek görüntüler", 2026-12-10). Kullanıcının elinde dermoskopi görüntüsü
// yok ve gerçek hasta görüntüsü yüklememeli; sunumda da tek tıkla farklı sonuçlar gösterilebilsin.
//
// - Görüntüler HAM10000 İÇ TEST setinden (splits/ham10000_lesion_split_v1.csv, split=test): model eğitimde ve eşik
//   seçiminde bunları görmedi, sonuç dürüst. Dosyalar orijinal baytlarıyla kopyalandı (yeniden kodlanmadı: pikseller
//   değişse olasılıklar da biraz değişirdi).
// - Dosya adı sınıfı ele vermez (ornek-N.jpg): ağ sekmesinde ya da adres çubuğunda cevap okunmasın. Gerçek tanı yalnızca
//   analizden sonra, sonucun altında gösterilir.
// - Örnek analiz normal /api/predict akışından geçer; otomatik kayda GİRMEZ, yalnızca Kaydet'e basılırsa girer.
//
// Beklenen sonuçlar (final_v1, 2026-12-10, /api/predict ile ölçüldü; frontend/src/api/mock.ts aynı olasılıkları döndürür):
//   ornek-1  ISIC_0027264  nv     nv %97,3                 Normal nv / Düşük     Tarama nv / Düşük
//   ornek-2  ISIC_0028816  akiec  akiec %96,3              Normal akiec / Orta   Tarama akiec / Orta
//   ornek-3  ISIC_0033678  mel    mel %96,4                Normal mel / Yüksek   Tarama mel / Yüksek
//   ornek-4  ISIC_0033186  mel    nv %54,9, mel %37,4      Normal nv / Orta (yanlış, emin değil)   Tarama mel / Yüksek
// ornek-4 mod farkını gösterir: Normal modda model yanılır, Tarama modu (eşik %28) melanomu yakalar.

import type { ClassCode } from './api';

export type Sample = {
  file: string; // public/ornekler altındaki dosya adı
  truth: ClassCode; // HAM10000 etiketi (dx); bu dördünün hepsi histopatolojiyle doğrulanmış (dx_type=histo)
  isic: string; // HAM10000 image_id: kaynağa dönüp bakılabilsin
};

export const SAMPLES: Sample[] = [
  { file: 'ornek-1.jpg', truth: 'nv', isic: 'ISIC_0027264' },
  { file: 'ornek-2.jpg', truth: 'akiec', isic: 'ISIC_0028816' },
  { file: 'ornek-3.jpg', truth: 'mel', isic: 'ISIC_0033678' },
  { file: 'ornek-4.jpg', truth: 'mel', isic: 'ISIC_0033186' },
];

export const SAMPLE_SOURCE = 'HAM10000 (Tschandl ve ark., 2018), CC BY-NC 4.0';

/** Vite `public/` klasörü derlemede kökten sunulur (FastAPI de dist'teki dosyaları aynı adresten verir). */
export const sampleUrl = (s: Sample) => `${import.meta.env.BASE_URL}ornekler/${s.file}`;

/** Örnek görüntüyü indirip yüklenen dosyayla aynı türde bir File yapar: sonra akış kullanıcı yüklemesiyle aynı. */
export async function loadSample(s: Sample): Promise<File> {
  const res = await fetch(sampleUrl(s));
  if (!res.ok) throw new Error(`örnek görüntü alınamadı (${res.status})`);
  return new File([await res.blob()], s.file, { type: 'image/jpeg' });
}
