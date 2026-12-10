import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../sync/auth';
import { supabase } from '../sync/supabase';
import { useSpace } from '../ui/theme';
import { Icon, Wordmark } from '../ui/ui';

export function SignIn() {
  useSpace('home');
  const user = useAuth((s) => s.user);
  const [params] = useSearchParams();
  const next = params.get('next') || '/app';
  const [mode, setMode] = useState<'in' | 'up' | 'link'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);

  if (!supabase) return <Navigate to="/app" replace />;
  if (user) return <Navigate to={next} replace />;

  const sb = supabase;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const redirect = `${location.origin}${next}`;
    try {
      if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { full_name: name.trim() }, emailRedirectTo: redirect } });
        if (error) throw error;
        if (!data.session) setMsg({ tone: 'ok', text: `Check ${email} for a link to confirm your account, then sign in.` });
      } else {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setMsg({ tone: 'ok', text: `We sent a sign-in link to ${email}. Open it on this device.` });
      }
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Something went wrong. Try again.' });
    } finally { setBusy(false); }
  };

  return (
    <div className="row" style={{ minHeight: '100%', alignItems: 'stretch', flexWrap: 'wrap' }}>
      <div className="col" style={{ flex: '1 1 460px', padding: '40px 6vw', justifyContent: 'center' }}>
        <Link to="/" style={{ marginBottom: 60 }}><Wordmark size={26} /></Link>
        <h1 className="serif" style={{ fontSize: 52, fontWeight: 400, margin: '0 0 10px', lineHeight: 1.05 }}>{mode === 'up' ? 'Make an account' : 'Welcome back'}</h1>
        <p className="ink2" style={{ fontSize: 17, margin: '0 0 30px' }}>{mode === 'up' ? 'Your projects are saved to your account and on this computer.' : 'Sign in to open your projects.'}</p>
        <form onSubmit={submit} className="col" style={{ gap: 14, maxWidth: 420 }}>
          {mode === 'up' && <label><div className="muted" style={{ fontSize: 13.5, marginBottom: 4 }}>Your name</div><input className="input" style={{ height: 44 }} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>}
          <label><div className="muted" style={{ fontSize: 13.5, marginBottom: 4 }}>Email</div><input className="input" style={{ height: 44 }} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
          {mode !== 'link' && <label><div className="muted" style={{ fontSize: 13.5, marginBottom: 4 }}>Password</div><input className="input" style={{ height: 44 }} type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required /></label>}
          {msg && <div className="row" style={{ gap: 8, color: msg.tone === 'error' ? 'var(--error)' : 'var(--success)', alignItems: 'flex-start' }}><Icon name={msg.tone === 'error' ? 'flag' : 'check'} size={16} style={{ marginTop: 2 }} />{msg.text}</div>}
          <button className="btn primary" style={{ height: 46, justifyContent: 'center', fontSize: 16 }} disabled={busy}>{busy ? 'One moment…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Email me a sign-in link'}</button>
        </form>
        <div className="col" style={{ gap: 8, marginTop: 24, fontSize: 15 }}>
          {mode !== 'in' && <button className="btn ghost" style={{ justifyContent: 'flex-start', padding: 0 }} onClick={() => { setMode('in'); setMsg(null); }}>Have an account? <b className="velvet">&nbsp;Sign in</b></button>}
          {mode !== 'up' && <button className="btn ghost" style={{ justifyContent: 'flex-start', padding: 0 }} onClick={() => { setMode('up'); setMsg(null); }}>New here? <b className="velvet">&nbsp;Make an account</b></button>}
          {mode !== 'link' && <button className="btn ghost" style={{ justifyContent: 'flex-start', padding: 0 }} onClick={() => { setMode('link'); setMsg(null); }}>Sign in with an email link instead</button>}
        </div>
      </div>
      <div className="hide-sm" style={{ flex: '1 1 460px', background: 'var(--sunk)', display: 'grid', placeItems: 'center', padding: 50 }}>
        <div className="mono" style={{ background: '#fff', color: '#1C1A17', padding: '50px 46px', width: 'min(460px, 100%)', fontSize: 14, lineHeight: 1.4, boxShadow: '0 12px 40px rgba(28,26,23,.14)' }}>
          <b>FADE IN:</b><br /><br /><b>INT. YOUR ROOM - NIGHT</b><br /><br />A blank page. A blinking cursor. The idea you've been carrying for months.<br /><br /><div style={{ paddingLeft: '14ch' }}>YOU</div><div style={{ paddingLeft: '7ch' }}>Okay. Let's start.</div>
        </div>
      </div>
    </div>
  );
}
