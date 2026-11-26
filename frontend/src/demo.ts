// Demo girişi: gerçek kimlik doğrulama yok (kullanıcı kararı). Bayrak sekme kapanınca silinir (sessionStorage).
// Tarayıcı depolaması kapalı olabilir (gizli pencere vb.), o yüzden her erişim try/catch içinde.

const KEY = 'derma-analiz:demo';

/** Demo hekim profili (kullanıcı kararı, 2026-11-26). Üst menü, mock veriler ve PDF şablonu bu sabiti kullanır. */
export const DOCTOR = { name: 'Dr. Y. Emre Özkan', initials: 'YÖ' } as const;

export function isDemoSession(): boolean {
  // ?demo adresiyle doğrudan açılır (ekran görüntüsü ve sunum kolaylığı); giriş zaten demo olduğu için güvenlik farkı yok.
  if (new URLSearchParams(window.location.search).has('demo')) startDemoSession();
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function startDemoSession(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    /* depolama yoksa giriş yine çalışır, yalnızca yenilemede tekrar sorulur */
  }
}
