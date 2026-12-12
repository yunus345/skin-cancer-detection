// Kayıtları hastaya göre gruplar (hasta = aynı sadeleştirilmiş ad). Gerçek hasta kimliği yok; demo için yeterli.

import type { RecordEntry } from './db';

export type Patient = {
  key: string;
  name: string; // en yeni kayıttaki yazım
  records: RecordEntry[]; // en yeni önce
  latest: RecordEntry;
};

export function groupPatients(records: RecordEntry[]): Patient[] {
  const map = new Map<string, RecordEntry[]>();
  for (const r of records) map.set(r.patient_key, [...(map.get(r.patient_key) ?? []), r]);
  return [...map.entries()]
    .map(([key, rs]) => {
      const sorted = [...rs].sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { key, name: displayName(sorted[0].patient_name), records: sorted, latest: sorted[0] };
    })
    .sort((a, b) => b.latest.created_at.localeCompare(a.latest.created_at));
}

/**
 * Kayıt silinince ekranda hangi kayıt seçili kalsın: silinen kayıt seçili değilse seçim değişmez (`current`). Seçiliyse
 * aynı hastanın kalan en yeni kaydı; hastanın son kaydıysa null (hasta listeden düştü, sayfa varsayılan seçime döner).
 */
export function selectionAfterDelete(records: RecordEntry[], deleted: RecordEntry, current: string | null): string | null {
  if (current !== null && current !== deleted.id) return current;
  const rest = groupPatients(records.filter((r) => r.id !== deleted.id)).find((p) => p.key === deleted.patient_key);
  return rest ? rest.latest.id : null;
}

/**
 * Gösterim için ad: her kelimenin ilk harfi büyük, gerisi küçük, TÜRKÇE kurala göre ("ilker" → "İlker", "IŞIK" → "Işık").
 * toUpperCase() kullanılsaydı "i" → "I" olurdu. Kayıtta hekimin yazdığı hal değişmeden durur; yalnızca gösterim.
 */
export const displayName = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR'))
    .join(' ');

/** "Elif Kaya" → "EK" */
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toLocaleUpperCase('tr-TR'))
    .join('');
