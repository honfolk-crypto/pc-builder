import { useRef, useState, type FormEvent } from 'react';
import { useDialog } from '../lib/useDialog';
import { api, type User } from '../api';

const USERNAME_PATTERN = '[A-Za-z0-9_\\-]{3,20}';

export function AuthDialog({ onDone, onClose }: { onDone: (u: User) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptConduct, setAcceptConduct] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const register = mode === 'register';
  const mismatch = register && confirm.length > 0 && confirm !== password;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (register && password !== confirm) { setError('The passwords do not match'); return; }
    setBusy(true);
    setError(null);
    try {
      onDone(await (register
        ? api.register({ username: username.trim(), email, password, confirmPassword: confirm, acceptTerms, acceptConduct })
        : api.login(email, password)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const boxRef = useRef<HTMLFormElement>(null);
  useDialog(boxRef, onClose);

  // The rules open in a new tab so a half-filled form isn't lost.
  const doc = (to: string, text: string) => <a href={to} target="_blank" rel="noopener">{text}</a>;

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form ref={boxRef} className="box narrow auth" role="dialog" aria-modal="true" onSubmit={submit} aria-label={register ? 'Create account' : 'Log in'}>
        <div className="mh"><h2 style={{ margin: 0 }}>{register ? 'Create account' : 'Log in'}</h2><button type="button" className="ghost icon" onClick={onClose} aria-label="Close" title="Close"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button></div>
        {register && (
          <>
            <label htmlFor="un">Username <span className="hint">(shown on builds and reviews you share)</span></label>
            <input id="un" type="text" autoFocus required minLength={3} maxLength={20} pattern={USERNAME_PATTERN} title="3 to 20 letters, numbers, _ or -" autoComplete="username" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
          </>
        )}
        <label htmlFor="em">Email</label>
        <input id="em" type="email" autoFocus={!register} required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="pw">Password {register && <span className="hint">(8+ characters)</span>}</label>
        <input id="pw" type="password" required minLength={register ? 8 : 1} autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        {register && (
          <>
            <label htmlFor="pw2">Confirm password</label>
            <input id="pw2" type="password" required autoComplete="new-password" aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'pw2-err' : undefined} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            {mismatch && <div id="pw2-err" className="chk bad">The passwords do not match</div>}
            <div className="agree">
              <label className="tick"><input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} /> <span>I'm 13 or older, I agree to the {doc('/terms', 'Terms of Service')}, and I've read the {doc('/privacy', 'Privacy Policy')}</span></label>
              <label className="tick"><input type="checkbox" required checked={acceptConduct} onChange={(e) => setAcceptConduct(e.target.checked)} /> <span>I'll follow the {doc('/conduct', 'Code of Conduct')}</span></label>
            </div>
          </>
        )}
        {error && <div className="chk bad" role="alert">{error}</div>}
        <div className="row" style={{ marginTop: 14 }}>
          <button className="pri" disabled={busy || mismatch || (register && !(acceptTerms && acceptConduct))}>{register ? 'Create account' : 'Log in'}</button>
          <button type="button" onClick={() => { setMode(register ? 'login' : 'register'); setError(null); }}>
            {register ? 'Have an account?' : 'Need an account?'}
          </button>
        </div>
      </form>
    </div>
  );
}
