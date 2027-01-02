import React, { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthLayout, MainLayout } from '@/layouts';
import { ConfirmHost, ConnectionBanner, ErrorBoundary, Loader } from '@/components/ui';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import useAuthStore from '@/store/useAuthStore';

// Route-level code splitting: a page's code is downloaded when it is visited,
// or shortly before (see usePagePreload).
const load = {
  landing: () => import('@/pages/Landing'),
  login: () => import('@/pages/Login'),
  register: () => import('@/pages/Register'),
  home: () => import('@/pages/Home'),
  talk: () => import('@/pages/TalkView'),
  explore: () => import('@/pages/Explore'),
  debates: () => import('@/pages/Debates'),
  debate: () => import('@/pages/DebateView'),
  complaints: () => import('@/pages/Complaints'),
  complaint: () => import('@/pages/ComplaintView'),
  complaintReview: () => import('@/pages/ComplaintReview'),
  messages: () => import('@/pages/Messages'),
  notifications: () => import('@/pages/Notifications'),
  profile: () => import('@/pages/Profile'),
  settings: () => import('@/pages/Settings'),
  notFound: () => import('@/pages/NotFound'),
};
const Landing = lazy(load.landing);
const Login = lazy(load.login);
const Register = lazy(load.register);
const Home = lazy(load.home);
const TalkView = lazy(load.talk);
const Explore = lazy(load.explore);
const Debates = lazy(load.debates);
const DebateView = lazy(load.debate);
const Complaints = lazy(load.complaints);
const ComplaintView = lazy(load.complaint);
const ComplaintReview = lazy(load.complaintReview);
const Messages = lazy(load.messages);
const Notifications = lazy(load.notifications);
const Profile = lazy(load.profile);
const Settings = lazy(load.settings);
const NotFound = lazy(load.notFound);

const NEXT_PAGES = {
  authenticated: ['debates', 'home', 'complaints', 'messages', 'debate', 'explore', 'complaint', 'notifications', 'profile', 'talk', 'settings'],
  guest: ['login', 'register', 'debates'],
};

const whenIdle = window.requestIdleCallback
  ? (run) => window.requestIdleCallback(run, { timeout: 3000 })
  : (run) => setTimeout(run, 400);

// Once the first page has settled, the code for the other pages is fetched in
// the background, so that opening them does not start with a download.
const usePagePreload = (status) => {
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    let cancelled = false;
    const queue = [...(NEXT_PAGES[status] || [])];
    const next = () => {
      const page = queue.shift();
      if (!page || cancelled) return;
      load[page]().catch(() => {}).then(() => whenIdle(next));
    };
    const timer = setTimeout(() => whenIdle(next), 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [status]);
};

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
  const status = useAuthStore((s) => s.status);
  const clearSession = useAuthStore((s) => s.clearSession);
  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 768px)');

  usePagePreload(status);

  useEffect(() => {
    // Fired by the API client when a refresh fails: clear local state only,
    // never call the server again (that previously caused a logout loop).
    const onUnauthorized = () => clearSession();
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, [clearSession]);

  return (
    <>
      <Toaster
        position={isDesktop ? 'bottom-right' : 'bottom-center'}
        toastOptions={toastOptions}
        containerStyle={{ bottom: isDesktop && location.pathname !== '/messages' ? 24 : 84 }} // clear of the tab bar and the message box
      />
      <ConnectionBanner />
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
              <Route path="/complaints" element={<Complaints />} />
              <Route path="/complaints/review" element={<ComplaintReview />} />
              <Route path="/complaints/:id" element={<ComplaintView />} />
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
