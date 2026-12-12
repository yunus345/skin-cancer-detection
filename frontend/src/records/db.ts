// Hasta kayıtları yalnızca bu tarayıcıda: IndexedDB (api.md "İstemci tarafı kayıt şeması"). Sunucuya hiçbir şey gitmez.
// IndexedDB'nin kendi API'si olay (callback) tabanlı; burada küçük bir Promise sarmalayıcıyla kullanıyoruz.

import type { ClassCode, Mode, PredictResponse, Risk } from '../api';

export type Abcde = { a: boolean; b: boolean; c: boolean; d: boolean; e: boolean };

export type RecordEntry = {
  id: string;
  number: number; // ekranda "Kayıt #0001"; bu tarayıcı içinde artan sayı
  patient_name: string;
  patient_key: string; // hastaları gruplamak için sadeleştirilmiş ad
  doctor: string; // kaydı yapan (demo) hekim; PDF şablonunda kullanılır
  created_at: string;
  mode: Mode; // kaydedilirken seçili mod
  result: PredictResponse; // /predict cevabı aynen
  decision: ClassCode; // result.modes[mode].decision (liste/filtre için kopya)
  risk: Risk;
  abcde: Abcde | null; // hekimin işaretlemesi, skor değil
  image: Blob; // küçültülmüş görüntü (uzun kenar ≤ 768 px, JPEG)
  thumbnail: Blob; // 80 px küçük resim
  file_name: string;
};

const DB_NAME = 'derma-analiz';
const VERSION = 1;
export const CHANGED_EVENT = 'derma-analiz:kayitlar-degisti';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('Bu tarayıcı kayıt tutmayı desteklemiyor.'));
    const req = indexedDB.open(DB_NAME, VERSION);
    // Yalnızca veritabanı ilk kez oluşturulurken (ya da sürüm artınca) çalışır: depolar ve dizinler burada tanımlanır.
    req.onupgradeneeded = () => {
      const db = req.result;
      const records = db.createObjectStore('records', { keyPath: 'id' });
      records.createIndex('patient_key', 'patient_key');
      records.createIndex('created_at', 'created_at');
      records.createIndex('risk', 'risk');
      db.createObjectStore('meta', { keyPath: 'key' }); // kayıt numarası sayacı
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Kayıt deposu açılamadı.'));
  });
  dbPromise.catch(() => (dbPromise = null)); // hata kalıcı olmasın, sonraki denemede yeniden açılsın
  return dbPromise;
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Kayıt işlemi iptal edildi.'));
  });

export const patientKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');

/** Yeni kayıt ekler. Numara sayaçla AYNI transaction içinde alınır: iki sekme aynı anda kaydetse de çakışmaz. */
export async function addRecord(entry: Omit<RecordEntry, 'id' | 'number'>): Promise<RecordEntry> {
  const db = await openDb();
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  const meta = tx.objectStore('meta');
  const record: RecordEntry = { ...entry, id: crypto.randomUUID(), number: 0 };
  const counter = meta.get('counter');
  counter.onsuccess = () => {
    record.number = ((counter.result?.value as number | undefined) ?? 0) + 1;
    meta.put({ key: 'counter', value: record.number });
    tx.objectStore('records').add(record);
  };
  await done(tx);
  window.dispatchEvent(new Event(CHANGED_EVENT));
  return record;
}

export async function updateRecord(id: string, patch: Partial<Pick<RecordEntry, 'abcde'>>): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('records', 'readwrite');
  const store = tx.objectStore('records');
  const req = store.get(id);
  req.onsuccess = () => req.result && store.put({ ...req.result, ...patch });
  await done(tx);
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

/**
 * Tek kaydı kalıcı olarak siler (geri alma yok; onay arayüzde). Numara sayacı geri sayılmaz: silinen "#0003"ün numarası
 * başka bir kayda verilmez, PDF'i ya da dışa aktarılmış kopyası olan kayıtla karışmaz.
 * Hasta ayrıca silinmez: hasta listesi kayıtlardan türetilir (patients.ts), son kaydı giden hasta listeden kendiliğinden düşer.
 */
export async function deleteRecord(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('records', 'readwrite');
  tx.objectStore('records').delete(id);
  await done(tx);
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

/**
 * Bütün kayıtları siler (Ayarlar > Gizlilik, sunum öncesi temizlik). Sayaç da sıfırlanır: bir sonraki kayıt yine #0001.
 * Burada sıfırlamak güvenli, çünkü bu tarayıcıda numarası çakışabilecek kayıt kalmıyor; içe aktarılan kayıtlar zaten
 * sayaçtan yeni numara alır (importRecords). Kaç kaydın silindiğini döndürür.
 */
export async function deleteAllRecords(): Promise<number> {
  const db = await openDb();
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  const store = tx.objectStore('records');
  const count = store.count();
  store.clear();
  tx.objectStore('meta').delete('counter');
  await done(tx);
  window.dispatchEvent(new Event(CHANGED_EVENT));
  return count.result;
}

/** Bütün kayıtlar, en yeni önce. Demo ölçeğinde (yüzlerce kayıt) hepsini okumak sorun değil. */
export async function listRecords(): Promise<RecordEntry[]> {
  const db = await openDb();
  const tx = db.transaction('records', 'readonly');
  const req = tx.objectStore('records').getAll();
  await done(tx);
  return (req.result as RecordEntry[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * İçe aktarma: hepsi TEK transaction'da. Aynı `id` (uuid) zaten varsa kayıt atlanır (iki kez içe aktarmak çoğaltmaz).
 * Eklenen kayıtlara bu tarayıcının sayacından yeni numara verilir; böylece "Kayıt #0001" burada da benzersiz kalır.
 */
export async function importRecords(entries: RecordEntry[]): Promise<{ added: number; skipped: number }> {
  const db = await openDb();
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  const store = tx.objectStore('records');
  const meta = tx.objectStore('meta');
  let added = 0;
  let skipped = 0;
  const keysReq = store.getAllKeys();
  const counterReq = meta.get('counter');
  // Aynı transaction'daki istekler sırayla tamamlanır: önce anahtarlar, sonra sayaç. İkinci işleyici ilkinin içinde
  // bağlanır ki iki sonuç da hazırken çalışsın.
  keysReq.onsuccess = () => {
    counterReq.onsuccess = () => {
      const existing = new Set(keysReq.result as string[]);
      let counter = (counterReq.result?.value as number | undefined) ?? 0;
      for (const entry of entries) {
        if (existing.has(entry.id)) {
          skipped++;
          continue;
        }
        existing.add(entry.id); // dosyanın kendi içinde tekrar eden kimlik de bir kez eklenir
        store.add({ ...entry, number: ++counter });
        added++;
      }
      meta.put({ key: 'counter', value: counter });
    };
  };
  await done(tx);
  if (added) window.dispatchEvent(new Event(CHANGED_EVENT));
  return { added, skipped };
}
