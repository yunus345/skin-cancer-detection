// Kayıt silme (IndexedDB). Node'da IndexedDB yok: fake-indexeddb bellekte gerçek IndexedDB davranışını (transaction,
// dizin, hata) taklit eder. db.ts `window` olaylarını da kullandığı için window yerine bir EventTarget konur.

import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PredictResponse } from '../api';
import type { RecordEntry } from './db';
import { groupPatients, selectionAfterDelete } from './patients';

let db: typeof import('./db');
let changes = 0;

beforeAll(async () => {
  const win = Object.assign(new EventTarget(), { indexedDB });
  (globalThis as unknown as { window: typeof win }).window = win;
  win.addEventListener('derma-analiz:kayitlar-degisti', () => changes++);
  db = await import('./db'); // window hazır olduktan sonra
});

let clock = 0;
const entry = (patient: string): Omit<RecordEntry, 'id' | 'number'> => ({
  patient_name: patient,
  patient_key: patient.toLocaleLowerCase('tr'),
  doctor: 'Dr. Test',
  created_at: new Date(Date.UTC(2026, 11, 10, 10, clock++)).toISOString(), // her kayıt bir dakika sonra: sıra belli
  mode: 'normal',
  result: {} as PredictResponse, // silme testinde içeriği önemsiz
  decision: 'nv',
  risk: 'dusuk',
  abcde: null,
  image: new Blob(['x']),
  thumbnail: new Blob(['x']),
  file_name: 'x.jpg',
});

beforeEach(async () => {
  await db.deleteAllRecords();
  changes = 0;
});

describe('kayıt silme', () => {
  it('tek kaydı siler, diğerlerine dokunmaz ve ekranlara haber verir', async () => {
    const a = await db.addRecord(entry('Elif Kaya'));
    const b = await db.addRecord(entry('Elif Kaya'));
    await db.deleteRecord(a.id);
    const left = await db.listRecords();
    expect(left.map((r) => r.id)).toEqual([b.id]);
    expect(changes).toBe(3); // 2 ekleme + 1 silme
  });

  it('silinen numara yeniden verilmez', async () => {
    await db.addRecord(entry('Ali Can'));
    const second = await db.addRecord(entry('Ali Can'));
    await db.deleteRecord(second.id);
    const third = await db.addRecord(entry('Ali Can'));
    expect(third.number).toBe(3); // #0002 silindi ama başka kayda verilmedi
  });

  it('hastanın son kaydı silinince hasta listeden düşer', async () => {
    const elif = await db.addRecord(entry('Elif Kaya'));
    await db.addRecord(entry('Ali Can'));
    expect(groupPatients(await db.listRecords()).map((p) => p.name)).toEqual(['Ali Can', 'Elif Kaya']);
    await db.deleteRecord(elif.id);
    expect(groupPatients(await db.listRecords()).map((p) => p.name)).toEqual(['Ali Can']);
  });

  it('tüm kayıtları siler, sayısını döndürür ve sayacı sıfırlar', async () => {
    await db.addRecord(entry('Elif Kaya'));
    await db.addRecord(entry('Ali Can'));
    expect(await db.deleteAllRecords()).toBe(2);
    expect(await db.listRecords()).toEqual([]);
    expect((await db.addRecord(entry('Ali Can'))).number).toBe(1);
  });

  it('olmayan kaydı silmek hata vermez', async () => {
    await expect(db.deleteRecord('yok')).resolves.toBeUndefined();
  });
});

describe('silmeden sonra seçim', () => {
  it('seçili olmayan kayıt silinince seçim değişmez', async () => {
    const a = await db.addRecord(entry('Elif Kaya'));
    const b = await db.addRecord(entry('Ali Can'));
    expect(selectionAfterDelete(await db.listRecords(), a, b.id)).toBe(b.id);
  });

  it('seçili kayıt silinince aynı hastanın kalan en yeni kaydı seçilir', async () => {
    const older = await db.addRecord(entry('Elif Kaya'));
    const newer = await db.addRecord(entry('Elif Kaya'));
    await db.addRecord(entry('Ali Can'));
    expect(selectionAfterDelete(await db.listRecords(), newer, newer.id)).toBe(older.id);
  });

  it('hastanın son kaydı silinince seçim boşalır (sayfa varsayılana döner)', async () => {
    const elif = await db.addRecord(entry('Elif Kaya'));
    await db.addRecord(entry('Ali Can'));
    expect(selectionAfterDelete(await db.listRecords(), elif, elif.id)).toBeNull();
  });
});
