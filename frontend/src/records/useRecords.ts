import { useEffect, useState } from 'react';
import { CHANGED_EVENT, listRecords, type RecordEntry } from './db';

/** Kayıt listesi; herhangi bir ekrandan kayıt eklenince/güncellenince kendini yeniler. */
export function useRecords() {
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      listRecords()
        .then((r) => alive && (setRecords(r), setError(null)))
        .catch((e: Error) => alive && setError(e.message));
    load();
    window.addEventListener(CHANGED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(CHANGED_EVENT, load);
    };
  }, []);

  return { records, error };
}

/** Blob için geçici adres (küçük resimler); bileşen kapanınca bellekten bırakılır. */
export function useBlobUrl(blob: Blob | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export const recordNo = (n: number) => `#${String(n).padStart(4, '0')}`;
