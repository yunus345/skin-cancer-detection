// PDF raporu tarayıcıda üretir ve indirir. Hiçbir şey sunucuya gitmez (kayıt zaten yalnızca bu tarayıcıda).
//
// Dinamik import: `import('@react-pdf/renderer')` kütüphaneyi ayrı bir parçaya (chunk) koyar; ilk "PDF rapor"
// tıklamasında indirilir. Statik import etseydik her sayfa açılışında yüzlerce KB fazladan yüklenirdi.
//
// Gizlilik: dosya adında ve PDF'in iç başlığında (metadata) hasta adı HİÇ yoktur, isimli raporda da. Dosya adı indirme
// klasöründe ve tarayıcı geçmişinde görünür. İsimsiz raporda ad yerine kayıt numarası yazılır; bu takma addır, anonim
// değildir (numara klinik kaydıyla eşleşir, fotoğraf ve tarih de kişiyi daraltabilir).

import { useState } from 'react';
import type { ModelResponse } from '../api';
import { className } from '../api/format';
import type { RecordEntry } from '../records/db';
import { displayName } from '../records/patients';
import { recordNo } from '../records/useRecords';
import { reportImages } from './images';

export async function downloadReport(record: RecordEntry, info: ModelResponse, opts: { anonymize: boolean; opacity: number }) {
  const heatmap = record.result.gradcam.find((g) => g.modes.includes(record.mode)) ?? null;
  const [{ pdf }, { ReportDocument }, images] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./ReportDocument'),
    reportImages(record.image, heatmap?.image ?? null, opts.opacity),
  ]);
  const no = recordNo(record.number);
  const blob = await pdf(
    <ReportDocument
      record={record}
      info={info}
      images={images}
      heatmapClass={heatmap ? className(heatmap.class, info).toLocaleLowerCase('tr') : null}
      patientLabel={opts.anonymize ? `İsimsiz (Kayıt ${no})` : displayName(record.patient_name)}
      recordLabel={no}
      createdAt={new Date()}
    />,
  ).toBlob();

  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `rapor-${no.slice(1)}${opts.anonymize ? '-isimsiz' : ''}.pdf`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Butonlar için durum: üretilirken "Hazırlanıyor…", hata olursa mesaj. */
export function useReport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const make = async (...args: Parameters<typeof downloadReport>) => {
    setBusy(true);
    setError(null);
    try {
      await downloadReport(...args);
      return true;
    } catch (e) {
      setError(`PDF hazırlanamadı: ${e instanceof Error ? e.message : 'bilinmeyen hata'}`);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, make };
}
