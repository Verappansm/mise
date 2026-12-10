import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useStore } from './store/store';
import { Toaster } from './ui/ui';
import { Landing } from './pages/Landing';
import { Home } from './pages/Home';
import { ProjectShell } from './workspaces/ProjectShell';
import { PublicReview } from './workspaces/Review';
import { DesignSystem } from './pages/DesignSystem';

function ProjectIndex() {
  const { id } = useParams();
  const p = useStore((s) => (id ? s.projects[id] : undefined));
  if (!p) return <Navigate to="/app" replace />;
  // project type only changes the default: a commercial opens on the A/V script, a feature on the beat board
  return <Navigate to={`/p/${p.id}/${p.kind === 'commercial' ? 'script' : 'story'}`} replace />;
}

export function App() {
  const ready = useStore((s) => s.ready);
  const load = useStore((s) => s.load);
  useEffect(() => { load(); }, [load]);
  if (!ready) return null;
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/system" element={<DesignSystem />} />
        <Route path="/app" element={<Home />} />
        <Route path="/p/:id" element={<ProjectIndex />} />
        <Route path="/p/:id/:ws" element={<ProjectShell />} />
        <Route path="/p/:id/:ws/:sub" element={<ProjectShell />} />
        <Route path="/r/:id" element={<PublicReview />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  );
}
