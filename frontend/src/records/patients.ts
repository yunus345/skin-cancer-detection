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
      return { key, name: sorted[0].patient_name, records: sorted, latest: sorted[0] };
    })
    .sort((a, b) => b.latest.created_at.localeCompare(a.latest.created_at));
}

/** "Elif Kaya" → "EK" */
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toLocaleUpperCase('tr'))
    .join('');
