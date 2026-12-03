// Yeni Analiz (Figma 17:390 boş, 17:30 sonuç). Akış: fotoğraf → POST /predict → sonuç.
// Mod değişince yeni istek yok: cevapta iki modun sonucu birlikte geliyor (api.md).

import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type Mode } from '../api';
import { checkUpload } from '../api/upload';
import { chipAnswer, CHIP_LABEL, CHIPS_EMPTY, CHIPS_RESULT, reportMessage, type ChipId } from '../assistant';
import { chatErrorText, chatRequest, type Message } from '../chat';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ModelWaiting, Panel } from '../components/ui';
import { useModelInfo } from '../api/useModelInfo';
import { DOCTOR } from '../demo';
import { addRecord, patientKey, updateRecord, type RecordEntry } from '../records/db';
import { downscale } from '../records/images';
import { RecordRow } from '../records/RecordRow';
import { recordNo, useRecords } from '../records/useRecords';
import { useReport } from '../report/generate';
import { useSettings } from '../settings';
import s from './analiz/Analiz.module.css';
import { EMPTY_ABCDE, useFilePickers, type Abcde, type Status } from './analiz/helpers';
import { AnalysisHeader, AssistantPanel, Checklist, ClassTable, Disclaimer, ImageArea, MetricCards, type AskLock } from './analiz/parts';

export default function YeniAnaliz() {
  const settings = useSettings();
  const { info, error: infoError } = useModelInfo();
  const [health, setHealth] = useState<boolean | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'bos' });
  const [file, setFile] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(settings.default_mode);
  const [gradcamOn, setGradcamOn] = useState(settings.gradcam_on_start);
  // Sohbet (çipler + serbest soru). Yalnızca bu sayfa açıkken bellekte: yeni analizde ve sayfadan çıkınca silinir,
  // kayda / JSON'a / PDF'e girmez (soru metni hasta bilgisi içerebilir). Özet ayrı tutulur (moda göre değişir).
  const [chat, setChat] = useState<Message[]>([]);
  const [asking, setAsking] = useState(false);
  const [askLock, setAskLock] = useState<AskLock | undefined>();
  const chatEpoch = useRef(0); // eski analize ait bir cevap yeni analizin sohbetine yazılmasın
  const [abcde, setAbcde] = useState<Abcde>(EMPTY_ABCDE);
  const requestId = useRef(0); // eski bir isteğin cevabı yeni analizin üstüne yazılmasın
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<RecordEntry | null>(null);
  const report = useReport();
  const [saveError, setSaveError] = useState<string | null>(null);
  const { records } = useRecords();
  const navigate = useNavigate();

  // /model gelince sorulur: sunucu açılırken (503) sorulsaydı rozet model hazır olduktan sonra da "ulaşılamıyor" kalırdı.
  useEffect(() => {
    if (!info) return;
    api.health().then((h) => setHealth(h.status === 'ok')).catch(() => setHealth(false));
  }, [info]);

  // Fotoğraf önizleme adresi: değişince eskisini bellekten bırak.
  useEffect(() => {
    if (!file) return setPhotoUrl(null);
    const url = URL.createObjectURL(file);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const analyze = async (f: File) => {
    const id = ++requestId.current;
    setStatus({ kind: 'yukleniyor' });
    try {
      const result = await api.predict(f);
      if (id !== requestId.current) return;
      setStatus({ kind: 'sonuc', result });
      setHealth(true);
    } catch (e) {
      if (id !== requestId.current) return;
      const message = e instanceof ApiError ? e.message : 'Beklenmeyen bir hata oluştu.';
      if (e instanceof ApiError && (e.status === 503 || e.code === 'baglanti')) setHealth(false);
      // 429: otomatik tekrar deneme YOK; "Tekrar dene" Retry-After süresi dolana kadar kilitli (ImageArea).
      const retryUntil = e instanceof ApiError && e.retryAfter ? Date.now() + e.retryAfter * 1000 : undefined;
      setStatus({ kind: 'hata', message, retryUntil });
    }
  };

  const onFile = (f: File) => {
    // Tür ve boyut kontrolü önce tarayıcıda: hatalı dosya için sunucuya gitmeye gerek yok.
    try {
      checkUpload(f);
    } catch (e) {
      setFileError(e instanceof ApiError ? e.message : 'Bu dosya yüklenemedi.');
      return;
    }
    setFileError(null);
    setFile(f);
    clearAnalysis();
    analyze(f);
  };

  // Yeni bir analize geçerken önceki analize ait her şey (sohbet, ABCDE, kayıt durumu) sıfırlanır.
  function clearAnalysis() {
    chatEpoch.current++;
    setChat([]);
    setAsking(false);
    setAbcde(EMPTY_ABCDE);
    setName('');
    setSaved(null);
    setSaveError(null);
  }

  const reset = () => {
    requestId.current++;
    setStatus({ kind: 'bos' });
    setFile(null);
    setFileError(null);
    clearAnalysis();
    setMode(settings.default_mode);
    setGradcamOn(settings.gradcam_on_start);
  };

  /** Hasta adıyla kaydet: kayıt yalnızca bu tarayıcıya (IndexedDB) yazılır. */
  const save = async () => {
    if (status.kind !== 'sonuc' || !file || saved || !name.trim()) return;
    const { result } = status;
    setSaving(true);
    setSaveError(null);
    try {
      const [image, thumbnail] = await Promise.all([downscale(file, 768), downscale(file, 80, 0.8)]);
      const record = await addRecord({
        patient_name: name.trim().replace(/\s+/g, ' '),
        patient_key: patientKey(name),
        doctor: DOCTOR.name,
        created_at: new Date().toISOString(),
        mode,
        result,
        decision: result.modes[mode].decision,
        risk: result.modes[mode].risk,
        abcde,
        image,
        thumbnail,
        file_name: file.name,
      });
      setSaved(record);
    } catch (e) {
      setSaveError(`Kayıt yapılamadı: ${e instanceof Error ? e.message : 'bilinmeyen hata'}. Tarayıcı depolaması kapalı olabilir.`);
    } finally {
      setSaving(false);
    }
  };

  // Kaydettikten sonra ABCDE işaretlemesi değişirse kayıt da güncellenir (hekimin değerlendirmesi kayıtla saklanır).
  const changeAbcde = (v: Abcde) => {
    setAbcde(v);
    if (saved) updateRecord(saved.id, { abcde: v }).catch(() => setSaveError('ABCDE değişikliği kayda yazılamadı.'));
  };

  const pickers = useFilePickers(onFile);

  // Yalnızca geliştirmede (npm run dev): ?onizleme ile sentetik bir görüntü otomatik analiz edilir, ekran görüntüsü
  // almak için. Gerçek hasta görüntüsü değil, canvas'ta çizilmiş kahverengi bir leke. Üretim derlemesinde bu kod yok.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!import.meta.env.DEV || !params.has('onizleme')) return;
    if (params.get('mod') === 'tarama') setMode('tarama');
    const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 450 });
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#d9b9a3';
    ctx.fillRect(0, 0, 600, 450);
    const g = ctx.createRadialGradient(300, 225, 10, 300, 225, 150);
    g.addColorStop(0, '#4a2c1d');
    g.addColorStop(1, 'rgba(120, 80, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 600, 450);
    canvas.toBlob((blob) => blob && onFile(new File([blob], 'onizleme.png', { type: 'image/png' })));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca ilk açılışta bir kez
  }, []);
  const result = status.kind === 'sonuc' ? status.result : null;

  // Geliştirmede ?onizleme&hasta=Ad: sonuç gelince otomatik kaydeder (kayıtlı durumun ekran görüntüsü için).
  const devPatient = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('hasta') : null;
  useEffect(() => {
    if (devPatient && result && !saved && !saving) {
      if (name !== devPatient) setName(devPatient);
      else save();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca geliştirme kolaylığı
  }, [devPatient, result, name, saved, saving]);

  if (!info) return <ModelWaiting error={infoError} />; // /model gelene kadar (mock'ta ~150 ms; sunucu açılırken 503)

  // "Rapor taslağı": kayıt varsa PDF'i üretir (isimli; isimsiz seçeneği Hasta Kayıtları'nda). Kayıt yoksa nasıl yapılacağını söyler.
  const onChip = async (id: ChipId) => {
    setChat((c) => [...c, { role: 'user', text: CHIP_LABEL[id], kind: 'chip' }]);
    const text =
      id === 'rapor' && saved
        ? reportMessage(await report.make({ ...saved, abcde }, info, { anonymize: false, opacity: settings.gradcam_opacity }), false)
        : chipAnswer(id, info, result);
    setChat((c) => [...c, { role: 'bot', text, kind: 'chip' }]);
  };

  // Serbest soru: POST /chat. Otomatik tekrar deneme YOK; 429'da kutu Retry-After kadar kilitlenir.
  const onAsk = async (text: string) => {
    if (!result || asking) return;
    const epoch = chatEpoch.current;
    const req = chatRequest(result, mode, text, chat); // geçmiş: bu sorudan ÖNCEKİ imzalı çiftler
    setChat((c) => [...c, { role: 'user', text: req.message, kind: 'llm' }]);
    setAsking(true);
    try {
      const r = await api.chat(req);
      if (epoch !== chatEpoch.current) return;
      setChat((c) => [...c, { role: 'bot', text: r.answer, kind: 'llm', signature: r.signature, fallback: r.fallback }]);
    } catch (e) {
      if (epoch !== chatEpoch.current) return;
      if (e instanceof ApiError && e.retryAfter) {
        const since = Date.now();
        setAskLock({ since, until: since + e.retryAfter * 1000 });
      }
      setChat((c) => [...c, { role: 'bot', text: chatErrorText(e, result.modes[mode].summary), kind: 'hata' }]);
    } finally {
      if (epoch === chatEpoch.current) setAsking(false);
    }
  };
  const llmOn = !!info.assistant?.llm;
  const ask = {
    enabled: llmOn && !!result,
    disabledText: !llmOn ? 'Serbest soru kapalı (sunucuda LLM anahtarı yok)' : 'Önce bir fotoğraf analiz edin',
    notice: info.assistant?.notice ?? null,
    busy: asking,
    lock: askLock,
    onSend: onAsk,
  };

  // Sol sütun listeleri tarayıcıdaki kayıtlardan.
  const todayStr = new Date().toDateString();
  const today = records.filter((r) => new Date(r.created_at).toDateString() === todayStr);
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const highRisk = records.filter((r) => r.risk === 'yuksek' && new Date(r.created_at).getTime() >= weekAgo);
  const open = (r: RecordEntry) => navigate(`/kayitlar?kayit=${r.id}`); // Hasta Kayıtları ekranı adım 3d'de

  // Özet her zaman seçili modun özeti: mod değişince ilk mesaj da değişir.
  const messages: Message[] = result && settings.auto_summary ? [{ role: 'bot', text: result.modes[mode].summary }, ...chat] : chat;

  return (
    <>
      {pickers.inputs}
      <AppShell
        left={
          <>
            <Panel title="Son analizler" subtitle={today.length ? `Bugün ${today.length} kayıt` : 'Bugün kayıt yok'}>
              {today.length === 0 ? (
                <p className={s.emptyList}>Bir analizi hasta adıyla kaydedince burada görünür.</p>
              ) : (
                today.slice(0, 4).map((r) => <RecordRow key={r.id} record={r} info={info} current={r.id === saved?.id} onClick={() => open(r)} />)
              )}
            </Panel>
            <Panel title="Yüksek riskli kayıtlar" subtitle="Son 7 gün">
              {highRisk.length === 0 ? (
                <p className={s.emptyList}>Kayıt yok.</p>
              ) : (
                highRisk.slice(0, 4).map((r) => <RecordRow key={r.id} record={r} info={info} showDate onClick={() => open(r)} />)
              )}
            </Panel>
            <Checklist value={abcde} onChange={changeAbcde} />
          </>
        }
        middle={
          <>
            <AnalysisHeader
              status={status}
              photoUrl={photoUrl}
              onOpenFile={pickers.openFile}
              onOpenCamera={pickers.openCamera}
              onNew={reset}
              save={{ name, onName: setName, onSave: save, saving, savedNo: saved ? recordNo(saved.number) : null, error: saveError }}
            />
            <Disclaimer />
            <ImageArea
              status={status}
              photoUrl={photoUrl}
              fileError={fileError}
              mode={mode}
              onMode={setMode}
              health={health}
              info={info}
              gradcamOn={gradcamOn}
              onGradcam={setGradcamOn}
              opacity={settings.gradcam_opacity}
              showUncertain={settings.uncertain_warning}
              onFile={onFile}
              onOpenFile={pickers.openFile}
              onOpenCamera={pickers.openCamera}
              onRetry={() => file && analyze(file)}
            />
            <MetricCards result={result} mode={mode} info={info} />
          </>
        }
        right={
          <>
            <AssistantPanel messages={messages} chips={result ? CHIPS_RESULT : CHIPS_EMPTY} hasResult={!!result} onChip={onChip} ask={ask} />
            <ClassTable result={result} info={info} />
          </>
        }
      />
    </>
  );
}
