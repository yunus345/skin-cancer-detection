// Demo girişi: gerçek kimlik doğrulama yok (kullanıcı kararı). Bayrak sekme kapanınca silinir (sessionStorage).
// Tarayıcı depolaması kapalı olabilir (gizli pencere vb.), o yüzden her erişim try/catch içinde.

const KEY = 'derma-analiz:demo';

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
