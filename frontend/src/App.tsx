import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { isDemoSession } from './demo';
import Giris from './pages/Giris';
import YeniAnaliz from './pages/YeniAnaliz';
import HastaKayitlari from './pages/HastaKayitlari';
import Ayarlar from './pages/Ayarlar';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(isDemoSession);
  // Demo girişi yapılmadıysa her sayfa giriş ekranına yönlenir.
  const guard = (page: React.ReactNode) => (loggedIn ? page : <Navigate to="/giris" replace />);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/giris" element={<Giris onLogin={() => setLoggedIn(true)} />} />
        <Route path="/analiz" element={guard(<YeniAnaliz />)} />
        <Route path="/kayitlar" element={guard(<HastaKayitlari />)} />
        <Route path="/ayarlar" element={guard(<Ayarlar />)} />
        <Route path="*" element={<Navigate to={loggedIn ? '/analiz' : '/giris'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
