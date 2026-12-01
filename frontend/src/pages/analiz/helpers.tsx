// Yeni Analiz'in bileşen olmayan yardımcıları (parts.tsx yalnızca bileşen dışa aktarsın diye ayrı dosyada).

import { useRef } from 'react';
import type { PredictResponse } from '../../api';
import type { Abcde } from '../../records/db';

export type Status =
  | { kind: 'bos' }
  | { kind: 'yukleniyor' }
  | { kind: 'sonuc'; result: PredictResponse }
  | { kind: 'hata'; message: string; retryUntil?: number }; // retryUntil: 429'da Date.now() + Retry-After

const ACCEPT = 'image/jpeg,image/png';

export const formatDate = (d: Date, withTime = false) =>
  d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
  (withTime ? ` · ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : '');

/** Gizli dosya seçicileri: biri normal, biri telefonda doğrudan kamerayı açar. */
export function useFilePickers(onFile: (f: File) => void) {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // aynı dosya tekrar seçilebilsin
    if (file) onFile(file);
  };
  const inputs = (
    <>
      <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={pick} />
      <input ref={cameraRef} type="file" accept={ACCEPT} capture="environment" hidden onChange={pick} />
    </>
  );
  return { inputs, openFile: () => fileRef.current?.click(), openCamera: () => cameraRef.current?.click() };
}

export type { Abcde };
export const EMPTY_ABCDE: Abcde = { a: false, b: false, c: false, d: false, e: false };
