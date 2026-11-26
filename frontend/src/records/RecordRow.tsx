import type { ModelResponse } from '../api';
import { className } from '../api/format';
import { ListRow } from '../components/ui';
import type { RecordEntry } from './db';
import { displayName } from './patients';
import { useBlobUrl } from './useRecords';

const time = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

/** Kayıt listesi satırı: küçük resim + hasta adı + "karar · saat/tarih" + risk noktası. */
export function RecordRow({ record, info, showDate, current, onClick }: {
  record: RecordEntry;
  info: ModelResponse;
  showDate?: boolean;
  current?: boolean;
  onClick?: () => void;
}) {
  const thumb = useBlobUrl(record.thumbnail);
  const when = showDate ? day(record.created_at) : time(record.created_at);
  return (
    <ListRow
      title={displayName(record.patient_name)}
      subtitle={`${className(record.decision, info)} · ${when}`}
      risk={record.risk}
      thumb={thumb}
      current={current}
      onClick={onClick}
    />
  );
}
