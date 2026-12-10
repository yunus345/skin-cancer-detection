// Yeni Analiz ekranının parçaları. Hepsi "aptal" bileşen: veriyi props'la alır, kendi başına API çağırmaz.

import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import type { ClassCode, Mode, ModelResponse, PredictResponse, Risk } from '../../api';
import { className, percent, RISK_LABEL, TYPE_LABEL } from '../../api/format';
import { ABCDE_ITEMS, DISCLAIMER } from '../../api/texts';
import { CHIP_LABEL, type ChipId } from '../../assistant';
import { MAX_QUESTION, type Message } from '../../chat';
import { Icon } from '../../components/Icon';
import { LesionImage } from '../../components/LesionImage';
import { Button, Chip, IconButton, ModelBadge, Panel, RiskDot, Segmented, Tag } from '../../components/ui';
import { SAMPLE_SOURCE, SAMPLES, sampleUrl, type Sample } from '../../samples';
import s from './Analiz.module.css';
import { formatDate, type Abcde, type Status } from './helpers';

const TYPE_RISK: Record<string, Risk> = { iyi: 'dusuk', oncul: 'orta', kotu: 'yuksek' };

/* ---------------- Hasta kartı (Yeni Analiz ızgarası, sol üst) ---------------- */

/**
 * Kaydetmenin TEK yeri (2026-12-03): hasta adı + tarih + Kaydet. Fotoğraf yükleme/kamera burada yok (ortadaki yükleme
 * alanında); küçük resim yok (fotoğraf hemen yanında). Ad analizden önce de yazılabilir, Kaydet sonuç gelince açılır.
 */
export function PatientCard({ status, onNew, save }: {
  status: Status;
  onNew: () => void;
  save: {
    name: string;
    onName: (v: string) => void;
    onSave: () => void;
    saving: boolean;
    savedNo: string | null; // kaydedildiyse "#0001"
    error: string | null;
  };
}) {
  const result = status.kind === 'sonuc' ? status.result : null;
  const tag = save.savedNo ? (
    <Tag tone="vurgu">Kaydedildi</Tag>
  ) : (
    {
      bos: <Tag>Fotoğraf bekleniyor</Tag>,
      yukleniyor: <Tag>Analiz ediliyor</Tag>,
      sonuc: <Tag tone="uyari">Kaydedilmedi</Tag>,
      hata: <Tag tone="uyari">Analiz yapılamadı</Tag>,
    }[status.kind]
  );
  const canSave = !!result && !!save.name.trim() && !save.saving && !save.savedNo;

  return (
    <section className={s.infoCard}>
      <div className={s.infoTop}>
        <h1 className={s.infoTitle}>Hasta</h1>
        {tag}
      </div>
      {/* Kayıt yalnızca bu tarayıcıda (IndexedDB). Demoda gerçek hasta adı girilmemeli. */}
      <label className={s.field}>
        <span className={s.smallLabel}>Hasta adı soyadı</span>
        <input
          className={s.infoName}
          placeholder="Ad Soyad"
          value={save.name}
          maxLength={80}
          disabled={!!save.savedNo}
          onChange={(e) => save.onName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && canSave && save.onSave()}
        />
      </label>
      <div className={s.facts}>
        <div className={s.dateRow}>
          <span className={s.dateIcon}>
            <Icon name="cal" size={16} />
          </span>
          <span>
            <p className={s.smallLabel}>Tarih</p>
            <p className={s.smallValue}>{formatDate(result ? new Date(result.created_at) : new Date(), !!result)}</p>
          </span>
        </div>
        <div className={s.dateRow}>
          <span className={s.dateIcon}>
            <Icon name="users" size={16} />
          </span>
          <span>
            <p className={s.smallLabel}>Kayıt</p>
            <p className={s.smallValue}>{save.savedNo ?? '—'}</p>
          </span>
        </div>
      </div>
      <div className={s.infoActions}>
        <Button className={s.grow} disabled={!canSave} onClick={save.onSave}>
          {save.savedNo ? 'Kaydedildi' : save.saving ? 'Kaydediliyor…' : 'Kaydet'}
        </Button>
        <IconButton icon="plus-koyu" label="Yeni analiz" variant="acik" onClick={onNew} disabled={status.kind === 'bos'} />
      </div>
      {save.error && (
        <p className={s.saveError} role="alert">
          {save.error}
        </p>
      )}
    </section>
  );
}

/* ---------------- Görüntü alanı ---------------- */

function Dropzone({ fileError, onFile, onOpenFile, onOpenCamera, onSample }: {
  fileError: string | null;
  onFile: (f: File) => void;
  onOpenFile: () => void;
  onOpenCamera: () => void;
  onSample: (s: Sample) => void;
}) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  };
  return (
    <div
      className={`${s.dropzone} ${over ? s.over : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <span className={s.dropIcon}>
        <Icon name="upload-buyuk" size={26} />
      </span>
      <p className={s.dropTitle}>Fotoğrafı buraya sürükleyin</p>
      <p className={s.dropText}>Yalnızca dermoskopi görüntüsü yükleyin. JPG veya PNG, en fazla 10 MB.</p>
      <div className={s.dropButtons}>
        <Button onClick={onOpenFile}>Dosya seç</Button>
        <Button variant="acik" onClick={onOpenCamera}>
          Kameradan çek
        </Button>
      </div>
      {/* Örnekler: elinde dermoskopi görüntüsü olmayan kullanıcı ve sunum için. Etiket sınıfı söylemez ("Örnek 3"):
          gerçek tanı ancak analizden sonra görünür. */}
      <div className={s.samples}>
        <div className={s.sampleThumbs}>
          <span className={s.samplesTitle}>ya da örnekle deneyin</span>
          {SAMPLES.map((x, i) => (
            <button key={x.file} type="button" className={s.sampleThumb} aria-label={`Örnek ${i + 1}`} title={`Örnek ${i + 1}`} onClick={() => onSample(x)}>
              <img src={sampleUrl(x)} alt="" />
            </button>
          ))}
        </div>
        <p className={s.samplesSource}>{SAMPLE_SOURCE}</p>
      </div>
      {fileError && (
        <p className={s.fileError} role="alert">
          {fileError}
        </p>
      )}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    ['Fotoğrafı yükleyin', 'Tek lezyon, net ve ortalanmış'],
    ['Sonucu inceleyin', 'Olasılıklar, risk, Grad-CAM'],
    ['Hasta adıyla kaydedin', 'Hasta Kayıtları’nda arşivlenir'],
  ];
  return (
    <div className={`${s.floatCard} ${s.fillSteps}`}>
      <div className={s.floatHead}>Nasıl çalışır?</div>
      {steps.map(([title, sub], i) => (
        <div key={title} className={`${s.step} ${i === 0 ? s.dark : ''}`}>
          <span className={s.stepNo}>0{i + 1}</span>
          <span className={s.stepText}>
            <span className={s.stepTitle}>{title}</span>
            <span className={s.stepSub}>{sub}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Karar ile en olası sınıf ayrı gösterilir (kullanıcı kararı); karar satırı siyah vurgulanır. */
export function ClassCard({ title = 'Olası sınıflar', result, mode, info, showUncertain, gradcamOn, onGradcam, actions }: {
  title?: string;
  /** Kartın altına ek eylemler (Hasta Kayıtları: PDF rapor). */
  actions?: ReactNode;
  result: PredictResponse;
  mode: Mode;
  info: ModelResponse;
  showUncertain: boolean;
  gradcamOn: boolean;
  onGradcam: (on: boolean) => void;
}) {
  const m = result.modes[mode];
  const screened = m.decision_reason === 'tarama_esigi_asildi';
  const typeOf = (c: ClassCode) => TYPE_LABEL[info.classes.find((x) => x.code === c)!.type];
  const t = Math.round(info.thresholds.screening_mel * 100);
  const falseAlarm = Math.round((1 - info.metrics.external_test.mel_precision_screening) * 100);
  return (
    <div className={`${s.floatCard} ${s.fillSteps}`}>
      <div className={s.floatHead}>
        <span>{title}</span>
        {result.uncertain ? showUncertain && <Tag tone="uyari">Emin değil</Tag> : <Tag tone="vurgu">Emin</Tag>}
      </div>
      <div className={s.decision}>
        <p className={s.decisionMain}>Karar: {className(m.decision, info)}</p>
        {screened && (
          <p className={s.decisionSub}>
            {/* Tarama notu burada (2026-12-03): melanom kartının metni sabit kalsın diye; kısa hâli, uzunu PDF'te.
                En olası sınıf yazılmaz: hemen altındaki listede 01 satırı. */}
            Eşik %{t} aşıldı: inceleme önerilir; bu uyarıların %{falseAlarm}'i yanlış alarm.
          </p>
        )}
      </div>
      {result.top3.map((c, i) => (
        <div key={c.code} className={`${s.step} ${c.code === m.decision ? s.dark : ''}`}>
          <span className={s.stepNo}>0{i + 1}</span>
          <span className={s.stepText}>
            <span className={s.stepTitle}>{className(c.code, info)}</span>
            <span className={s.stepSub}>
              {c.code} · {typeOf(c.code)}
            </span>
          </span>
          <span className={s.stepValue}>{percent(c.probability)}</span>
        </div>
      ))}
      <div className={s.cardButtons}>
        <Button variant={gradcamOn ? 'siyah' : 'acik'} aria-pressed={gradcamOn} onClick={() => onGradcam(true)}>
          Grad-CAM
        </Button>
        <Button variant={gradcamOn ? 'acik' : 'siyah'} aria-pressed={!gradcamOn} onClick={() => onGradcam(false)}>
          Orijinal
        </Button>
      </div>
      {actions}
    </div>
  );
}

export function ImageArea(props: {
  status: Status;
  photoUrl: string | null;
  fileError: string | null;
  mode: Mode;
  onMode: (m: Mode) => void;
  health: boolean | null;
  info: ModelResponse;
  gradcamOn: boolean;
  onGradcam: (on: boolean) => void;
  opacity: number;
  showUncertain: boolean;
  onFile: (f: File) => void;
  onOpenFile: () => void;
  onOpenCamera: () => void;
  onRetry: () => void;
  onSample: (s: Sample) => void;
  /** Analiz edilen görüntü bir örnekse: gerçek tanı satırı ve kaynak notu gösterilir. */
  sample: Sample | null;
}) {
  const { status, photoUrl, mode, info, sample } = props;
  const result = status.kind === 'sonuc' ? status.result : null;
  // api.md: seçili modun karar sınıfına ait Grad-CAM gösterilir.
  const heatmap = result?.gradcam.find((g) => g.modes.includes(mode));

  let box: ReactNode;
  if (status.kind === 'bos') {
    box = (
      <Dropzone fileError={props.fileError} onFile={props.onFile} onOpenFile={props.onOpenFile} onOpenCamera={props.onOpenCamera} onSample={props.onSample} />
    );
  } else {
    box = (
      <div className={s.photoColumn}>
        <div className={s.photoBox}>
          {photoUrl && (
            <LesionImage src={photoUrl} heatmap={result && props.gradcamOn ? heatmap?.image : null} opacity={props.opacity} dim={status.kind !== 'sonuc'} />
          )}
          {result && props.gradcamOn && heatmap && (
            <span className={s.heatmapLabel}>
              <Tag tone="koyu">Grad-CAM: {className(heatmap.class, info).toLocaleLowerCase('tr')} için</Tag>
            </span>
          )}
          {sample && <span className={s.sourceLabel}>{SAMPLE_SOURCE}</span>}
          {status.kind === 'yukleniyor' && (
            <div className={s.statusBox} role="status">
              <p className={s.statusTitle}>Analiz ediliyor…</p>
              <p className={s.statusText}>Model olasılıkları ve Grad-CAM haritası hesaplanıyor.</p>
            </div>
          )}
          {status.kind === 'hata' && (
            <div className={s.statusBox} role="alert">
              <span className={s.statusIcon}>
                <Icon name="scan" size={20} />
              </span>
              <p className={s.statusTitle}>Analiz yapılamadı</p>
              <p className={s.statusText}>{status.message}</p>
              <RetryButton until={status.retryUntil} onRetry={props.onRetry} />
            </div>
          )}
        </div>
        {sample && result && <TruthLine truth={sample.truth} decision={result.modes[mode].decision} info={info} />}
      </div>
    );
  }

  return (
    <section className={s.imageArea}>
      <div className={s.imageTop}>
        <Segmented
          label="Çalışma modu"
          value={mode}
          onChange={props.onMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'tarama', label: 'Tarama' },
          ]}
        />
        <ModelBadge
          ok={props.health}
          text={props.health === false ? 'Model ulaşılamıyor' : result ? `ConvNeXt-T · ${result.model.version}` : 'Model hazır'}
        />
      </div>
      <div className={s.imageRow}>
        {box}
        {result ? (
          <ClassCard
            result={result}
            mode={mode}
            info={info}
            showUncertain={props.showUncertain}
            gradcamOn={props.gradcamOn}
            onGradcam={props.onGradcam}
          />
        ) : (
          <HowItWorks />
        )}
      </div>
    </section>
  );
}

/**
 * Örnek analizde sonucun (fotoğraf + Grad-CAM) altında: HAM10000 etiketi ve seçili modun kararıyla karşılaştırma. Mod
 * değişince karşılaştırma da değişir (ornek-4: Normal'de "farklı", Tarama'da "aynı"). Kayda girmez: kayıt yalnızca modelin
 * sonucunu saklar. Sınıf kartının içine değil fotoğrafın altına: fotoğraf karttan kısa, orada boş yer var; kartta iki satır
 * daha 1440x900'de sayfayı 922 px'e uzatıyordu.
 */
function TruthLine({ truth, decision, info }: { truth: ClassCode; decision: ClassCode; info: ModelResponse }) {
  const same = truth === decision;
  return (
    <div className={s.truth} role="note">
      <p>
        Gerçek tanı (HAM10000 etiketi): <b>{className(truth, info)}</b>
      </p>
      <Tag tone={same ? 'vurgu' : 'uyari'}>{same ? 'Karar aynı' : 'Karar farklı'}</Tag>
    </div>
  );
}

/* ---------------- Metrik kartları ---------------- */

/**
 * Açıklama metinleri SABİT (2026-12-03): analizden önce de görünür, yalnızca sayı "—" ve çubuklar gri. Böylece boş ve
 * sonuç durumunda kartlar aynı boyda; iki kartın metni yakın uzunlukta (aynı satırda eşit yükseklik).
 */
export function MetricCards({ result, mode, info }: { result: PredictResponse | null; mode: Mode; info: ModelResponse }) {
  const t = info.thresholds.screening_mel;
  const risk = result?.modes[mode].risk;
  const mel = result?.probabilities.mel;
  // Eşik yalnızca Tarama modunun kuralı. Normal modda karar melanom değilken "Eşik aşıldı" demek, kararın melanom olduğunu
  // ima ediyordu (yanıltıcı, 2026-12-10): orada bunun yerine diğer modun sonucu söylenir.
  const melTag =
    !result || mel === undefined ? null : mel < t ? (
      <Tag>Eşiğin altında</Tag>
    ) : mode === 'normal' && result.modes.normal.decision !== 'mel' && result.modes.tarama.decision === 'mel' ? (
      <Tag tone="uyari">Tarama modunda karar melanom olur</Tag>
    ) : (
      <Tag tone="uyari">Eşik {percent(t)} aşıldı</Tag>
    );
  return (
    <div className={s.metrics}>
      <section className={s.metric}>
        <div className={s.metricHead}>
          Risk seviyesi {result && mode === 'tarama' && <Tag>Tarama modu</Tag>}
        </div>
        <p className={`${s.metricValue} ${risk ? '' : s.empty}`}>{risk ? RISK_LABEL[risk] : '—'}</p>
        <div className={s.scale} aria-hidden>
          {(['dusuk', 'orta', 'yuksek'] as Risk[]).map((r) => (
            <span key={r} className={risk ? `${s[r]} ${r === risk ? s.on : ''}` : ''} />
          ))}
        </div>
        <p className={s.caption}>{RISK_CAPTION}</p>
      </section>
      <section className={s.metric}>
        <div className={s.metricHead}>
          Melanom olasılığı {melTag}
        </div>
        <p className={`${s.metricValue} ${mel === undefined ? s.empty : ''}`}>{mel === undefined ? '—' : percent(mel)}</p>
        <div className={s.bar} aria-hidden>
          {mel !== undefined && <span className={s.barFill} style={{ width: `${mel * 100}%` }} />}
          <span className={s.barThreshold} style={{ left: `${t * 100}%` }} />
        </div>
        <p className={s.caption}>
          Siyah çizgi: tarama eşiği ({percent(t)}), kalibre edilmiş olasılık. Normal modda karar en yüksek olasılıktır;
          Tarama modunda {percent(t)} ve üstünde melanom kararı verilir.
        </p>
      </section>
    </div>
  );
}

/** Risk kartının sabit açıklaması: RISK_RULE'un kısa hâli (melanom kartıyla yakın uzunlukta; uzunu PDF'te). */
const RISK_CAPTION =
  'Risk modelin kararından türetilir: kötü huylu → Yüksek; öncül ya da emin olunmayan iyi huylu → Orta; emin olunan iyi huylu → Düşük. Model risk skoru üretmez.';

/* ---------------- Sabit uyarı: başlığın altında, her durumda (boş, yükleniyor, sonuç, hata) görünür ---------------- */

export function Disclaimer() {
  return (
    <p className={s.disclaimer} role="note">
      <Icon name="shield" size={14} />
      {DISCLAIMER}
    </p>
  );
}

/* ---------------- Sınıf olasılıkları şeridi (7 sınıfın hepsi, yan yana) ---------------- */

/**
 * Sıra SABİT (info.classes sırası): olasılığa göre sıralasaydık hücreler her analizde yer değiştirir, hekim aynı sınıfı
 * her seferinde yeniden arardı. Modelin kararı (seçili modda) koyu kenarlıkla vurgulanır. Analizden önce "—".
 */
export function ClassStrip({ result, mode, info }: { result: PredictResponse | null; mode: Mode; info: ModelResponse }) {
  const decision = result?.modes[mode].decision;
  return (
    <section className={s.strip} aria-label="Sınıf olasılıkları">
      <div className={s.stripHead}>
        <span className={s.stripTitle}>Sınıf olasılıkları</span>
        <span className={s.stripHint}>7 sınıf · sıra sabit{decision ? ' · koyu kenarlık: modelin kararı' : ''}</span>
      </div>
      <div className={s.stripCells}>
        {info.classes.map((c) => {
          const p = result?.probabilities[c.code];
          return (
            <div key={c.code} className={`${s.stripCell} ${c.code === decision ? s.decided : ''}`} aria-current={c.code === decision || undefined}>
              <p className={s.stripName}>{c.name}</p>
              <div className={s.stripMeta}>
                <span>{c.code}</span>
                <RiskDot risk={TYPE_RISK[c.type]} small />
                <span>{TYPE_LABEL[c.type]}</span>
                <span className={`${s.stripValue} ${p === undefined ? s.empty : ''}`}>{p === undefined ? '—' : percent(p)}</span>
              </div>
              <span className={s.stripBar} aria-hidden>
                {p !== undefined && <span style={{ width: `${p * 100}%` }} />}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------- Asistan: öneri butonları (şablon) + serbest soru (W6, sunucudaki LLM) ---------------- */

export type { Message };

/** Serbest soru kutusu (asistan yalnızca Yeni Analiz'de; Hasta Kayıtları'nda sohbet yok). */
export type AskProps = {
  /** /model assistant.llm ve bir sonuç var: kutu açık. */
  enabled: boolean;
  /** Kutu kapalıyken neden kapalı olduğunu söyleyen yer tutucu. */
  disabledText: string;
  /** Sunucudan gelen gizlilik uyarısı (assistant.notice); kutunun altında. */
  notice: string | null;
  /** Cevap bekleniyor: kutu kilitli, "yazıyor…" balonu. */
  busy: boolean;
  /** 429: since'den until'e (ms) kadar kilitli. Otomatik tekrar YOK; süre dolunca kutu yeniden açılır. */
  lock?: AskLock;
  onSend: (text: string) => void;
};

export type AskLock = { since: number; until: number };

/**
 * Kilidin dolmasına kalan saniye; 0 = kilit yok. Saniyede bir güncellenir.
 * Saat, kilit değişince kilidin konduğu andan (since) başlar: kutu sayfayla birlikte baştan beri açık olduğu için
 * açılıştaki "şimdi"yi kullansaydık süre olduğundan uzun görünürdü (15 s'lik Retry-After "18 saniye" yazıyordu).
 */
function useSecondsLeft(lock?: AskLock): number {
  const [clock, setClock] = useState({ lock, now: lock?.since ?? 0 });
  if (clock.lock !== lock) setClock({ lock, now: lock?.since ?? 0 }); // kilit değişti: saati sıfırla (render'da, React kalıbı)
  useEffect(() => {
    if (!lock) return;
    const t = setInterval(() => setClock((c) => ({ ...c, now: Date.now() })), 1000);
    return () => clearInterval(t);
  }, [lock]);
  const now = clock.lock === lock ? clock.now : (lock?.since ?? 0);
  return lock ? Math.max(0, Math.ceil((lock.until - now) / 1000)) : 0;
}

function AskBox({ ask }: { ask: AskProps }) {
  const [text, setText] = useState('');
  const secondsLeft = useSecondsLeft(ask.lock);
  const open = ask.enabled && !ask.busy && secondsLeft === 0;
  const canSend = open && text.trim().length > 0;
  const placeholder = !ask.enabled
    ? ask.disabledText
    : secondsLeft > 0
      ? `Çok fazla soru: ${secondsLeft} saniye sonra tekrar sorabilirsiniz`
      : ask.busy
        ? 'Cevap bekleniyor…'
        : 'Sonuç hakkında soru yazın…';
  const send = () => {
    if (!canSend) return;
    ask.onSend(text);
    setText('');
  };
  return (
    <>
      <form
        className={s.ask}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <span className={s.askPlus}>
          <Icon name="plus" size={16} />
        </span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!open}
          maxLength={MAX_QUESTION}
          placeholder={placeholder}
          aria-label="Soru yazın"
        />
        <button type="submit" className={canSend ? s.askSendOn : s.askSend} disabled={!canSend} aria-label="Gönder">
          <Icon name={canSend ? 'send' : 'send-pasif'} size={17} />
        </button>
      </form>
      {ask.enabled && ask.notice && <p className={s.askNotice}>{ask.notice}</p>}
    </>
  );
}

/**
 * Serbest soru örneği: yalnızca olasılıklardan cevaplanabilir. Şablon çiplerle AYNI grupta, LLM açıkken ve sonuç varken.
 * Diğer iki eski örnek ("tarama modunda karar…", "en olası iki sınıf…") şablon çiplerle aynı işi yapıyordu: çıkarıldı.
 */
const LLM_QUESTION = 'Melanom olasılığı neden bu düzeyde?';

export function AssistantPanel({ messages, chips, hasResult, onChip, ask }: {
  messages: Message[];
  chips: ChipId[];
  hasResult: boolean;
  onChip: (id: ChipId) => void;
  ask: AskProps;
}) {
  const empty = messages.length === 0 && !ask.busy;
  return (
    <Panel className={s.assistant}>
      <div className={s.assistantHead}>
        <span className={s.assistantIcon}>
          <Icon name="spark-beyaz" size={20} />
        </span>
        <span>
          <p className={s.assistantTitle}>Asistan</p>
          <p className={s.assistantSub}>Sonuç yorumlama asistanı</p>
        </span>
      </div>
      <div className={`${s.messages} ${empty ? s.messagesEmpty : ''}`} aria-live="polite">
        {empty ? (
          // Boş durum: mesaj alanının ortasında (boşluk bilinçli görünsün). Öneriler aşağıda, soru kutusunun üstünde.
          <div className={s.emptyChat}>
            <p className={s.emptyChatTitle}>{hasResult ? 'Özet kapalı' : 'Henüz analiz yok'}</p>
            <p className={s.emptyChatText}>
              {hasResult
                ? 'Otomatik özet Ayarlar’da kapalı. Aşağıdaki önerilerden birini seçin ya da soru yazın.'
                : 'Fotoğraf analiz edilince modelin sonucunu açıklar ve sorularınızı yanıtlar. Teşhis koymaz.'}
            </p>
          </div>
        ) : (
          <>
            {messages.map((m, i) =>
              m.role === 'bot' ? (
                <div key={i} className={s.msgBot}>
                  <span className={s.msgBotIcon}>
                    <Icon name="spark-kucuk-beyaz" size={13} />
                  </span>
                  <div className={s.bubbleWrap}>
                    <p className={m.kind === 'hata' ? `${s.bubble} ${s.bubbleError}` : s.bubble}>{m.text}</p>
                    {m.fallback && <p className={s.bubbleNote}>Otomatik cevap kontrolden geçmedi; yerine sonuç özeti gösterildi.</p>}
                  </div>
                </div>
              ) : (
                <p key={i} className={s.msgUser}>
                  {m.text}
                </p>
              ),
            )}
            {ask.busy && (
              <div className={s.msgBot}>
                <span className={s.msgBotIcon}>
                  <Icon name="spark-kucuk-beyaz" size={13} />
                </span>
                <p className={`${s.bubble} ${s.bubbleTyping}`}>Yazıyor…</p>
              </div>
            )}
          </>
        )}
      </div>
      {/* Tek öneri grubu (2026-12-03): şablon çipler + (LLM açıksa) bir serbest soru örneği, soru kutusunun hemen üstünde */}
      <div className={s.chips}>
        {chips.map((id) => (
          <Chip key={id} onClick={() => onChip(id)}>
            {CHIP_LABEL[id]}
          </Chip>
        ))}
        {ask.enabled && (
          <Chip disabled={ask.busy} onClick={() => ask.onSend(LLM_QUESTION)}>
            {LLM_QUESTION}
          </Chip>
        )}
      </div>
      <AskBox ask={ask} />
    </Panel>
  );
}

/* ---------------- Hekim kontrol listesi (ABCDE): hekimin işaretlemesi, skor değil ---------------- */

/** readOnly: Hasta Kayıtları'nda kayıttaki değerler, değiştirilemez (onChange verilmez). */
export function Checklist({ value, onChange }: { value: Abcde; onChange?: (v: Abcde) => void }) {
  const readOnly = !onChange;
  return (
    <Panel title="Hekim kontrol listesi" className={s.checklist}>
      <div className={s.checkBox}>
        {ABCDE_ITEMS.map(([key, label]) => (
          <label key={key} className={`${s.checkItem} ${readOnly ? s.readOnly : ''}`}>
            <input type="checkbox" checked={value[key]} disabled={readOnly} onChange={(e) => onChange?.({ ...value, [key]: e.target.checked })} />
            <span className={s.checkMark}>{value[key] && <Icon name="check-beyaz" size={12} />}</span>
            <span>{label}</span>
          </label>
        ))}
      </div>
      <p className={s.checkNote}>{readOnly ? 'ABCDE · kayıttaki işaretleme, salt okunur.' : 'ABCDE · modele gönderilmez, skora çevrilmez.'}</p>
    </Panel>
  );
}

/** "Tekrar dene": 429'dan sonra Retry-After dolana kadar kilitli ve geri sayar; süre bitince yine elle basılır. */
function RetryButton({ until, onRetry }: { until?: number; onRetry: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  const left = until ? Math.ceil((until - now) / 1000) : 0;
  return (
    <Button onClick={onRetry} disabled={left > 0}>
      {left > 0 ? `Tekrar dene (${left} sn)` : 'Tekrar dene'}
    </Button>
  );
}
