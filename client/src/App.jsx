import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import OfflineBanner from './components/ui/OfflineBanner';

// Each page is loaded only when it is opened, so the landing page stays fast.
const Landing = lazy(() => import('./pages/Landing'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const SharePage = lazy(() => import('./pages/SharePage'));
const PublicCollection = lazy(() => import('./pages/PublicCollection'));
const Explore = lazy(() => import('./pages/Explore'));
const Admin = lazy(() => import('./pages/Admin'));
const DemoStart = lazy(() => import('./pages/DemoStart'));

/** Only allow redirects inside this site (blocks "next=//evil.com"). */
const safeNext = (value) => (value && value.startsWith('/') && !value.startsWith('//') ? value : '/app');

function RequireAuth({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user) return children;
  // remember where the user was going (e.g. a shared link) and come back after login
  const next = encodeURIComponent(location.pathname + location.search);
  return <Navigate to={`/login?next=${next}`} replace />;
}

function GuestOnly({ children }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return user ? <Navigate to={safeNext(params.get('next'))} replace /> : children;
}

export default function App() {
  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
          <Route path="/signup" element={<GuestOnly><AuthPage mode="signup" /></GuestOnly>} />
          <Route path="/forgot" element={<GuestOnly><AuthPage mode="forgot" /></GuestOnly>} />
          <Route path="/app/*" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="/share" element={<RequireAuth><SharePage /></RequireAuth>} />
          <Route path="/c/:slug" element={<PublicCollection />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/demo" element={<DemoStart />} />
          <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
