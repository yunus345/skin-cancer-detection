import { AppShell } from '../components/AppShell';
import { Panel } from '../components/ui';

// Geçici: adım 3e'de Figma 17:1045'e göre yapılacak.
export default function Ayarlar() {
  return <AppShell left={<Panel title="Ayarlar" subtitle="Hesap ve uygulama" />} middle={<Panel title="Analiz varsayılanları" subtitle="Yakında" />} right={<Panel title="Model hakkında" />} />;
}
