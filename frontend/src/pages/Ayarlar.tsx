// Ayarlar (Figma 17:1045). Ayarlar yalnızca bu tarayıcıda (localStorage). Kullanıcı kararı: "Oturum zaman aşımı" yok.
// Değişiklikler önce taslakta tutulur; "Kaydet"e basılınca yazılır. Yeni Analiz ekranı açılırken ayarları okur.

import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { type ModelResponse } from '../api';
import { percent } from '../api/format';
import { AppShell } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { Button, ModelWaiting, Panel, Segmented, Slider, Switch, Tag } from '../components/ui';
import { useModelInfo } from '../api/useModelInfo';
import { DOCTOR } from '../demo';
import { deleteAllRecords } from '../records/db';
import { useRecords } from '../records/useRecords';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../settings';
import s from './ayarlar/Ayarlar.module.css';

function Row({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.row}>
      <div className={s.rowText}>
        <p className={s.rowTitle}>{title}</p>
        {sub && <p className={s.rowSub}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/**
 * Gizlilik > Hasta kayıtları: Yönet + Tümünü sil (sunum öncesi temizlik). Silme iki adımlı ve aynı satırda: ilk tık soruyu
 * açıklama satırına yazar, ikinci "Sil" bütün kayıtları kalıcı olarak siler. Yeni satır açılmadı: kart uzarsa ızgara
 * 1440x900'de kaydırma çubuğu çıkarırdı.
 */
function RecordsRow({ count, onManage }: { count: number; onManage: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const removeAll = async () => {
    setBusy(true);
    try {
      const n = await deleteAllRecords();
      setMessage(`${n} kayıt silindi.`);
    } catch {
      setMessage('Kayıtlar silinemedi. Tarayıcı depolaması kapalı olabilir.');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };
  if (confirming)
    return (
      <Row title="Hasta kayıtları" sub={<span className={s.danger}>{count} kayıt silinsin mi? Geri alınamaz.</span>}>
        <span className={s.rowButtons}>
          <Button onClick={removeAll} disabled={busy}>
            Sil
          </Button>
          <Button variant="acik" onClick={() => setConfirming(false)} disabled={busy}>
            Vazgeç
          </Button>
        </span>
      </Row>
    );
  return (
    <Row title="Hasta kayıtları" sub={message ?? `${count} kayıt, yalnızca bu tarayıcıda.`}>
      <span className={s.rowButtons}>
        <button type="button" className={s.linkButton} onClick={onManage}>
          Yönet
        </button>
        <button
          type="button"
          className={s.linkButton}
          onClick={() => {
            setMessage(null);
            setConfirming(true);
          }}
          disabled={count === 0}
        >
          Tümünü sil
        </button>
      </span>
    </Row>
  );
}

function ModelCard({ info }: { info: ModelResponse }) {
  const m = info.metrics.external_test;
  const box = (value: number, label: string) => (
    <div className={s.metricBox}>
      <p className={s.metricValue}>{value.toFixed(3)}</p>
      <p className={s.metricLabel}>{label}</p>
    </div>
  );
  return (
    <section className={s.model} aria-label="Model hakkında">
      <div className={s.modelHead}>
        <div className={s.modelTitleWrap}>
          <span className={s.modelIcon}>
            <Icon name="cpu" size={20} />
          </span>
          <span>
            <p className={s.modelTitle}>Model hakkında</p>
            <p className={s.modelSub}>{info.name} · 2 × ConvNeXt-Tiny</p>
          </span>
        </div>
        <Tag tone="vurgu">{info.version}</Tag>
      </div>
      <p className={s.modelText}>
        {info.description}. Dış test: {m.set}.
      </p>
      <div className={s.metrics}>
        {box(m.macro_f1, 'Dış test macro F1')}
        {box(m.balanced_accuracy, 'Balanced accuracy')}
        {box(m.macro_auc, 'macro AUC')}
        {box(m.mel_recall_screening, 'Melanom recall (tarama)')}
      </div>
      <div className={s.tags}>
        <Tag tone="vurgu">Tarama eşiği {percent(info.thresholds.screening_mel)}</Tag>
        <Tag tone="koyu">Güven eşiği {percent(info.thresholds.confidence)}</Tag>
      </div>
      <p className={s.modelText}>{info.gradcam_note}</p>
      <p className={s.modelText}>
        Sınırlamalar: yalnızca dermoskopi (HAM10000); telefon fotoğrafında ve koyu tende ölçülmedi. Tanı aracı değildir.
      </p>
      <p className={s.link}>{info.huggingface.replace('https://', '')}</p>
    </section>
  );
}

/**
 * Ayarlar (2026-12-03): sol menü kaldırıldı (sağdaki kartları tekrar ediyordu). Üstte tek satır başlık + Sıfırla/Kaydet;
 * altında 2fr / 1fr ızgara, satırlar eşit yükseklikte:
 *   satır 1: Analiz varsayılanları | Model hakkında
 *   satır 2: Profil + Asistan (yan yana) | Gizlilik
 * Kartın satırları kart boyunu eşit paylaşır (flex: 1): altta boşluk kalmaz.
 */
export default function Ayarlar() {
  const navigate = useNavigate();
  const { records } = useRecords();
  const { info, error: infoError } = useModelInfo();
  const [saved, setSaved] = useState<Settings>(loadSettings);
  const [draft, setDraft] = useState<Settings>(saved);

  if (!info) return <ModelWaiting error={infoError} />;

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const save = () => {
    saveSettings(draft);
    setSaved(draft);
  };

  return (
    <AppShell>
      <main className={s.page}>
        <section className={s.head}>
          <div className={s.headTitleRow}>
            <h1 className={s.headTitle}>Ayarlar</h1>
            {dirty ? <Tag tone="uyari">Kaydedilmedi</Tag> : <Tag tone="vurgu">Kayıtlı</Tag>}
            <p className={s.headSub}>Yeni Analiz ekranı bu ayarlarla açılır. Yalnızca bu tarayıcıda saklanır.</p>
          </div>
          <div className={s.headActions}>
            <Button variant="acik" onClick={() => setDraft(DEFAULT_SETTINGS)}>
              Sıfırla
            </Button>
            <Button onClick={save} disabled={!dirty}>
              Kaydet
            </Button>
          </div>
        </section>
        <div className={s.grid}>
          <Panel title="Analiz varsayılanları" className={s.card}>
            <Row title="Varsayılan mod" sub="Tarama modu melanomu daha az kaçırır, daha çok yanlış alarm verir.">
              <Segmented
                label="Varsayılan mod"
                value={draft.default_mode}
                onChange={(v) => set('default_mode', v)}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'tarama', label: 'Tarama' },
                ]}
              />
            </Row>
            <Row title="Grad-CAM açık başlasın" sub="Isı haritası sonuçla birlikte gösterilir.">
              <Switch label="Grad-CAM açık başlasın" checked={draft.gradcam_on_start} onChange={(v) => set('gradcam_on_start', v)} />
            </Row>
            <Row title="Grad-CAM yoğunluğu" sub={`Haritanın görüntü üzerindeki saydamlığı: ${percent(draft.gradcam_opacity)}.`}>
              <Slider label="Grad-CAM yoğunluğu" value={draft.gradcam_opacity} onChange={(v) => set('gradcam_opacity', v)} />
            </Row>
            <Row
              title="“Emin değilim” uyarısı"
              sub={`En yüksek olasılık ${percent(info.thresholds.confidence)}’in altındaysa hekim incelemesi önerilir. Kapatmak yalnızca etiketi gizler; risk kuralı değişmez.`}
            >
              <Switch label="Emin değilim uyarısı" checked={draft.uncertain_warning} onChange={(v) => set('uncertain_warning', v)} />
            </Row>
          </Panel>
          <ModelCard info={info} />
          <div className={s.pair}>
            <Panel title="Profil" className={s.card}>
              <Row title="Ad">
                <span className={s.rowValue}>{DOCTOR.name}</span>
              </Row>
              <Row title="Unvan">
                <span className={s.rowValue}>Dermatoloji (demo)</span>
              </Row>
              <Row title="Hesap" sub="Demo: gerçek hesap ve şifre yok." />
            </Panel>
            <Panel title="Asistan" className={s.card}>
              {/* Otomatik özet ayarı yalnızca burada (2026-12-03'e kadar Analiz varsayılanları'nda da vardı) */}
              <Row title="Otomatik özet" sub="Analizden sonra şablonla kısa özet (LLM yok).">
                <Switch label="Otomatik özet" checked={draft.auto_summary} onChange={(v) => set('auto_summary', v)} />
              </Row>
              <Row title="Dil">
                <span className={s.rowValue}>Türkçe</span>
              </Row>
              <Row
                title="Serbest soru"
                sub={
                  info.assistant?.llm
                    ? `Açık: ${info.assistant.provider}. Görüntü ve hasta adı gönderilmez.`
                    : 'Kapalı: sunucuda LLM anahtarı yok.'
                }
              />
            </Panel>
          </div>
          <Panel title="Gizlilik" className={s.card}>
            <RecordsRow count={records.length} onManage={() => navigate('/kayitlar')} />
            <Row title="Görüntüler" sub="Kaydedilmeden önce EXIF (konum, cihaz) silinir." />
            <Row title="Asistan sohbeti" sub="Saklanmaz: kayda, JSON'a ve PDF'e girmez." />
            <Row title="Gerçek hasta verisi" sub="Demo: gerçek hasta görüntüsü ve adı girmeyin." />
          </Panel>
        </div>
      </main>
    </AppShell>
  );
}
