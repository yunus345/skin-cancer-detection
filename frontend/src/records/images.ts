// Kayda giren görüntüler tarayıcıda küçültülür: arşiv küçük kalsın (orijinal 10 MB'a kadar olabilir).
// Küçültülmüş kopya yalnızca görüntülemek içindir; analiz her zaman yüklenen orijinal dosyayla yapılır.
//
// EXIF temizliği: görüntü canvas'a piksel olarak çizilip YENİDEN kodlanır. Canvas yalnızca pikselleri taşır; orijinal
// dosyadaki EXIF (GPS konumu, cihaz, çekim tarihi) yeni JPEG'e geçmez. Bu yüzden kayıtta ve dışa aktarılan JSON'da
// meta veri yoktur. (Sunucuya giden orijinal dosyanın EXIF'i backend'de temizlenir, api.md.)

export async function downscale(file: Blob, maxEdge: number, quality = 0.85): Promise<Blob> {
  // 'from-image': telefon fotoğraflarındaki yön bilgisi EXIF silinmeden ÖNCE piksellere uygulanır, görüntü yan dönmez.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Görüntü küçültülemedi.'))), 'image/jpeg', quality),
  );
}
