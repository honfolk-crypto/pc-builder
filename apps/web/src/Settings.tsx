import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AccountPage } from './Account';
import { api, type User } from './api';
import { VerifyEmailNotice } from './components/AuthForms';

const USERNAME_PATTERN = '[A-Za-z0-9_\\-]{3,20}';

/** One small form on the settings page with its own busy flag, error and "Saved" note. */
function useForm() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setDone(await fn());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const notes = (
    <>
      {error && <div className="chk bad" role="alert">{error}</div>}
      {done && <div className="chk ok" role="status">{done}</div>}
    </>
  );
  return { busy, run, setError, notes };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function UsernameForm({ user, onSaved }: { user: User; onSaved: (u: User) => void }) {
  const [username, setUsername] = useState(user.username ?? '');
  const { busy, run, notes } = useForm();
  const unchanged = username.trim() === (user.username ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      onSaved(await api.updateAccount(username.trim()));
      return 'Username saved.';
    });
  };
  return (
    <form className="auth" onSubmit={submit} aria-label="Username">
      <label htmlFor="st-un">Username <span className="hint">(shown on builds and reviews you share)</span></label>
      <input id="st-un" type="text" required minLength={3} maxLength={20} pattern={USERNAME_PATTERN} title="3 to 20 letters, numbers, _ or -" autoComplete="username" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
      {notes}
      <div className="row auth-actions"><button className="pri" disabled={busy || unchanged}>{busy ? 'Saving…' : 'Save username'}</button></div>
    </form>
  );
}

function EmailForm({ user, emailEnabled, onSaved }: { user: User; emailEnabled: boolean; onSaved: (u: User) => void }) {
  const [email, setEmail] = useState(user.email);
  const [current, setCurrent] = useState('');
  const { busy, run, notes } = useForm();
  const unchanged = email.trim().toLowerCase() === user.email;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api.changeEmail(email, current);
      onSaved(r);
      setEmail(r.email);
      setCurrent('');
      return r.verificationSent ? `Email changed. We sent a link to ${r.email} to confirm it.` : 'Email changed.';
    });
  };
  return (
    <form className="auth" onSubmit={submit} aria-label="Email">
      <div className="settings-status">
        <span>Current email: <b>{user.email}</b></span>
        {emailEnabled && (user.emailVerified === false ? <span className="tag bad">Not confirmed</span> : <span className="tag ok">Confirmed</span>)}
      </div>
      <VerifyEmailNotice user={user} emailEnabled={emailEnabled} className="settings-note" />
      <label htmlFor="st-em">New email {emailEnabled && <span className="hint">(we'll send a link to confirm it)</span>}</label>
      <input id="st-em" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {!unchanged && (
        <>
          <label htmlFor="st-em-pw">Current password</label>
          <input id="st-em-pw" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </>
      )}
      {notes}
      <div className="row auth-actions"><button className="pri" disabled={busy || unchanged}>{busy ? 'Saving…' : 'Change email'}</button></div>
    </form>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, run, setError, notes } = useForm();
  const mismatch = confirm.length > 0 && confirm !== password;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError('The passwords do not match'); return; }
    void run(async () => {
      await api.changePassword(current, password, confirm);
      setCurrent(''); setPassword(''); setConfirm('');
      return 'Password changed.';
    });
  };
  return (
    <form className="auth" onSubmit={submit} aria-label="Password">
      <div className="pw-label">
        <label htmlFor="st-pw0">Current password</label>
        <Link to="/forgot-password">Forgot it?</Link>
      </div>
      <input id="st-pw0" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <label htmlFor="st-pw1">New password <span className="hint">(8+ characters)</span></label>
      <input id="st-pw1" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <label htmlFor="st-pw2">Confirm new password</label>
      <input id="st-pw2" type="password" required autoComplete="new-password" aria-invalid={mismatch || undefined} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {mismatch && <div className="chk bad">The passwords do not match</div>}
      {notes}
      <div className="row auth-actions"><button className="pri" disabled={busy || mismatch}>{busy ? 'Saving…' : 'Change password'}</button></div>
    </form>
  );
}

/** /account: change your username, email and password. Sends logged-out visitors to log in first. */
export function SettingsPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.me().then(
      (r) => {
        if (!r.user) navigate('/login?next=%2Faccount', { replace: true });
        else { setUser(r.user); setEmailEnabled(!!r.emailEnabled); }
      },
      (err) => setError(err instanceof Error ? err.message : 'Something went wrong'),
    );
  }, [navigate]);

  const logout = async () => {
    await api.logout().catch(() => {});
    navigate('/', { replace: true });
  };

  return (
    <AccountPage title="Account settings" wide>
      {error && <div className="chk bad" role="alert">{error}</div>}
      {!user && !error && <p className="hint">Loading…</p>}
      {user && (
        <>
          <Section title="Profile"><UsernameForm user={user} onSaved={setUser} /></Section>
          <Section title="Email"><EmailForm user={user} emailEnabled={emailEnabled} onSaved={setUser} /></Section>
          <Section title="Password"><PasswordForm /></Section>
          <div className="account-alt">
            <Link to="/">Back to the builder</Link>
            <button type="button" onClick={logout}>Log out</button>
          </div>
        </>
      )}
    </AccountPage>
  );
}
