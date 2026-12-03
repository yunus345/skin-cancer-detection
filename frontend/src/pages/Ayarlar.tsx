// Ayarlar (Figma 17:1045). Ayarlar yalnızca bu tarayıcıda (localStorage). Kullanıcı kararı: "Oturum zaman aşımı" yok.
// Değişiklikler önce taslakta tutulur; "Kaydet"e basılınca yazılır. Yeni Analiz ekranı açılırken ayarları okur.

import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { type ModelResponse } from '../api';
import { percent } from '../api/format';
import { AppShell } from '../components/AppShell';
import { Icon, type IconName } from '../components/Icon';
import { Button, ModelWaiting, Panel, Segmented, Slider, Switch, Tag } from '../components/ui';
import { useModelInfo } from '../api/useModelInfo';
import { DOCTOR } from '../demo';
import { useRecords } from '../records/useRecords';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../settings';
import s from './ayarlar/Ayarlar.module.css';

type Section = 'profil' | 'analiz' | 'asistan' | 'gizlilik' | 'model';
const SECTIONS: { id: Section; icon: IconName; title: string; sub: string }[] = [
  { id: 'profil', icon: 'user', title: 'Profil', sub: 'Ad, unvan' },
  { id: 'analiz', icon: 'scan', title: 'Analiz varsayılanları', sub: 'Mod, Grad-CAM, uyarılar' },
  { id: 'asistan', icon: 'spark', title: 'Asistan', sub: 'Otomatik özet, dil' },
  { id: 'gizlilik', icon: 'shield', title: 'Gizlilik ve veri', sub: 'Tarayıcıdaki arşiv' },
  { id: 'model', icon: 'cpu', title: 'Model hakkında', sub: 'Sürüm ve başarı' },
];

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
      <p className={s.link}>{info.huggingface.replace('https://', '')}</p>
    </section>
  );
}

function PrivacyCard() {
  const items = [
    'Kayıtlar yalnızca bu tarayıcıda saklanır',
    'Kayıtlar yalnızca “Kaydet” ile arşive girer',
    'Görüntüler kaydedilmeden önce EXIF’ten arındırılır',
    'Araştırma amaçlı prototip; tanı aracı değildir',
  ];
  return (
    <Panel title="Gizlilik" className={s.privacy}>
      {items.map((t) => (
        <p key={t} className={s.check}>
          <span className={s.checkIcon}>
            <Icon name="check" size={13} />
          </span>
          {t}
        </p>
      ))}
    </Panel>
  );
}

export default function Ayarlar() {
  const navigate = useNavigate();
  const { records } = useRecords();
  const { info, error: infoError } = useModelInfo();
  const [section, setSection] = useState<Section>('analiz');
  const [saved, setSaved] = useState<Settings>(loadSettings);
  const [draft, setDraft] = useState<Settings>(saved);

  if (!info) return <ModelWaiting error={infoError} />;

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const save = () => {
    saveSettings(draft);
    setSaved(draft);
  };
  const current = SECTIONS.find((x) => x.id === section)!;
  const editable = section === 'analiz' || section === 'asistan';

  const header = (
    <section className={s.head}>
      <span className={s.headIcon}>
        <Icon name={current.icon} size={24} />
      </span>
      <div className={s.headText}>
        <div className={s.headTitleRow}>
          <h1 className={s.headTitle}>{current.title}</h1>
          {editable && (dirty ? <Tag tone="uyari">Kaydedilmedi</Tag> : <Tag tone="vurgu">Kayıtlı</Tag>)}
        </div>
        <p className={s.headSub}>
          {editable ? 'Yeni Analiz ekranı bu ayarlarla açılır. Ayarlar yalnızca bu tarayıcıda saklanır.' : current.sub}
        </p>
      </div>
      {editable && (
        <div className={s.headActions}>
          <Button variant="acik" onClick={() => setDraft(DEFAULT_SETTINGS)}>
            Sıfırla
          </Button>
          <Button onClick={save} disabled={!dirty}>
            Kaydet
          </Button>
        </div>
      )}
    </section>
  );

  const content: Record<Section, ReactNode> = {
    profil: (
      <>
        <Row title="Ad" sub="Üst menüde, kayıtlarda ve PDF raporda görünür.">
          <span className={s.rowValue}>{DOCTOR.name}</span>
        </Row>
        <Row title="Unvan">
          <span className={s.rowValue}>Dermatoloji (demo)</span>
        </Row>
        <Row title="Hesap" sub="Bu bir demo: gerçek hesap ve şifre yok, giriş doğrulanmaz." />
      </>
    ),
    analiz: (
      <>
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
        <Row title="Asistan otomatik özet" sub="Analizden sonra şablonla kısa bir özet yazılır.">
          <Switch label="Asistan otomatik özet" checked={draft.auto_summary} onChange={(v) => set('auto_summary', v)} />
        </Row>
      </>
    ),
    asistan: (
      <>
        <Row title="Otomatik özet" sub="Analizden sonra şablonla kısa bir özet yazılır (LLM yok; sayılar doğrudan modelden).">
          <Switch label="Otomatik özet" checked={draft.auto_summary} onChange={(v) => set('auto_summary', v)} />
        </Row>
        <Row title="Dil">
          <span className={s.rowValue}>Türkçe</span>
        </Row>
        <Row
          title="Serbest soru"
          sub={
            info.assistant?.llm
              ? `Açık: ${info.assistant.provider} (${info.assistant.model}). Soru ve sayısal sonuç gönderilir; görüntü ve hasta adı gönderilmez. Cevaptaki sayılar ve hükümler sunucuda kontrol edilir.`
              : 'Kapalı: sunucuda LLM anahtarı yok. Öneri çipleri sabit cevap verir.'
          }
        />
      </>
    ),
    gizlilik: (
      <>
        <Row title="Hasta kayıtları" sub={`${records.length} kayıt. Yalnızca bu tarayıcıda (IndexedDB); sunucuya gönderilmez. Taşımak için Hasta Kayıtları'ndan dışa aktarın (isimsiz seçeneği var).`}>
          <Button variant="acik" onClick={() => navigate('/kayitlar')}>
            Kayıtları yönet
          </Button>
        </Row>
        <Row title="Görüntüler" sub="Kaydedilmeden önce küçültülür ve yeniden kodlanır: EXIF (konum, cihaz, tarih) silinir." />
        <Row title="Ayarlar" sub="Bu tarayıcıda (localStorage) saklanır." />
        <Row title="Asistan sohbeti" sub="Saklanmaz: yalnızca sayfa açıkken bellekte durur, yeni analizde ve sayfa değişiminde silinir. Kayda, JSON dışa aktarmaya ve PDF'e girmez." />
        <Row title="Gerçek hasta verisi" sub="Demo: gerçek hasta görüntüsü ve adı girmeyin." />
      </>
    ),
    model: (
      <>
        <Row title="Model" sub={info.description}>
          <span className={s.rowValue}>{info.name} · {info.version}</span>
        </Row>
        <Row title="Tarama eşiği" sub="Tarama modunda melanom olasılığı bu değeri geçerse karar melanomdur.">
          <span className={s.rowValue}>{percent(info.thresholds.screening_mel)}</span>
        </Row>
        <Row title="Güven eşiği" sub="En yüksek olasılık bunun altındaysa “emin değil” uyarısı çıkar.">
          <span className={s.rowValue}>{percent(info.thresholds.confidence)}</span>
        </Row>
        <Row title="Grad-CAM" sub={info.gradcam_note} />
        <Row
          title="Sınırlamalar"
          sub="HAM10000 dermoskopi görüntüleriyle eğitildi. Klinik (telefon) fotoğraflarında ve eğitim verisinde az bulunan gruplarda (ör. koyu ten tipleri) başarısı ölçülmedi. Tanı aracı değildir."
        />
      </>
    ),
  };

  return (
    <AppShell
      left={
        <Panel title="Ayarlar" subtitle="Hesap ve uygulama" className={s.menu}>
          {SECTIONS.map((x) => (
            <button key={x.id} type="button" className={s.menuItem} aria-current={x.id === section} onClick={() => setSection(x.id)}>
              <span className={s.menuIcon}>
                <Icon name={x.icon} size={18} />
              </span>
              <span className={s.menuText}>
                <span className={s.menuTitle}>{x.title}</span>
                <span className={s.menuSub}>{x.sub}</span>
              </span>
              <Icon name="chev" size={16} />
            </button>
          ))}
        </Panel>
      }
      middle={
        <>
          {header}
          <div className={s.list}>{content[section]}</div>
        </>
      }
      right={
        <>
          <ModelCard info={info} />
          <PrivacyCard />
        </>
      }
    />
  );
}
