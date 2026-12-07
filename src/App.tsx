import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { SquarePage } from './pages/SquarePage';
import { PlazaPage } from './pages/PlazaPage';
import { NfcRedirectPage } from './pages/NfcRedirectPage';
import { NfcActivatePage } from './pages/NfcActivatePage';
import { DollProfilePage } from './pages/DollProfilePage';
import { DollChatPage } from './pages/DollChatPage';
import { CreatePage } from './pages/CreatePage';
import { ProcessingPage } from './pages/ProcessingPage';
import { CardDetailPage } from './pages/CardDetailPage';
import { MyPage } from './pages/MyPage';
import { DevAdminPage } from './pages/DevAdminPage';
import { PickupDeskPage } from './pages/PickupDeskPage';
import { installMobileLongPressFeedback } from './lib/longPress';

export default function App() {
  useEffect(() => {
    return installMobileLongPressFeedback();
  }, []);

  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<SquarePage />} />
          <Route path="/square" element={<Navigate to="/" replace />} />
          <Route path="/gallery" element={<Navigate to="/me" replace />} />
          <Route path="/plaza" element={<PlazaPage />} />
          <Route path="/nfc/:alias" element={<NfcRedirectPage />} />
          <Route path="/activate/:alias" element={<NfcActivatePage />} />
          <Route path="/d/:dollId" element={<DollProfilePage />} />
          <Route path="/d/:dollId/chat" element={<DollChatPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/create/processing" element={<ProcessingPage />} />
          <Route path="/card/:cardId" element={<CardDetailPage />} />
          <Route path="/works" element={<Navigate to="/me" replace />} />
          <Route path="/me" element={<MyPage />} />
          <Route path="/dev" element={<DevAdminPage />} />
          <Route path="/pickup" element={<PickupDeskPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
