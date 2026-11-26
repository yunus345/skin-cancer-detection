import { useEffect, useState } from 'react';
import { api, usingMock } from '../api';
import { AppShell } from '../components/AppShell';
import { Button, Chip, IconButton, ListRow, ModelBadge, Panel, Segmented, Tag } from '../components/ui';

// GEÇİCİ: adım 3a'nın bileşen vitrini. Adım 3c'de Figma 17:390 / 17:30'a göre gerçek ekranla değişecek.
export default function YeniAnaliz() {
  const [mode, setMode] = useState<'normal' | 'tarama'>('normal');
  const [health, setHealth] = useState<boolean | null>(null);

  useEffect(() => {
    api.health().then((h) => setHealth(h.status === 'ok')).catch(() => setHealth(false));
  }, []);

  return (
    <AppShell
      left={
        <Panel title="Son analizler" subtitle="Liste satırı ve risk noktaları">
          <ListRow title="Elif Kaya" subtitle="Nevüs · 09:40" risk="dusuk" current />
          <ListRow title="Burak Şahin" subtitle="Bazal hücreli karsinom · 13:05" risk="orta" />
          <ListRow title="Zeynep Arslan" subtitle="Melanom şüphesi · 11:30" risk="yuksek" />
        </Panel>
      }
      middle={
        <Panel title="Bileşen vitrini (geçici)" subtitle={usingMock ? 'API: mock' : 'API: gerçek backend'}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: 4 }}>
            <Segmented label="Mod" value={mode} onChange={setMode} options={[{ value: 'normal', label: 'Normal' }, { value: 'tarama', label: 'Tarama' }]} />
            <ModelBadge ok={health} text={health === false ? 'Model ulaşılamıyor' : 'Model hazır'} />
            <Button>Dosya seç</Button>
            <Button variant="acik">Kameradan çek</Button>
            <IconButton icon="upload" label="Fotoğraf yükle" />
            <IconButton icon="plus-koyu" label="Yeni" variant="acik" />
            <Tag>Fotoğraf bekleniyor</Tag>
            <Tag tone="vurgu">Tamamlandı</Tag>
            <Tag tone="uyari">Emin değil</Tag>
          </div>
        </Panel>
      }
      right={
        <Panel title="Asistan" subtitle="Öneri çipleri">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Chip>Model nasıl çalışır?</Chip>
            <Chip>Hangi görüntüler uygun?</Chip>
          </div>
        </Panel>
      }
    />
  );
}
