// Giriş ekranı (Figma 17:1247). Kullanıcı kararı: DEMO girişi, gerçek kimlik doğrulama yok.
// E-posta ve şifre alanları tasarımda kaldığı için görünür ama isteğe bağlı; değerleri hiçbir yere gönderilmez.

import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import { Button } from '../components/ui';
import { startDemoSession } from '../demo';
import light1 from '../assets/icons/yumusak-isik-1.svg';
import light2 from '../assets/icons/yumusak-isik-2.svg';
import s from './Giris.module.css';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'ozellik-siniflar', title: '7 lezyon sınıfı', text: 'Melanomdan nevüse, her sınıf için olasılık' },
  { icon: 'ozellik-gradcam', title: 'Grad-CAM odak haritası', text: 'Modelin baktığı bölgeyi gösterir' },
  { icon: 'ozellik-asistan', title: 'Sonuç asistanı', text: 'Sonucu açıklar, teşhis koymaz' },
];

export default function Giris({ onLogin }: { onLogin: () => void }) {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const enter = (e: FormEvent) => {
    e.preventDefault(); // form gönderilmez; alanların değeri okunmaz bile
    startDemoSession();
    onLogin();
    navigate('/analiz');
  };

  return (
    <div className={s.page}>
      <section className={s.scene} aria-label="Uygulama tanıtımı">
        <img className={s.light1} src={light1} alt="" />
        <img className={s.light2} src={light2} alt="" />
        <div className={s.logo}>
          <Icon name="logo" size={30} />
          Derma Analiz
        </div>
        <div className={s.text}>
          <span className={s.label}>Karar destek prototipi</span>
          <h1 className={s.title}>
            Cilt lezyonu analizi,
            <br />
            karar destek asistanıyla.
          </h1>
          <p className={s.lead}>
            Dermoskopi görüntüsünü yükleyin; model 7 sınıfın olasılıklarını, risk düzeyini ve odak haritasını gösterir.
            Son karar her zaman hekimindir.
          </p>
          <div className={s.features}>
            {FEATURES.map((f) => (
              <div key={f.title} className={s.feature}>
                <span className={s.featureIcon}>
                  <Icon name={f.icon} size={18} />
                </span>
                <p className={s.featureTitle}>{f.title}</p>
                <p className={s.featureText}>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className={s.formArea}>
        <form className={s.form} onSubmit={enter}>
          <div>
            <h2 className={s.formTitle}>Tekrar hoş geldiniz</h2>
            <p className={s.formSub}>Bu bir demo: alanları doldurmadan devam edebilirsiniz.</p>
          </div>
          <div className={s.fields}>
            <label className={s.field}>
              <span className={s.fieldLabel}>
                E-posta <span className={s.optional}>(isteğe bağlı)</span>
              </span>
              <span className={s.input}>
                <Icon name="mail" size={18} />
                <input type="email" name="email" placeholder="ad.soyad@klinik.com" autoComplete="off" />
              </span>
            </label>
            <label className={s.field}>
              <span className={s.fieldLabel}>
                Şifre <span className={s.optional}>(isteğe bağlı)</span>
              </span>
              <span className={s.input}>
                <Icon name="lock" size={18} />
                <input type={showPassword ? 'text' : 'password'} name="password" placeholder="••••••••••" autoComplete="off" />
                <button type="button" aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'} onClick={() => setShowPassword((v) => !v)}>
                  <Icon name="eye" size={18} />
                </button>
              </span>
            </label>
          </div>
          <Button type="submit" large block>
            Demo girişi
          </Button>
          <p className={s.note}>
            <Icon name="lock-kucuk" size={15} />
            Demo: gerçek hesap yok, veriler yalnızca bu tarayıcıda
          </p>
        </form>
      </div>
    </div>
  );
}
