import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { startDemoSession } from '../demo';

// Geçici: adım 3b'de Figma 17:1247'ye göre tasarlanacak.
export default function Giris({ onLogin }: { onLogin: () => void }) {
  const navigate = useNavigate();
  const enter = () => {
    startDemoSession();
    onLogin();
    navigate('/analiz');
  };
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <Button large onClick={enter}>Demo girişi</Button>
    </div>
  );
}
