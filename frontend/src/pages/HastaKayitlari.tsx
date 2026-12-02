// Hasta Kayıtları (Figma 17:723). Kayıtlar yalnızca bu tarayıcıda (IndexedDB); sunucuya hiçbir şey gitmez.
// Kayıt kaydedildiği modla açılır; /predict cevabı iki modu da içerdiği için diğer mod da gösterilebilir.

import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { type Mode, type ModelResponse, type Risk } from '../api';
import { className, percent, RISK_LABEL } from '../api/format';
import { chipAnswer, CHIP_LABEL, CHIPS_RESULT, reportMessage, type ChipId } from '../assistant';
import { AppShell } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { LesionImage } from '../components/LesionImage';
import { Button, IconButton, ListRow, ModelWaiting, Panel, RiskDot, Segmented, Tag } from '../components/ui';
import { useModelInfo } from '../api/useModelInfo';
import { updateRecord, type Abcde, type RecordEntry } from '../records/db';
import { groupPatients, initials, type Patient } from '../records/patients';
import { exportRecords, importFile } from '../records/transfer';
import { recordNo, useBlobUrl, useRecords } from '../records/useRecords';
import { useReport } from '../report/generate';
import { useSettings } from '../settings';
import a from './analiz/Analiz.module.css';
import { formatDate } from './analiz/helpers';
import { AssistantPanel, Checklist, ClassCard, MetricCards, type Message } from './analiz/parts';
import s from './kayitlar/Kayitlar.module.css';

type RiskFilter = 'tumu' | Risk;
const FILTERS: { value: RiskFilter; label: string }[] = [
  { value: 'tumu', label: 'Tümü' },
  { value: 'yuksek', label: 'Yüksek risk' },
  { value: 'orta', label: 'Orta' },
  { value: 'dusuk', label: 'Düşük' },
];
const shortDay = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const shortTime = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

function PatientRow({ patient, current, onClick }: { patient: Patient; current: boolean; onClick: () => void }) {
  const thumb = useBlobUrl(patient.latest.thumbnail);
  return (
    <ListRow
      title={patient.name}
      subtitle={`${patient.records.length} kayıt · ${shortDay(patient.latest.created_at)}`}
      risk={patient.latest.risk}
      thumb={thumb}
      current={current}
      onClick={onClick}
    />
  );
}

/** Dışa/içe aktarma: kayıtları başka bir bilgisayara taşımanın tek yolu. */
function DataPanel({ count }: { count: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [anonymize, setAnonymize] = useState(false);

  const doExport = async () => {
    setBusy(true);
    try {
      const n = await exportRecords({ anonymize });
      setMessage({
        text: anonymize
          ? `${n} kayıt isimsiz dışa aktarıldı (ad yerine kayıt numarası). Dosya görüntüleri içerir; güvenli saklayın.`
          : `${n} kayıt dışa aktarıldı. Dosya hasta adları ve görüntüler içerir; güvenli saklayın.`,
      });
    } catch {
      setMessage({ text: 'Dışa aktarma yapılamadı.', error: true });
    } finally {
      setBusy(false);
    }
  };
  const doImport = async (file: File) => {
    setBusy(true);
    try {
      const r = await importFile(file);
      setMessage({ text: `${r.added} kayıt eklendi, ${r.skipped} kayıt zaten vardı (atlandı)${r.invalid ? `, ${r.invalid} kayıt bozuk olduğu için alınmadı` : ''}.` });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'İçe aktarma yapılamadı.', error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Bu tarayıcıdaki kayıtlar" subtitle={`${count} kayıt`}>
      <p className={s.dataNote}>Kayıtlar yalnızca bu tarayıcıda saklanır. Başka bir bilgisayara taşımak için dışa aktarıp orada içe aktarın.</p>
      <label className={s.anonymize}>
        <input type="checkbox" checked={anonymize} onChange={(e) => setAnonymize(e.target.checked)} />
        İsimleri çıkar (ad yerine kayıt numarası)
      </label>
      <div className={s.dataButtons}>
        <Button variant="acik" onClick={doExport} disabled={busy || count === 0}>
          Dışa aktar
        </Button>
        <Button variant="acik" onClick={() => inputRef.current?.click()} disabled={busy}>
          İçe aktar
        </Button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) doImport(f);
        }}
      />
      {message && (
        <p className={`${s.dataMessage} ${message.error ? s.error : ''}`} role="status">
          {message.text}
        </p>
      )}
    </Panel>
  );
}

/** Seçili kaydın sütun içerikleri (hook: üç parça döndürür). Kayıt değişince mod, Grad-CAM ve sohbet sıfırlanır (key ile). */
function useRecordView({ patient, record, info, onSelect }: {
  patient: Patient;
  record: RecordEntry;
  info: ModelResponse;
  onSelect: (id: string) => void;
}) {
  const settings = useSettings();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(record.mode);
  const [gradcamOn, setGradcamOn] = useState(settings.gradcam_on_start);
  const [chat, setChat] = useState<Message[]>([]);
  const [abcde, setAbcde] = useState<Abcde>(record.abcde ?? { a: false, b: false, c: false, d: false, e: false });
  const imageUrl = useBlobUrl(record.image);
  const { result } = record;
  const heatmap = result.gradcam.find((g) => g.modes.includes(mode));

  // Aynı günde birden çok kayıt varsa tarih seçicide saat de yazılır.
  const dates = patient.records.slice(0, 6).map((r) => {
    const sameDay = patient.records.filter((x) => shortDay(x.created_at) === shortDay(r.created_at)).length > 1;
    return { value: r.id, label: sameDay ? `${shortDay(r.created_at)} ${shortTime(r.created_at)}` : shortDay(r.created_at) };
  });
  const modeLabel = (m: Mode) => `${m === 'normal' ? 'Normal' : 'Tarama'}${m === record.mode ? ' · kayıtlı' : ''}`;
  const messages: Message[] = settings.auto_summary ? [{ role: 'bot', text: `Kayıt ${recordNo(record.number)}: ${result.modes[mode].summary}` }, ...chat] : chat;
  // PDF her zaman kaydın KAYDEDİLDİĞİ modla üretilir (ekranda diğer mod açık olsa bile); diğer mod raporda tek satır.
  const report = useReport();
  const [anonPdf, setAnonPdf] = useState(false);
  const makePdf = () => report.make({ ...record, abcde }, info, { anonymize: anonPdf, opacity: settings.gradcam_opacity });
  const onChip = async (id: ChipId) => {
    setChat((c) => [...c, { role: 'user', text: CHIP_LABEL[id] }]);
    const text = id === 'rapor' ? reportMessage(await makePdf(), anonPdf) : chipAnswer(id, info, result);
    setChat((c) => [...c, { role: 'bot', text }]);
  };
  const changeAbcde = (v: Abcde) => {
    setAbcde(v);
    updateRecord(record.id, { abcde: v });
  };

  return {
    left: <Checklist value={abcde} onChange={changeAbcde} />,
    middle: (
      <>
        <section className={a.header}>
          <span className={s.initials}>{initials(patient.name)}</span>
          <div className={a.headerText}>
            <div className={a.headerTitleRow}>
              <h1 className={a.headerTitle}>{patient.name}</h1>
              <Tag tone="vurgu">{patient.records.length} kayıt</Tag>
            </div>
            <div className={s.facts}>
              <div className={a.dateRow}>
                <span className={a.dateIcon}>
                  <Icon name="cal" size={16} />
                </span>
                <span>
                  <p className={a.smallLabel}>Son analiz</p>
                  <p className={a.smallValue}>{formatDate(new Date(patient.latest.created_at))}</p>
                </span>
              </div>
              <div className={a.dateRow}>
                <span className={a.dateIcon}>
                  <Icon name="scan" size={16} />
                </span>
                <span>
                  <p className={a.smallLabel}>Son sonuç</p>
                  <p className={a.smallValue}>
                    {className(patient.latest.decision, info)} · {RISK_LABEL[patient.latest.risk]}
                  </p>
                </span>
              </div>
            </div>
          </div>
          <div className={a.headerActions}>
            <label className={s.anonymize} title="PDF'te hasta adı yerine kayıt numarası yazar">
              <input type="checkbox" checked={anonPdf} onChange={(e) => setAnonPdf(e.target.checked)} />
              İsimsiz
            </label>
            <Button variant="acik" onClick={makePdf} disabled={report.busy}>
              {report.busy ? 'Hazırlanıyor…' : 'PDF rapor'}
            </Button>
            <IconButton icon="plus-beyaz" label="Yeni analiz" onClick={() => navigate('/analiz')} />
          </div>
        </section>
        {report.error && (
          <p className={s.dataMessage + ' ' + s.error} role="alert">
            {report.error}
          </p>
        )}

        <section className={a.imageArea}>
          <div className={a.imageTop}>
            <Segmented label="Kayıt tarihi" value={record.id} onChange={onSelect} options={dates} />
            <Segmented
              label="Gösterilen mod"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'normal', label: modeLabel('normal') },
                { value: 'tarama', label: modeLabel('tarama') },
              ]}
            />
          </div>
          <div className={`${a.imageRow} ${a.result}`}>
            <div className={a.photoBox}>
              {imageUrl && <LesionImage src={imageUrl} heatmap={gradcamOn ? heatmap?.image : null} opacity={settings.gradcam_opacity} alt={`Kayıt ${recordNo(record.number)} fotoğrafı`} />}
              {gradcamOn && heatmap && (
                <span className={a.heatmapLabel}>
                  <Tag tone="koyu">Grad-CAM: {className(heatmap.class, info).toLocaleLowerCase('tr')} için</Tag>
                </span>
              )}
            </div>
            <ClassCard
              title={`Kayıt ${recordNo(record.number)} · ${formatDate(new Date(record.created_at), true)}`}
              result={result}
              mode={mode}
              info={info}
              showUncertain={settings.uncertain_warning}
              gradcamOn={gradcamOn}
              onGradcam={setGradcamOn}
            />
          </div>
        </section>
        <MetricCards result={result} mode={mode} info={info} />
      </>
    ),
    right: (
      <>
        <AssistantPanel subtitle="Seçili kayıt hakkında" messages={messages} chips={CHIPS_RESULT} hasResult onChip={onChip} />
        <Panel title="Kayıt geçmişi" action={<span className={a.tableHint}>{patient.records.length} kayıt</span>}>
          <table className={a.table}>
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Sonuç</th>
                <th>Risk</th>
                <th>Mod</th>
              </tr>
            </thead>
            <tbody>
              {patient.records.map((r) => {
                const d = r.result.modes[r.mode];
                return (
                  <tr key={r.id} className={s.historyRow} aria-current={r.id === record.id} onClick={() => onSelect(r.id)}>
                    <td>{formatDate(new Date(r.created_at))}</td>
                    <td>
                      {className(d.decision, info)} {percent(r.result.probabilities[d.decision])}
                    </td>
                    <td>
                      <span className={a.typeCell}>
                        <RiskDot risk={r.risk} small />
                        {RISK_LABEL[r.risk]}
                      </span>
                    </td>
                    <td>{r.mode === 'normal' ? 'Normal' : 'Tarama'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={s.historyNote}>Kayıtlar yalnızca bu tarayıcıda saklanır.</p>
        </Panel>
      </>
    ),
  };
}

function RecordColumns(props: Parameters<typeof useRecordView>[0] & { left: React.ReactNode }) {
  const cols = useRecordView(props);
  return <AppShell left={<>{props.left}{cols.left}</>} middle={cols.middle} right={cols.right} />;
}

export default function HastaKayitlari() {
  const { info, error: infoError } = useModelInfo();
  const { records, error } = useRecords();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<RiskFilter>('tumu');
  const query = (params.get('ara') ?? '').trim().toLocaleLowerCase('tr');
  const selectedId = params.get('kayit');


  const patients = useMemo(() => groupPatients(records), [records]);
  const visible = patients.filter(
    (p) => (filter === 'tumu' || p.latest.risk === filter) && (!query || p.key.includes(query)),
  );
  // Seçim: adresteki ?kayit=, yoksa görünen ilk hastanın en yeni kaydı.
  const selectedRecord = records.find((r) => r.id === selectedId) ?? visible[0]?.latest ?? null;
  const selectedPatient = selectedRecord ? patients.find((p) => p.key === selectedRecord.patient_key)! : null;

  const select = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('kayit', id);
    setParams(next, { replace: true });
  };

  if (!info) return <ModelWaiting error={infoError} />;

  const left = (
    <>
      <Panel
        title="Tüm hastalar"
        subtitle={query ? `"${params.get('ara')}" için ${visible.length} hasta` : `${patients.length} hasta`}
        className={s.patients}
      >
        {error && <p className={a.emptyList}>Kayıtlar okunamadı: {error}</p>}
        {!error && visible.length === 0 && <p className={a.emptyList}>{patients.length ? 'Bu filtreye uyan hasta yok.' : 'Henüz kayıt yok.'}</p>}
        {visible.map((p) => (
          <PatientRow key={p.key} patient={p} current={p.key === selectedPatient?.key} onClick={() => select(p.latest.id)} />
        ))}
      </Panel>
      <Panel title="Filtre">
        <div className={s.filters} role="group" aria-label="Risk filtresi">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" className={s.filter} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
      </Panel>
      <DataPanel count={records.length} />
    </>
  );

  if (!selectedRecord || !selectedPatient) {
    return (
      <AppShell
        left={left}
        middle={
          <Panel className={s.empty}>
            <p className={s.emptyTitle}>{patients.length ? 'Hasta seçin' : 'Henüz kayıt yok'}</p>
            <p className={s.emptyText}>
              {patients.length
                ? 'Soldaki listeden bir hasta seçin.'
                : 'Bir analizi hasta adıyla kaydedince burada görünür. Başka bir bilgisayardan dışa aktarılmış kayıtlarınız varsa soldan içe aktarabilirsiniz.'}
            </p>
            <Button onClick={() => navigate('/analiz')}>Yeni analiz</Button>
          </Panel>
        }
        right={<Panel title="Kayıt geçmişi" subtitle="Kayıtlar yalnızca bu tarayıcıda saklanır." />}
      />
    );
  }

  return <RecordColumns key={selectedRecord.id} left={left} patient={selectedPatient} record={selectedRecord} info={info} onSelect={select} />;
}
