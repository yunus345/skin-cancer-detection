// Yeni Analiz ekranının parçaları. Hepsi "aptal" bileşen: veriyi props'la alır, kendi başına API çağırmaz.

import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import type { ClassCode, Mode, ModelResponse, PredictResponse, Risk } from '../../api';
import { className, percent, RISK_LABEL, TYPE_LABEL } from '../../api/format';
import { ABCDE_ITEMS, DISCLAIMER, RISK_RULE, screenNote } from '../../api/texts';
import { CHIP_LABEL, type ChipId } from '../../assistant';
import { MAX_QUESTION, type Message } from '../../chat';
import { Icon } from '../../components/Icon';
import { LesionImage } from '../../components/LesionImage';
import { Button, Chip, IconButton, ModelBadge, Panel, RiskDot, Segmented, Tag } from '../../components/ui';
import s from './Analiz.module.css';
import { formatDate, type Abcde, type Status } from './helpers';

const TYPE_RISK: Record<string, Risk> = { iyi: 'dusuk', oncul: 'orta', kotu: 'yuksek' };

/* ---------------- Başlık kartı ---------------- */

export function AnalysisHeader({ status, photoUrl, onOpenFile, onOpenCamera, onNew, save }: {
  status: Status;
  photoUrl: string | null;
  onOpenFile: () => void;
  onOpenCamera: () => void;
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
  const canSave = !!save.name.trim() && !save.saving && !save.savedNo;

  return (
    // Dikey kart (2026-12-03): ızgaranın sol hücresinde (260 px). Üstte küçük resim + başlık + durum etiketi, altında
    // tarih, en altta eylemler (hasta adı + Kaydet + yeni analiz ya da yükle/kamera).
    <section className={s.infoCard}>
      <div className={s.infoTop}>
        <span className={s.infoThumb}>
          {photoUrl ? <img className={s.thumbPhoto} src={photoUrl} alt="" /> : <Icon name="scan" size={24} />}
        </span>
        <div className={s.infoText}>
          <h1 className={s.infoTitle}>{save.savedNo ? `Kayıt ${save.savedNo}` : result ? 'Analiz sonucu' : 'Yeni analiz'}</h1>
          <span>{tag}</span>
        </div>
      </div>
      <div className={s.dateRow}>
        <span className={s.dateIcon}>
          <Icon name="cal" size={16} />
        </span>
        <span>
          <p className={s.smallLabel}>Tarih</p>
          <p className={s.smallValue}>{formatDate(result ? new Date(result.created_at) : new Date(), !!result)}</p>
        </span>
      </div>
      <div className={s.infoActions}>
        {result ? (
          <>
            {/* Kayıt yalnızca bu tarayıcıda (IndexedDB). Demoda gerçek hasta adı girilmemeli. */}
            <input
              className={s.infoName}
              placeholder="Hasta adı soyadı"
              aria-label="Hasta adı soyadı"
              value={save.name}
              maxLength={80}
              disabled={!!save.savedNo}
              onChange={(e) => save.onName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && canSave && save.onSave()}
            />
            <Button className={s.grow} disabled={!canSave} onClick={save.onSave}>
              {save.savedNo ? 'Kaydedildi' : 'Kaydet'}
            </Button>
            <IconButton icon="plus-koyu" label="Yeni analiz" variant="acik" onClick={onNew} />
          </>
        ) : (
          <>
            <IconButton icon="upload" label="Fotoğraf yükle" onClick={onOpenFile} disabled={status.kind === 'yukleniyor'} />
            <IconButton icon="camera" label="Kameradan çek" onClick={onOpenCamera} disabled={status.kind === 'yukleniyor'} />
          </>
        )}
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

function Dropzone({ fileError, onFile, onOpenFile, onOpenCamera }: {
  fileError: string | null;
  onFile: (f: File) => void;
  onOpenFile: () => void;
  onOpenCamera: () => void;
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
    <div className={s.floatCard}>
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
export function ClassCard({ title = 'Olası sınıflar', result, mode, info, showUncertain, gradcamOn, onGradcam }: {
  title?: string;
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
  return (
    <div className={s.floatCard}>
      <div className={s.floatHead}>
        <span>{title}</span>
        {result.uncertain ? showUncertain && <Tag tone="uyari">Emin değil</Tag> : <Tag tone="vurgu">Emin</Tag>}
      </div>
      <div className={s.decision}>
        <p className={s.decisionMain}>Karar: {className(m.decision, info)}</p>
        {screened && (
          <p className={s.decisionSub}>
            Tarama eşiği %{t} aşıldı · en olası sınıf: {className(result.most_likely.code, info).toLocaleLowerCase('tr')}{' '}
            {percent(result.most_likely.probability)}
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
}) {
  const { status, photoUrl, mode, info } = props;
  const result = status.kind === 'sonuc' ? status.result : null;
  // api.md: seçili modun karar sınıfına ait Grad-CAM gösterilir.
  const heatmap = result?.gradcam.find((g) => g.modes.includes(mode));

  let box: ReactNode;
  if (status.kind === 'bos') {
    box = <Dropzone fileError={props.fileError} onFile={props.onFile} onOpenFile={props.onOpenFile} onOpenCamera={props.onOpenCamera} />;
  } else {
    box = (
      <div className={s.photoBox}>
        {photoUrl && (
          <LesionImage src={photoUrl} heatmap={result && props.gradcamOn ? heatmap?.image : null} opacity={props.opacity} dim={status.kind !== 'sonuc'} />
        )}
        {result && props.gradcamOn && heatmap && (
          <span className={s.heatmapLabel}>
            <Tag tone="koyu">Grad-CAM: {className(heatmap.class, info).toLocaleLowerCase('tr')} için</Tag>
          </span>
        )}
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
          <ClassCard result={result} mode={mode} info={info} showUncertain={props.showUncertain} gradcamOn={props.gradcamOn} onGradcam={props.onGradcam} />
        ) : (
          <HowItWorks />
        )}
      </div>
    </section>
  );
}

/* ---------------- Metrik kartları ---------------- */

export function MetricCards({ result, mode, info }: { result: PredictResponse | null; mode: Mode; info: ModelResponse }) {
  const t = info.thresholds.screening_mel;
  const risk = result?.modes[mode].risk;
  const mel = result?.probabilities.mel;
  return (
    <div className={s.metrics}>
      <section className={s.metric}>
        <div className={s.metricHead}>
          Risk seviyesi {result && mode === 'tarama' && <Tag>Tarama modu</Tag>}
        </div>
        <p className={`${s.metricValue} ${risk ? '' : s.empty}`}>{risk ? RISK_LABEL[risk] : '—'}</p>
        <div className={s.spacer} />
        <div className={s.scale} aria-hidden>
          {(['dusuk', 'orta', 'yuksek'] as Risk[]).map((r) => (
            <span key={r} className={risk ? `${s[r]} ${r === risk ? s.on : ''}` : ''} />
          ))}
        </div>
        <p className={s.caption}>
          {result
            ? `Düşük · Orta · Yüksek. ${RISK_RULE}`
            : 'Analizden sonra dolar'}
        </p>
      </section>
      <section className={s.metric}>
        <div className={s.metricHead}>
          Melanom olasılığı{' '}
          {mel !== undefined && (mel >= t ? <Tag tone="uyari">Eşik {percent(t)} aşıldı</Tag> : <Tag>Eşiğin altında</Tag>)}
        </div>
        <p className={`${s.metricValue} ${mel === undefined ? s.empty : ''}`}>{mel === undefined ? '—' : percent(mel)}</p>
        <div className={s.spacer} />
        <div className={s.bar} aria-hidden>
          {mel !== undefined && (
            <>
              <span className={s.barFill} style={{ width: `${mel * 100}%` }} />
              <span className={s.barThreshold} style={{ left: `${t * 100}%` }} />
            </>
          )}
        </div>
        {/* Tarama notu melanom kartında: konusu melanom eşiği (2026-12-03'e kadar risk kartındaydı) */}
        {result && result.modes[mode].decision_reason === 'tarama_esigi_asildi' && (
          <p className={s.screenNote}>{screenNote(info)}</p>
        )}
        <p className={s.caption}>
          {mel === undefined ? 'Analizden sonra dolar' : `Siyah çizgi: tarama eşiği (${percent(t)}) · kalibre edilmiş olasılık`}
        </p>
      </section>
    </div>
  );
}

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

/** Serbest soru kutusu. Verilmezse (ör. Hasta Kayıtları) kutu pasif kalır. */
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

function AskBox({ ask }: { ask?: AskProps }) {
  const [text, setText] = useState('');
  const secondsLeft = useSecondsLeft(ask?.lock);
  if (!ask) {
    return (
      <div className={s.ask} title="Serbest soru yalnızca Yeni Analiz ekranında">
        <span className={s.askPlus}>
          <Icon name="plus" size={16} />
        </span>
        <input disabled placeholder="Serbest soru Yeni Analiz ekranında" aria-label="Soru yazın (bu ekranda kapalı)" />
        <span className={s.askSend}>
          <Icon name="send-pasif" size={17} />
        </span>
      </div>
    );
  }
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

/** Asistanın boş durumunda gösterilen örnekler: yalnızca olasılıklardan cevaplanabilen sorular. */
const EXAMPLE_QUESTIONS = ['Melanom olasılığı neden bu düzeyde?', 'Tarama modunda karar neden değişebilir?', 'En olası iki sınıf arasındaki fark ne?'];

export function AssistantPanel({ messages, chips, hasResult, onChip, ask, subtitle = 'Sonuç yorumlama asistanı' }: {
  subtitle?: string;
  messages: Message[];
  chips: ChipId[];
  hasResult: boolean;
  onChip: (id: ChipId) => void;
  ask?: AskProps;
}) {
  return (
    <Panel className={s.assistant}>
      <div className={s.assistantHead}>
        <span className={s.assistantIcon}>
          <Icon name="spark-beyaz" size={20} />
        </span>
        <span>
          <p className={s.assistantTitle}>Asistan</p>
          <p className={s.assistantSub}>{subtitle}</p>
        </span>
      </div>
      <div className={s.messages} aria-live="polite">
        {messages.length === 0 && !ask?.busy ? (
          // Boş durum: üstte kısa açıklama ve örnek sorular (Yeni Analiz). Örnekler sonuç varken ve kutu açıkken tıklanır.
          <div className={s.emptyChat}>
            <p className={s.emptyChatTitle}>{hasResult ? 'Özet kapalı' : 'Henüz analiz yok'}</p>
            <p className={s.emptyChatText}>
              {hasResult
                ? 'Otomatik özet Ayarlar’da kapalı. Aşağıdaki önerilerden birini seçebilir ya da soru yazabilirsiniz.'
                : 'Fotoğraf analiz edilince modelin sonucunu açıklar ve sonuçla ilgili sorularınızı yanıtlar. Teşhis koymaz.'}
            </p>
            {ask && (
              <>
                <p className={s.examplesTitle}>Örnek sorular</p>
                <ul className={s.examples}>
                  {EXAMPLE_QUESTIONS.map((q) => (
                    <li key={q}>
                      <button type="button" disabled={!ask.enabled || ask.busy} onClick={() => ask.onSend(q)}>
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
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
            {ask?.busy && (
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
      <div className={s.chips}>
        {chips.map((id) => (
          <Chip key={id} onClick={() => onChip(id)}>
            {CHIP_LABEL[id]}
          </Chip>
        ))}
      </div>
      <AskBox ask={ask} />
    </Panel>
  );
}

/* ---------------- Hekim kontrol listesi (ABCDE): hekimin işaretlemesi, skor değil ---------------- */

export function Checklist({ value, onChange }: { value: Abcde; onChange: (v: Abcde) => void }) {
  return (
    <Panel title="Hekim kontrol listesi" className={s.checklist}>
      <div className={s.checkBox}>
        <p className={s.checkTitle}>ABCDE değerlendirmesi</p>
        {ABCDE_ITEMS.map(([key, label]) => (
          <label key={key} className={s.checkItem}>
            <input type="checkbox" checked={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.checked })} />
            <span className={s.checkMark}>{value[key] && <Icon name="check-beyaz" size={12} />}</span>
            <span>{label}</span>
          </label>
        ))}
      </div>
      <p className={s.checkNote}>Modele gönderilmez, skora çevrilmez.</p>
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
