import React, { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthLayout, MainLayout } from '@/layouts';
import { ConfirmHost, ErrorBoundary, Loader } from '@/components/ui';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import useAuthStore from '@/store/useAuthStore';

// Route-level code splitting: each page (and the animation library used by
// the intro) is only downloaded when it is visited.
const Landing = lazy(() => import('@/pages/Landing'));
const Login = lazy(() => import('@/pages/Login'));
const Register = lazy(() => import('@/pages/Register'));
const Home = lazy(() => import('@/pages/Home'));
const TalkView = lazy(() => import('@/pages/TalkView'));
const Explore = lazy(() => import('@/pages/Explore'));
const Debates = lazy(() => import('@/pages/Debates'));
const DebateView = lazy(() => import('@/pages/DebateView'));
const Messages = lazy(() => import('@/pages/Messages'));
const Notifications = lazy(() => import('@/pages/Notifications'));
const Profile = lazy(() => import('@/pages/Profile'));
const Settings = lazy(() => import('@/pages/Settings'));
const NotFound = lazy(() => import('@/pages/NotFound'));

// Signed-in visitors go straight to the debates. Everyone else gets the
// landing page at once, without waiting for the server to answer.
const RootRoute = () => {
  const status = useAuthStore((s) => s.status);
  const mayHaveSession = useAuthStore((s) => s.mayHaveSession);
  if (status === 'authenticated') return <Navigate to="/debates" replace />;
  if (status === 'checking' && mayHaveSession) return <Loader label="Restoring your session" />;
  return <Landing />;
};

const toastOptions = {
  duration: 3200,
  style: {
    pointerEvents: 'none', // a message never blocks the control underneath it
    background: 'var(--color-text)',
    color: 'var(--color-background)',
    borderRadius: 'var(--radius-control)',
    boxShadow: 'var(--shadow-float)',
    fontSize: '15px',
    fontWeight: 500,
    padding: '10px 14px',
    maxWidth: '420px',
  },
  success: { iconTheme: { primary: 'var(--color-sage)', secondary: 'var(--color-text)' } },
  error: { iconTheme: { primary: 'var(--color-background)', secondary: 'var(--color-text)' }, duration: 5000 },
};

function App() {
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const clearSession = useAuthStore((s) => s.clearSession);
  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 768px)');

  useEffect(() => {
    checkAuth();
    // Fired by the API client when a refresh fails: clear local state only,
    // never call the server again (that previously caused a logout loop).
    const onUnauthorized = () => clearSession();
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, [checkAuth, clearSession]);

  return (
    <>
      <Toaster
        position={isDesktop ? 'bottom-right' : 'bottom-center'}
        toastOptions={toastOptions}
        containerStyle={{ bottom: isDesktop ? 24 : 84 }}
      />
      <ConfirmHost />
      <ErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<Loader />}>
          <Routes>
            <Route path="/" element={<RootRoute />} />
            <Route path="/welcome" element={<Landing />} />

            <Route element={<AuthLayout />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>

            <Route element={<MainLayout />}>
              <Route path="/home" element={<Home />} />
              <Route path="/talks/:talkId" element={<TalkView />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/debates" element={<Debates />} />
              <Route path="/debates/:id" element={<DebateView />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/profile/:username" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </>
  );
}

export default App;
