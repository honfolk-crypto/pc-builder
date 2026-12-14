import { useState, type FormEvent, type ReactNode } from 'react';
import { api, type SignUpResult, type User } from '../api';

const USERNAME_PATTERN = '[A-Za-z0-9_\\-]{3,20}';

/** Runs a form's request with the busy flag and error message every auth form needs. */
function useSubmit() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  return { error, setError, busy, run };
}

/** Email and password, a "Forgot password?" link beside the password label, then whatever buttons the caller adds. */
export function LoginForm({ onDone, buttons, autoFocus = true, newTabLinks = false }: { onDone: (u: User) => void; buttons?: ReactNode; autoFocus?: boolean; newTabLinks?: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { error, busy, run } = useSubmit();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => onDone(await api.login(email, password)));
  };
  return (
    <form className="auth" onSubmit={submit} aria-label="Log in">
      <label htmlFor="li-em">Email</label>
      <input id="li-em" type="email" autoFocus={autoFocus} required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="pw-label">
        <label htmlFor="li-pw">Password</label>
        <a href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ''}`} {...(newTabLinks ? { target: '_blank', rel: 'noopener' } : {})}>Forgot password?</a>
      </div>
      <input id="li-pw" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <div className="chk bad" role="alert">{error}</div>}
      <div className="row auth-actions">
        <button className="pri" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        {buttons}
      </div>
    </form>
  );
}

/** The sign-up form: username, email, password twice, and agreement to the site rules. */
export function RegisterForm({ onDone, buttons, autoFocus = true }: { onDone: (u: SignUpResult) => void; buttons?: ReactNode; autoFocus?: boolean }) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptConduct, setAcceptConduct] = useState(false);
  const { error, setError, busy, run } = useSubmit();
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError('The passwords do not match'); return; }
    void run(async () => onDone(await api.register({ username: username.trim(), email, password, confirmPassword: confirm, acceptTerms, acceptConduct })));
  };

  // The rules open in a new tab so a half-filled form isn't lost.
  const doc = (to: string, text: string) => <a href={to} target="_blank" rel="noopener">{text}</a>;

  return (
    <form className="auth" onSubmit={submit} aria-label="Create account">
      <label htmlFor="rg-un">Username <span className="hint">(shown on builds and reviews you share)</span></label>
      <input id="rg-un" type="text" autoFocus={autoFocus} required minLength={3} maxLength={20} pattern={USERNAME_PATTERN} title="3 to 20 letters, numbers, _ or -" autoComplete="username" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
      <label htmlFor="rg-em">Email <span className="hint">(we'll send a link to confirm it)</span></label>
      <input id="rg-em" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="rg-pw">Password <span className="hint">(8+ characters)</span></label>
      <input id="rg-pw" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <label htmlFor="rg-pw2">Confirm password</label>
      <input id="rg-pw2" type="password" required autoComplete="new-password" aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'rg-pw2-err' : undefined} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {mismatch && <div id="rg-pw2-err" className="chk bad">The passwords do not match</div>}
      <div className="agree">
        <label className="tick"><input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} /> <span>I'm 13 or older, I agree to the {doc('/terms', 'Terms of Service')}, and I've read the {doc('/privacy', 'Privacy Policy')}</span></label>
        <label className="tick"><input type="checkbox" required checked={acceptConduct} onChange={(e) => setAcceptConduct(e.target.checked)} /> <span>I'll follow the {doc('/conduct', 'Code of Conduct')}</span></label>
      </div>
      {error && <div className="chk bad" role="alert">{error}</div>}
      <div className="row auth-actions">
        <button className="pri" disabled={busy || mismatch || !(acceptTerms && acceptConduct)}>{busy ? 'Creating account…' : 'Create account'}</button>
        {buttons}
      </div>
    </form>
  );
}

/**
 * "Confirm your email" notice for a signed-in person who hasn't followed the link yet, with a button to send it
 * again. Shows nothing once confirmed, or when the site can't send email.
 */
export function VerifyEmailNotice({ user, emailEnabled, className = 'banner' }: { user: User | null; emailEnabled: boolean; className?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  if (!user || !emailEnabled || user.emailVerified !== false) return null;
  const resend = async () => {
    setState('sending');
    setError(null);
    try {
      await api.resendVerification();
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setState('idle');
    }
  };
  return (
    <div className={`${className} verify-note`} role="status">
      <span>
        <b>Confirm your email.</b> We sent a link to <b>{user.email}</b>. Until you follow it you can build and save, but not share builds in the gallery or review parts.
      </span>
      {state === 'sent' ? (
        <span className="chk ok">Sent. Check your inbox and spam folder.</span>
      ) : (
        <button type="button" onClick={resend} disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send the link again'}</button>
      )}
      {error && <span className="chk bad">{error}</span>}
    </div>
  );
}
