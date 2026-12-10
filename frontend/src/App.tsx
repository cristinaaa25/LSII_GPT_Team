import React from 'react';
import './App.css';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import VideoCatalog from './pages/videos/VideoCatalog';
import VideoDetailPage from './pages/videos/VideoDetailPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import Header from './components/layout/Header';
import SearchPage from './pages/videos/SearchPage';
import UploadPage from './pages/videos/UploadPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import ProfilePage from './pages/profile/ProfilePage';
import PublicProfilePage from './pages/profile/PublicProfilePage';
import AnalyticsPage from './pages/analytics/AnalyticsPage';
import SubscriptionsPage from './pages/subscriptions/SubscriptionsPage';
import HistoryPage from './pages/playlists/HistoryPage';
import PlaylistsPage from './pages/playlists/PlaylistsPage';
import LikedVideosPage from './pages/playlists/LikedVideosPage';
import PlaylistDetailPage from './pages/playlists/PlaylistDetailPage';
import AuthCallbackPage from './pages/auth/AuthCallbackPage';
import NotFoundPage from './pages/NotFoundPage';
import ScrollToTop from './components/layout/ScrollToTop';
import { AuthProvider } from './context/AuthProvider';
import { ThemeProvider } from './context/ThemeProvider';
import { ToastProvider } from './context/ToastProvider';

interface AppProps {
  router?: 'browser' | 'none';
}

export const AppContent: React.FC = () => {
  const { t } = useTranslation();
  const location = useLocation();

  return (
    <div className="App">
      <ScrollToTop />
      <a href="#main-content" className="skip-link">
        {t('app.skipToContent')}
      </a>
      <Header />
      <main id="main-content" className="container py-4" tabIndex={-1}>
        {/* key: each new page fades in (disabled with prefers-reduced-motion in theme.css) */}
        <div key={location.pathname} className="pt-page">
          <Routes>
            <Route path="/" element={<VideoCatalog />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/videos/:id" element={<VideoDetailPage />} />
            <Route
              path="/upload"
              element={
                <ProtectedRoute>
                  <UploadPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <AnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subscriptions"
              element={
                <ProtectedRoute>
                  <SubscriptionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/history"
              element={
                <ProtectedRoute>
                  <HistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playlists"
              element={
                <ProtectedRoute>
                  <PlaylistsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playlists/liked"
              element={
                <ProtectedRoute>
                  <LikedVideosPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playlists/:id"
              element={
                <ProtectedRoute>
                  <PlaylistDetailPage />
                </ProtectedRoute>
              }
            />
            <Route path="/users/:username" element={<PublicProfilePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </main>
    </div>
  );
};

export const App: React.FC<AppProps> = ({ router = 'browser' }) => {
  const content = (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );

  if (router === 'none') {
    return content;
  }

  return <BrowserRouter>{content}</BrowserRouter>;
};

export default App;
