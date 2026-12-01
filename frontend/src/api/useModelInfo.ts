// GET /model: sınıf adları, eşikler ve metrikler; üç sayfa da buna bağlı.
// Gerçek sunucu açılırken (~10 s) 503 döner ya da hiç cevap vermez. Sayfa boş kalmasın diye 3 s'de bir yeniden sorulur.
// Bu yalnızca bir okuma isteğidir (istek sınırına tabi değil); /predict asla otomatik tekrarlanmaz.

import { useEffect, useState } from 'react';
import { api, ApiError, type ModelResponse } from '.';

const RETRY_MS = 3000;

export function useModelInfo(): { info: ModelResponse | null; error: string | null } {
  const [info, setInfo] = useState<ModelResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      api
        .model()
        .then((m) => {
          if (stopped) return;
          setInfo(m);
          setError(null);
        })
        .catch((e) => {
          if (stopped) return;
          setError(e instanceof ApiError ? e.message : 'Model bilgisi alınamadı.');
          timer = setTimeout(load, RETRY_MS);
        });
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  return { info, error };
}
