// Ortak küçük bileşenler. Figma bileşen adları yorumda: Buton/Siyah, Buton/Açık, Chip (node 17:21).

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Risk } from '../api';
import { Icon, type IconName } from './Icon';
import s from './ui.module.css';

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'siyah' | 'acik';
  large?: boolean;
  block?: boolean;
};

/** Buton/Siyah (birincil) ve Buton/Açık (ikincil). */
export function Button({ variant = 'siyah', large, block, className, ...rest }: ButtonProps) {
  return <button type="button" className={cx(s.button, s[variant], large && s.large, block && s.block, className)} {...rest} />;
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  label: string; // ekran okuyucu için; görünür yazı yok
  variant?: 'siyah' | 'acik' | 'beyaz';
  size?: 46 | 36;
  iconSize?: number;
};

export function IconButton({ icon, label, variant = 'siyah', size = 46, iconSize, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} className={cx(s.iconButton, s[variant], s[`s${size}`], className)} {...rest}>
      <Icon name={icon} size={iconSize ?? (size === 46 ? 18 : 16)} />
    </button>
  );
}

/** Asistan öneri çipi. */
export function Chip({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={s.chip} {...rest}>
      <Icon name="link" size={13} />
      {children}
    </button>
  );
}

export function Tag({ tone = 'notr', children }: { tone?: 'notr' | 'vurgu' | 'uyari' | 'koyu'; children: ReactNode }) {
  return <span className={cx(s.tag, s[tone])}>{children}</span>;
}

type Option<T extends string> = { value: T; label: string };

/** Segment seçici: Normal / Tarama, kayıt tarihleri. */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className={s.segmented} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={s.segment} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Panel({ title, subtitle, action, children, className, style }: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <section className={cx(s.panel, className)} style={style}>
      {title && (
        <div className={s.panelHead}>
          <div>
            <h2 className={s.panelTitle}>{title}</h2>
            {subtitle && <p className={s.panelSub}>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function RiskDot({ risk, small }: { risk: Risk | null; small?: boolean }) {
  return <span className={cx(s.dot, small && s.small, risk ? s[risk] : s.kapali)} aria-hidden />;
}

/** Fotoğraf küçük resmi: fotoğraf yoksa yer tutucu ikon (lezyon çizimi yok). */
export function Thumb({ src, size = 40 }: { src?: string; size?: number }) {
  return (
    <span className={s.thumb} style={{ width: size, height: size }}>
      {src ? <img className={s.photo} src={src} alt="" /> : <Icon name="gorsel" size={18} />}
    </span>
  );
}

export function ListRow({ title, subtitle, risk, thumb, current, onClick }: {
  title: string;
  subtitle: string;
  risk: Risk | null;
  thumb?: string;
  current?: boolean;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={s.row} aria-current={current} onClick={onClick}>
      <Thumb src={thumb} />
      <span className={s.rowText}>
        <span className={s.rowTitle}>{title}</span>
        <span className={s.rowSub}>{subtitle}</span>
      </span>
      <RiskDot risk={risk} />
    </button>
  );
}

/** /model gelene kadar sayfa yerine: sunucu açılıyor (503) ya da ulaşılamıyor. useModelInfo yeniden dener. */
export function ModelWaiting({ error }: { error: string | null }) {
  return (
    <main className={s.waiting} role="status">
      <RiskDot risk={error ? 'orta' : null} />
      <p className={s.waitingTitle}>{error ? 'Analiz sunucusu bekleniyor' : 'Yükleniyor…'}</p>
      {/* Mesaj sunucudan: "yükleniyor" ile "yüklenemedi" ayrı (server/main.py NOT_READY). */}
      {error && <p className={s.waitingText}>{error}</p>}
      {error && <p className={s.waitingText}>Sayfa birkaç saniyede bir kendiliğinden yeniden dener.</p>}
    </main>
  );
}

/** "Model hazır" rozeti: GET /health sonucuna göre yeşil / kırmızı nokta. */
export function ModelBadge({ ok, text }: { ok: boolean | null; text: string }) {
  return (
    <span className={s.badge} role="status">
      <RiskDot risk={ok === null ? null : ok ? 'dusuk' : 'yuksek'} />
      {text}
    </span>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className={s.switch}>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={s.switchTrack} />
      <span className={s.switchKnob} />
    </span>
  );
}

/** 0-1 arası değer; ray dolu kısmı CSS değişkeniyle çizilir. */
export function Slider({ value, onChange, label, step = 0.05 }: { value: number; onChange: (v: number) => void; label: string; step?: number }) {
  return (
    <input
      type="range"
      className={s.slider}
      min={0}
      max={1}
      step={step}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ '--dolu': `${value * 100}%` } as React.CSSProperties}
    />
  );
}
