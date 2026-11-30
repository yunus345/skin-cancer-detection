// PDF için görüntüler. react-pdf, ekrandaki SVG üst üste bindirmeyi (LesionImage) çizemez; bu yüzden görüntü burada
// canvas'ta hazırlanır ve PDF'e tek parça JPEG olarak girer.
//
// Hizalama kuralı ekrandakiyle aynı: model görüntüyü kırpmadan kareye sıkıştırdığı için Grad-CAM haritası fotoğrafın
// TAM dikdörtgenine esnetilir (drawImage hedef genişlik/yükseklik = fotoğrafınki). Oran korunursa harita kayar.

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görüntü okunamadı.'));
    img.src = src;
  });

export type ReportImages = { original: string; overlay: string | null; width: number; height: number };

/**
 * image: kayıttaki küçültülmüş fotoğraf (zaten EXIF'siz). heatmap: o modun karar sınıfının Grad-CAM'i (data URL).
 * Dönen değerler data URL: react-pdf <Image src> bunları doğrudan kabul eder.
 */
export async function reportImages(image: Blob, heatmap: string | null, opacity: number): Promise<ReportImages> {
  const url = URL.createObjectURL(image);
  try {
    const photo = await loadImage(url);
    const canvas = Object.assign(document.createElement('canvas'), { width: photo.naturalWidth, height: photo.naturalHeight });
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(photo, 0, 0);
    const original = canvas.toDataURL('image/jpeg', 0.9);

    let overlay: string | null = null;
    if (heatmap) {
      const map = await loadImage(heatmap);
      ctx.globalAlpha = opacity;
      ctx.drawImage(map, 0, 0, canvas.width, canvas.height); // esnet: fotoğraf dikdörtgenine tam otursun
      ctx.globalAlpha = 1;
      overlay = canvas.toDataURL('image/jpeg', 0.9);
    }
    return { original, overlay, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
