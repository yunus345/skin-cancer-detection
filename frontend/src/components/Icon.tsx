// Figma'dan indirilen SVG ikonlar (docs/design/figma/icons → src/assets/icons). Renkleri SVG'nin içinde;
// aynı ikonun açık ve koyu zemin için ayrı dosyaları var (ör. "plus" / "plus-beyaz").

const files = import.meta.glob('../assets/icons/*.svg', { eager: true, import: 'default' }) as Record<string, string>;

const ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.svg', ''), url]),
);

export type IconName = keyof typeof ICONS & string;

export function Icon({ name, size = 18, alt = '' }: { name: IconName; size?: number; alt?: string }) {
  const src = ICONS[name];
  if (!src) throw new Error(`İkon yok: ${name}`); // yanlış adı geliştirme sırasında hemen görmek için
  return <img src={src} width={size} height={size} alt={alt} style={{ display: 'block', flexShrink: 0 }} />;
}
