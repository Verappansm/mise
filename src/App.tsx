import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useStore } from './store/store';
import { useAuth } from './sync/auth';
import { syncEnabled } from './sync/supabase';
import { Toaster } from './ui/ui';
import { Landing } from './pages/Landing';
import { Home } from './pages/Home';
import { SignIn } from './pages/SignIn';
import { ProjectShell } from './workspaces/ProjectShell';
import { PublicReview } from './workspaces/Review';
import { DesignSystem } from './pages/DesignSystem';
import { HelpPanel, Tour, useGuideKeys, WelcomePrompt } from './ui/Guide';

function GuideKeys() { useGuideKeys(); return null; }

function ProjectIndex() {
  const { id } = useParams();
  const p = useStore((s) => (id ? s.projects[id] : undefined));
  if (!p) return <Navigate to="/app" replace />;
  // a commercial opens on the A/V script; everything else on the story
  return <Navigate to={`/p/${p.id}/${p.kind === 'commercial' ? 'script' : 'story'}`} replace />;
}

/** With Supabase on, the studio needs a signed-in user. Without it, everything runs locally. */
function Studio({ children }: { children: ReactNode }) {
  const user = useAuth((s) => s.user);
  const ready = useStore((s) => s.ready);
  const loc = useLocation();
  if (syncEnabled && !user) return <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (!ready) return <div className="muted" style={{ padding: 40 }}>Opening your projects…</div>;
  return <>{children}</>;
}

/** Review links work for anyone: the owner sees their own copy, others the shared one. */
function ReviewGate() {
  const user = useAuth((s) => s.user);
  const ready = useStore((s) => s.ready);
  if ((!syncEnabled || user) && !ready) return null;
  return <PublicReview />;
}

export function App() {
  const authReady = useAuth((s) => s.ready);
  const user = useAuth((s) => s.user);
  const load = useStore((s) => s.load);
  useEffect(() => { useAuth.getState().init(); }, []);
  useEffect(() => { if (authReady && (!syncEnabled || user)) load(user?.id ?? null); }, [authReady, user?.id, load]);
  if (!authReady) return null;
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/system" element={<DesignSystem />} />
        <Route path="/app" element={<Studio><Home /></Studio>} />
        <Route path="/p/:id" element={<Studio><ProjectIndex /></Studio>} />
        <Route path="/p/:id/:ws" element={<Studio><ProjectShell /></Studio>} />
        <Route path="/p/:id/:ws/:sub" element={<Studio><ProjectShell /></Studio>} />
        <Route path="/r/:id" element={<ReviewGate />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
      <Tour />
      <HelpPanel />
      <WelcomePrompt />
      <GuideKeys />
    </BrowserRouter>
  );
}
