// Lezyon fotoğrafı + Grad-CAM katmanı. Analiz ekranı ve Hasta Kayıtları aynı bileşeni kullanır.
//
// Neden SVG: model görüntüyü kırpmadan 384×384'e sıkıştırır, Grad-CAM o kare uzayda hesaplanır. Haritanın fotoğrafa
// doğru oturması için FOTOĞRAFIN DİKDÖRTGENİNE ESNETİLMESİ gerekir (oranı korunursa kayar). Backend haritayı zaten
// fotoğraf oranında gönderiyor (api.md), ama burada bu varsayıma güvenmiyoruz: viewBox fotoğrafın boyutu, fotoğraf
// oranı korunarak kutuya sığar (meet), harita ise preserveAspectRatio="none" ile tam fotoğraf dikdörtgenine yayılır.
// Harita kare de gelse, fotoğraf oranında da gelse aynı yere oturur.

import { useEffect, useState } from 'react';

export function LesionImage({ src, heatmap, opacity, dim, alt = 'Yüklenen fotoğraf' }: {
  src: string;
  heatmap?: string | null;
  opacity: number;
  dim?: boolean;
  alt?: string;
}) {
  // Fotoğrafın gerçek piksel boyutu (viewBox için). Kayıttaki küçültülmüş kopyada da oran aynı.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = src;
  }, [src]);

  // Akışta (2026-12-03): genişlik kutunun genişliği, yükseklik fotoğrafın oranından (viewBox). Kutu fotoğrafın
  // oranına uyar; üstte/altta boş alan kalmaz. Boyut gelene kadar 4:3 yer tutucu (HAM10000 oranı), sayfa zıplamasın.
  if (!size) return <svg viewBox="0 0 4 3" aria-hidden style={{ display: 'block', width: '100%', height: 'auto' }} />;
  return (
    <svg
      viewBox={`0 0 ${size.w} ${size.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={alt}
      style={{ display: 'block', width: '100%', height: 'auto', opacity: dim ? 0.5 : 1 }}
    >
      <image href={src} x="0" y="0" width={size.w} height={size.h} />
      {heatmap && <image href={heatmap} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" opacity={opacity} />}
    </svg>
  );
}
