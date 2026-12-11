import { useEffect, useState, type FormEvent } from 'react';
import { api, type User } from '../api';

export function AuthDialog({ onDone, onClose }: { onDone: (u: User) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await (mode === 'login' ? api.login : api.register)(email, password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="box narrow" role="dialog" aria-modal="true" onSubmit={submit} aria-label={mode === 'login' ? 'Log in' : 'Create account'}>
        <div className="mh"><h2 style={{ margin: 0 }}>{mode === 'login' ? 'Log in' : 'Create account'}</h2><button type="button" className="ghost icon" onClick={onClose} aria-label="Close" title="Close"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button></div>
        <label htmlFor="em">Email</label>
        <input id="em" type="email" autoFocus required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="pw">Password {mode === 'register' && <span className="hint">(8+ characters)</span>}</label>
        <input id="pw" type="password" required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <div className="chk bad" role="alert">{error}</div>}
        <div className="row" style={{ marginTop: 14 }}>
          <button className="pri" disabled={busy}>{mode === 'login' ? 'Log in' : 'Create account'}</button>
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
            {mode === 'login' ? 'Need an account?' : 'Have an account?'}
          </button>
        </div>
      </form>
    </div>
  );
}
