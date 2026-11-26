import { AppShell } from '../components/AppShell';
import { Panel } from '../components/ui';

// Geçici: adım 3d'de Figma 17:723'e göre yapılacak.
export default function HastaKayitlari() {
  return <AppShell left={<Panel title="Tüm hastalar" />} middle={<Panel title="Hasta Kayıtları" subtitle="Yakında" />} right={<Panel title="Kayıt geçmişi" />} />;
}
