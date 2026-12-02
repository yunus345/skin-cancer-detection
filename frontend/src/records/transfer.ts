// Kayıtları başka bir bilgisayara taşımak için JSON dışa/içe aktarma. Kayıtlar yalnızca tarayıcıda durduğu için tek yol bu.
// Görüntüler (Blob) JSON'a data URL (base64) olarak gömülür; dosya tek parça taşınır.
// İçe aktarılan dosya GÜVENİLMEZ girdi: biçimi tek tek denetlenir, metinler ekranda yalnızca düz metin olarak gösterilir.

import type { RecordEntry } from './db';
import { importRecords, listRecords, patientKey } from './db';

const FORMAT = 'derma-analiz-kayitlar';
const VERSION = 1;
export const MAX_IMPORT_BYTES = 100 * 1024 * 1024;

type Serialized = Omit<RecordEntry, 'image' | 'thumbnail'> & { image: string; thumbnail: string };

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const fromDataUrl = async (url: string) => (await fetch(url)).blob();

/**
 * Bütün kayıtları tek bir JSON dosyası olarak indirir.
 * anonymize: hasta adı yerine kayıt numarası yazılır ("Kayıt #0003"), dosya adı boşaltılır (adı ele verebilir).
 * Görüntüler zaten EXIF'siz (kaydederken canvas'tan yeniden çizildi, records/images.ts).
 */
export async function exportRecords({ anonymize = false } = {}): Promise<number> {
  const records = await listRecords();
  const serialized: Serialized[] = await Promise.all(
    records.map(async (r) => {
      const label = `Kayıt #${String(r.number).padStart(4, '0')}`;
      const who = anonymize ? { patient_name: label, patient_key: patientKey(label), file_name: '' } : {};
      return { ...r, ...who, image: await toDataUrl(r.image), thumbnail: await toDataUrl(r.thumbnail) };
    }),
  );
  const file = {
    format: FORMAT,
    version: VERSION,
    exported_at: new Date().toISOString(),
    anonymized: anonymize,
    count: serialized.length,
    records: serialized,
  };
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `hasta-kayitlari${anonymize ? '-isimsiz' : ''}-${new Date().toISOString().slice(0, 10)}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return records.length;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_URL = /^data:image\/(jpeg|png);base64,/;
const RISKS = ['dusuk', 'orta', 'yuksek'];
const MODES = ['normal', 'tarama'];

/** Tek kaydın asgari biçim denetimi. Geçmezse kayıt "bozuk" sayılır ve eklenmez. */
function isValid(x: unknown): x is Serialized {
  const r = x as Serialized;
  return (
    !!r &&
    typeof r.id === 'string' && UUID.test(r.id) &&
    typeof r.patient_name === 'string' && r.patient_name.trim().length > 0 && r.patient_name.length <= 80 &&
    typeof r.created_at === 'string' && !Number.isNaN(Date.parse(r.created_at)) &&
    MODES.includes(r.mode) && RISKS.includes(r.risk) &&
    typeof r.result === 'object' && !!r.result?.probabilities && !!r.result?.modes?.normal && !!r.result?.modes?.tarama &&
    RISKS.includes(r.result.modes[r.mode]?.risk) &&
    typeof r.image === 'string' && IMAGE_URL.test(r.image) &&
    typeof r.thumbnail === 'string' && IMAGE_URL.test(r.thumbnail)
  );
}

export type ImportSummary = { added: number; skipped: number; invalid: number };

export async function importFile(file: File): Promise<ImportSummary> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Dosya çok büyük (en fazla 100 MB).');
  let parsed: { format?: string; version?: number; records?: unknown[] };
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('Dosya okunamadı: geçerli bir JSON değil.');
  }
  if (parsed.format !== FORMAT || !Array.isArray(parsed.records)) throw new Error('Bu dosya bir hasta kayıtları dışa aktarımı değil.');
  if (parsed.version !== VERSION) throw new Error(`Desteklenmeyen dosya sürümü: ${String(parsed.version)}.`);

  const valid = parsed.records.filter(isValid);
  const entries: RecordEntry[] = await Promise.all(
    valid.map(async (r) => ({
      ...r,
      // Türetilmiş alanlar dosyaya güvenilmeden yeniden hesaplanır: liste/filtre ile sonuç tutarlı kalsın.
      patient_name: r.patient_name.trim().replace(/\s+/g, ' '),
      patient_key: patientKey(r.patient_name),
      decision: r.result.modes[r.mode].decision,
      risk: r.result.modes[r.mode].risk,
      doctor: typeof r.doctor === 'string' ? r.doctor.slice(0, 80) : '',
      file_name: typeof r.file_name === 'string' ? r.file_name.slice(0, 200) : '',
      image: await fromDataUrl(r.image),
      thumbnail: await fromDataUrl(r.thumbnail),
    })),
  );
  const { added, skipped } = await importRecords(entries);
  return { added, skipped, invalid: parsed.records.length - valid.length };
}
