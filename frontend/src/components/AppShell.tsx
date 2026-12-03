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
 * Sayfa: üst menü + gövde. Gövde ya üç bağımsız sütun (left / middle / right; Hasta Kayıtları, Ayarlar) ya da sayfanın
 * kendi ızgarası (children; Yeni Analiz: satırlı ızgara, DESIGN.md "Yerleşim"). Üst menü her durumda aynı 1440 px
 * kapsayıcıda: menünün sol kenarı sol sütunla, profilin sağ kenarı sağ sütunla aynı çizgide.
 */
export function AppShell(props: { left: ReactNode; middle: ReactNode; right: ReactNode } | { children: ReactNode }) {
  return (
    <div className={s.page}>
      <TopBar />
      {'children' in props ? (
        props.children
      ) : (
        <main className={s.body}>
          <div className={`${s.column} ${s.left}`}>{props.left}</div>
          <div className={`${s.column} ${s.middle}`}>{props.middle}</div>
          <div className={`${s.column} ${s.rightCol}`}>{props.right}</div>
        </main>
      )}
    </div>
  );
}
