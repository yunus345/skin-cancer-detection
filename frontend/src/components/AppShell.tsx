import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DOCTOR } from '../demo';
import { Icon, type IconName } from './Icon';
import s from './AppShell.module.css';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/analiz', label: 'Yeni Analiz', icon: 'menu-scan' },
  { to: '/kayitlar', label: 'Hasta Kayıtları', icon: 'users' },
  { to: '/ayarlar', label: 'Ayarlar', icon: 'gear' },
];

function TopBar() {
  // Arama tarayıcıdaki hasta kayıtlarında yapılır: yazınca Hasta Kayıtları'na ?ara= ile geçer.
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const query = pathname === '/kayitlar' ? (params.get('ara') ?? '') : '';
  const search = (v: string) => navigate(v ? `/kayitlar?ara=${encodeURIComponent(v)}` : '/kayitlar', { replace: pathname === '/kayitlar' });
  return (
    <header className={s.top}>
      <nav className={s.menu} aria-label="Ana menü">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => `${s.tab} ${isActive ? s.active : ''}`}>
            {({ isActive }) => (
              <>
                {isActive && <Icon name={t.icon} size={17} />}
                {t.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className={s.right}>
        <label className={s.search}>
          <Icon name="search" size={17} />
          <input type="search" placeholder="Hasta ara…" aria-label="Hasta ara" value={query} onChange={(e) => search(e.target.value)} />
        </label>
        <div className={s.profile}>
          <span className={s.avatar}>{DOCTOR.initials}</span>
          <span>
            <p className={s.profileName}>{DOCTOR.name}</p>
            <p className={s.profileSub}>Demo hesabı</p>
          </span>
        </div>
      </div>
    </header>
  );
}

/**
 * Sayfa: üst menü + sayfanın kendi ızgarası (children). Üç ekran da aynı 1440 px kapsayıcıda (DESIGN.md "Yerleşim"):
 * menünün sol kenarı sol sütunla, profilin sağ kenarı sağ sütunla aynı çizgide. 2026-12-03'e kadar burada ortak bir üç
 * sütun gövdesi de vardı; her ekran kendi satırlı ızgarasına geçince kaldırıldı.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={s.page}>
      <TopBar />
      {children}
    </div>
  );
}
