// Kayda giren görüntüler tarayıcıda küçültülür: arşiv küçük kalsın (orijinal 10 MB'a kadar olabilir).
// Küçültülmüş kopya yalnızca görüntülemek içindir; analiz her zaman yüklenen orijinal dosyayla yapılır.

export async function downscale(file: Blob, maxEdge: number, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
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
