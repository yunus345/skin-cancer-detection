// Hasta Kayıtları (Figma 17:723). Kayıtlar yalnızca bu tarayıcıda (IndexedDB); sunucuya hiçbir şey gitmez.
// Kayıt kaydedildiği modla açılır; /predict cevabı iki modu da içerdiği için diğer mod da gösterilebilir.

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { type Mode, type ModelResponse, type Risk } from '../api';
import { className, percent, RISK_LABEL } from '../api/format';
import { AppShell } from '../components/AppShell';
import { LesionImage } from '../components/LesionImage';
import { Button, ListRow, ModelWaiting, Panel, RiskDot, Segmented, Tag } from '../components/ui';
import { useModelInfo } from '../api/useModelInfo';
import { deleteRecord, type Abcde, type RecordEntry } from '../records/db';
import { groupPatients, selectionAfterDelete, type Patient } from '../records/patients';
import { exportRecords, importFile } from '../records/transfer';
import { recordNo, useBlobUrl, useRecords } from '../records/useRecords';
import { useReport } from '../report/generate';
import { useSettings } from '../settings';
import a from './analiz/Analiz.module.css';
import { formatDate } from './analiz/helpers';
import { Checklist, ClassCard, ClassStrip, MetricCards } from './analiz/parts';
import s from './kayitlar/Kayitlar.module.css';

type RiskFilter = 'tumu' | Risk;
const FILTERS: { value: RiskFilter; label: string }[] = [
  { value: 'tumu', label: 'Tümü' },
  { value: 'yuksek', label: 'Yüksek risk' },
  { value: 'orta', label: 'Orta' },
  { value: 'dusuk', label: 'Düşük' },
];
const shortDay = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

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
    // Küçük kart, sol sütunun en altında. Not kısaltıldı: ayrıntı Ayarlar > Gizlilik'te.
    <Panel className={s.dataCard}>
      <p className={s.dataNote}>
        <b>{count} kayıt</b> yalnızca bu tarayıcıda. Taşımak için dışa aktarın.
      </p>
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

/**
 * Izgara (2026-12-03, Yeni Analiz ile aynı: 260 / esnek / 380). Sol sütun (filtre + hasta listesi + dışa/içe aktarma)
 * satır 1-2'yi kaplar, liste kendi içinde kayar. Orta: Yeni Analiz'in sonuç düzeni. Sağ: kayıt geçmişi | kontrol listesi.
 * Asistan bu ekranda yok: sohbet kaydedilmiyor, burada soru da sorulamıyordu (panel boş duruyordu).
 */
function KayitGrid(p: { list: ReactNode; image: ReactNode; history: ReactNode; metrics: ReactNode; check: ReactNode; strip: ReactNode }) {
  return (
    <AppShell>
      <main className={`${a.grid} ${a.gridKayit}`}>
        <div className={a.cellList}>{p.list}</div>
        <div className={a.cellImage}>{p.image}</div>
        <div className={a.cellHistory}>{p.history}</div>
        <div className={a.cellMetrics}>{p.metrics}</div>
        <div className={a.cellCheck}>{p.check}</div>
        <div className={a.cellStrip}>{p.strip}</div>
      </main>
    </AppShell>
  );
}

/** Seçili kayıt. Kayıt değişince mod ve Grad-CAM sıfırlanır (key ile). */
function RecordView({ list, patient, record, info, onSelect }: {
  list: ReactNode;
  patient: Patient;
  record: RecordEntry;
  info: ModelResponse;
  onSelect: (id: string | null) => void;
}) {
  const settings = useSettings();
  const [mode, setMode] = useState<Mode>(record.mode);
  const [gradcamOn, setGradcamOn] = useState(settings.gradcam_on_start);
  const imageUrl = useBlobUrl(record.image);
  const { result } = record;
  const heatmap = result.gradcam.find((g) => g.modes.includes(mode));
  const modeLabel = (m: Mode) => `${m === 'normal' ? 'Normal' : 'Tarama'}${m === record.mode ? ' · kayıtlı' : ''}`;
  // PDF her zaman kaydın KAYDEDİLDİĞİ modla üretilir (ekranda diğer mod açık olsa bile); diğer mod raporda tek satır.
  // Eski "Rapor taslağı" çipi ile "PDF rapor" butonu aynı işi yapıyordu: tek buton, sonuç kartında.
  const report = useReport();
  const [anonPdf, setAnonPdf] = useState(false);
  const makePdf = () => report.make(record, info, { anonymize: anonPdf, opacity: settings.gradcam_opacity });

  // Silme iki adımlı: satırdaki "Sil" soruyu açar, ikinci "Sil" kalıcı olarak siler (geri alma yok). window.confirm yerine
  // satır içinde: tasarımla uyumlu, hangi kaydın silineceği aynı satırda yazar.
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const remove = async (r: RecordEntry) => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const next = selectionAfterDelete(patient.records, r, record.id); // önce hesapla: silince liste değişecek
      await deleteRecord(r.id);
      setConfirmId(null);
      if (next !== record.id) onSelect(next);
    } catch {
      setDeleteError('Kayıt silinemedi. Tarayıcı depolaması kapalı olabilir.');
    } finally {
      setDeleting(false);
    }
  };

  const image = (
    <section className={a.imageArea}>
      <div className={a.imageTop}>
        <Segmented
          label="Gösterilen mod"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'normal', label: modeLabel('normal') },
            { value: 'tarama', label: modeLabel('tarama') },
          ]}
        />
        <Tag>ConvNeXt-T · {result.model.version}</Tag>
      </div>
      <div className={a.imageRow}>
        <div className={a.photoBox}>
          {imageUrl && <LesionImage src={imageUrl} heatmap={gradcamOn ? heatmap?.image : null} opacity={settings.gradcam_opacity} alt={`Kayıt ${recordNo(record.number)} fotoğrafı`} />}
          {gradcamOn && heatmap && (
            <span className={a.heatmapLabel}>
              <Tag tone="koyu">Grad-CAM: {className(heatmap.class, info).toLocaleLowerCase('tr')} için</Tag>
            </span>
          )}
        </div>
        <ClassCard
          title={`Kayıt ${recordNo(record.number)} · ${formatDate(new Date(record.created_at))}`}
          result={result}
          mode={mode}
          info={info}
          showUncertain={settings.uncertain_warning}
          gradcamOn={gradcamOn}
          onGradcam={setGradcamOn}
          actions={
            <>
              <div className={a.pdfRow}>
                <label className={s.anonymize} title="PDF'te hasta adı yerine kayıt numarası yazar">
                  <input type="checkbox" checked={anonPdf} onChange={(e) => setAnonPdf(e.target.checked)} />
                  İsimsiz
                </label>
                <Button variant="acik" onClick={makePdf} disabled={report.busy}>
                  {report.busy ? 'Hazırlanıyor…' : 'Rapor taslağı (PDF)'}
                </Button>
              </div>
              {report.error && (
                <p className={`${s.dataMessage} ${s.error}`} role="alert">
                  {report.error}
                </p>
              )}
            </>
          }
        />
      </div>
    </section>
  );

  const history = (
    <Panel title={patient.name} subtitle={`${patient.records.length} kayıt · kayıt geçmişi`} className={s.history}>
      <div className={s.historyScroll}>
        <table className={a.table}>
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Sonuç</th>
              <th>Risk</th>
              <th>Mod</th>
              <th aria-label="İşlem" />
            </tr>
          </thead>
          <tbody>
            {patient.records.map((r) => {
              const d = r.result.modes[r.mode];
              if (r.id === confirmId)
                return (
                  <tr key={r.id} className={s.confirmRow}>
                    <td colSpan={5}>
                      <div className={s.confirm} role="group" aria-label="Silme onayı">
                        <span>Kayıt {recordNo(r.number)} kalıcı olarak silinsin mi?</span>
                        <span className={s.confirmButtons}>
                          <Button onClick={() => remove(r)} disabled={deleting}>
                            Sil
                          </Button>
                          <Button variant="acik" onClick={() => setConfirmId(null)} disabled={deleting}>
                            Vazgeç
                          </Button>
                        </span>
                      </div>
                    </td>
                  </tr>
                );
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
                  <td>
                    <button
                      type="button"
                      className={s.deleteButton}
                      aria-label={`Kayıt ${recordNo(r.number)} sil`}
                      onClick={(e) => {
                        e.stopPropagation(); // satır tıklaması kaydı seçer; silme sorusu seçimi değiştirmesin
                        setConfirmId(r.id);
                      }}
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {deleteError && (
        <p className={`${s.dataMessage} ${s.error}`} role="alert">
          {deleteError}
        </p>
      )}
    </Panel>
  );

  return (
    <KayitGrid
      list={list}
      image={image}
      history={history}
      metrics={<MetricCards result={result} mode={mode} info={info} />}
      check={<Checklist value={record.abcde ?? NO_ABCDE} />}
      strip={<ClassStrip result={result} mode={mode} info={info} />}
    />
  );
}

const NO_ABCDE: Abcde = { a: false, b: false, c: false, d: false, e: false };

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

  // null: seçimi bırak (silinen kayıt hastanın son kaydıydı); sayfa görünen ilk hastanın en yeni kaydına döner.
  const select = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('kayit', id);
    else next.delete('kayit');
    setParams(next, { replace: true });
  };

  if (!info) return <ModelWaiting error={infoError} />;

  // Sol sütun: filtre + liste tek kartta (liste kartın kalanını doldurur, içinde kayar); en altta küçük aktarma kartı.
  const list = (
    <div className={s.listColumn}>
      <Panel
        title="Hastalar"
        subtitle={query ? `"${params.get('ara')}" için ${visible.length} hasta` : `${patients.length} hasta`}
        className={s.patients}
      >
        <div className={s.filters} role="group" aria-label="Risk filtresi">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" className={s.filter} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className={s.patientScroll}>
          {error && <p className={a.emptyList}>Kayıtlar okunamadı: {error}</p>}
          {!error && visible.length === 0 && <p className={a.emptyList}>{patients.length ? 'Bu filtreye uyan hasta yok.' : 'Henüz kayıt yok.'}</p>}
          {visible.map((p) => (
            <PatientRow key={p.key} patient={p} current={p.key === selectedPatient?.key} onClick={() => select(p.latest.id)} />
          ))}
        </div>
      </Panel>
      <DataPanel count={records.length} />
    </div>
  );

  if (!selectedRecord || !selectedPatient) {
    return (
      <KayitGrid
        list={list}
        image={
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
        history={<Panel title="Kayıt geçmişi" subtitle="Hasta seçilmedi" className={s.history} />}
        metrics={<MetricCards result={null} mode="normal" info={info} />}
        check={<Checklist value={NO_ABCDE} />}
        strip={<ClassStrip result={null} mode="normal" info={info} />}
      />
    );
  }

  return <RecordView key={selectedRecord.id} list={list} patient={selectedPatient} record={selectedRecord} info={info} onSelect={select} />;
}
