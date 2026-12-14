import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type SignUpResult, type User } from './api';
import { LoginForm, RegisterForm } from './components/AuthForms';
import { SiteHeader } from './components/SiteHeader';

/** Only send people back to a page on this site after logging in. */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

export function AccountPage({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    document.title = `${title} · Pick Me Mate`;
    return () => { document.title = 'Pick Me Mate'; };
  }, [title]);
  return (
    <>
      <SiteHeader hideLogin />
      <main className="page account-page">
        <section className={`card account-card${wide ? ' wide' : ''}`}>
          <h2>{title}</h2>
          {children}
        </section>
      </main>
    </>
  );
}

/** /login: the sign-in page, with "Forgot password?" and a Register button. */
export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const nextQs = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <AccountPage title="Log in">
      <LoginForm onDone={() => navigate(next, { replace: true })} />
      <div className="account-alt">
        <span>New to Pick Me Mate?</span>
        <Link className="btn" to={`/register${nextQs}`}>Register</Link>
      </div>
    </AccountPage>
  );
}

/** /register: the sign-up page. When the site sends email, it ends on "check your inbox". */
export function RegisterPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const nextQs = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
  const [done, setDone] = useState<SignUpResult | null>(null);
  const onDone = (u: SignUpResult) => {
    if (u.verificationSent) setDone(u);
    else navigate(next, { replace: true });
  };
  if (done) {
    return (
      <AccountPage title="Check your email">
        <p>Welcome, <b>{done.username}</b>. We sent a link to <b>{done.email}</b> to confirm it's yours. It works for 2 days.</p>
        <p className="hint">You're already logged in and can build and save straight away. Sharing builds in the gallery and reviewing parts open up once you've confirmed. If it doesn't arrive, check your spam folder; you can ask for another from the builder.</p>
        <div className="row auth-actions"><Link className="btn pri" to={next}>Start building</Link></div>
      </AccountPage>
    );
  }
  return (
    <AccountPage title="Create account">
      <RegisterForm onDone={onDone} />
      <div className="account-alt">
        <span>Already have an account?</span>
        <Link className="btn" to={`/login${nextQs}`}>Log in</Link>
      </div>
    </AccountPage>
  );
}

/** /forgot-password: ask for a reset link by email. */
export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.authConfig().then((c) => setEnabled(c.emailEnabled), () => setEnabled(true)); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AccountPage title="Check your email">
        <p>If there's an account for <b>{email}</b>, we've sent it a link to choose a new password. The link works for 1 hour.</p>
        <p className="hint">Nothing there after a few minutes? Check your spam folder, or make sure it's the address you signed up with.</p>
        <div className="row auth-actions"><Link className="btn" to="/login">Back to log in</Link></div>
      </AccountPage>
    );
  }
  return (
    <AccountPage title="Forgot your password?">
      {enabled === false ? (
        <div className="chk bad" role="alert">Password reset emails aren't set up on this site yet. Ask the person who runs Pick Me Mate to reset it for you.</div>
      ) : (
        <form className="auth" onSubmit={submit}>
          <p className="hint" style={{ marginTop: 0 }}>Type the email you signed up with and we'll send you a link to choose a new password.</p>
          <label htmlFor="fp-em">Email</label>
          <input id="fp-em" type="email" autoFocus required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <div className="chk bad" role="alert">{error}</div>}
          <div className="row auth-actions"><button className="pri" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></div>
        </form>
      )}
      <div className="account-alt">
        <Link to="/login">Back to log in</Link>
        <Link className="btn" to="/register">Register</Link>
      </div>
    </AccountPage>
  );
}

/** /reset-password?token=…: the page the reset email links to. */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError('The passwords do not match'); return; }
    setBusy(true);
    setError(null);
    try {
      await api.resetPassword(token, password, confirm);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AccountPage title="Password changed">
        <p className="chk ok">Your new password is saved and you're logged in.</p>
        <div className="row auth-actions"><button className="pri" onClick={() => navigate('/', { replace: true })}>Go to the builder</button></div>
      </AccountPage>
    );
  }
  if (!token) {
    return (
      <AccountPage title="Choose a new password">
        <div className="chk bad" role="alert">This link is missing its code. Open the link from the email again, or ask for a new one.</div>
        <div className="row auth-actions"><Link className="btn pri" to="/forgot-password">Ask for a new link</Link></div>
      </AccountPage>
    );
  }
  return (
    <AccountPage title="Choose a new password">
      <form className="auth" onSubmit={submit}>
        <label htmlFor="rp-pw">New password <span className="hint">(8+ characters)</span></label>
        <input id="rp-pw" type="password" autoFocus required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <label htmlFor="rp-pw2">Confirm new password</label>
        <input id="rp-pw2" type="password" required autoComplete="new-password" aria-invalid={mismatch || undefined} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {mismatch && <div className="chk bad">The passwords do not match</div>}
        {error && (
          <div className="chk bad" role="alert">
            {error} {/expired|used/i.test(error) && <Link to="/forgot-password">Ask for a new link</Link>}
          </div>
        )}
        <div className="row auth-actions"><button className="pri" disabled={busy || mismatch}>{busy ? 'Saving…' : 'Save new password'}</button></div>
      </form>
    </AccountPage>
  );
}

/** /verify-email?token=…: the page the confirm-your-email link opens. It confirms straight away. */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(token ? null : 'This link is missing its code. Open the link from the email again.');
  const started = useRef(false);
  useEffect(() => {
    // Once only, even when React runs effects twice in development: the token can be used a single time.
    if (!token || started.current) return;
    started.current = true;
    api.verifyEmail(token).then(setUser, (err) => setError(err instanceof Error ? err.message : 'Something went wrong'));
  }, [token]);

  return (
    <AccountPage title={user ? 'Email confirmed' : error ? "Couldn't confirm your email" : 'Confirming your email…'}>
      {user && (
        <>
          <p className="chk ok">Thanks, <b>{user.username ?? user.email}</b>. Your email is confirmed and you're logged in.</p>
          <p className="hint">You can now share builds in the gallery and review parts.</p>
          <div className="row auth-actions"><Link className="btn pri" to="/">Go to the builder</Link><Link className="btn" to="/builds">See the gallery</Link></div>
        </>
      )}
      {error && (
        <>
          <div className="chk bad" role="alert">{error}</div>
          <p className="hint">Log in and use "Send the link again" on the builder to get a fresh link.</p>
          <div className="row auth-actions"><Link className="btn pri" to="/login">Log in</Link></div>
        </>
      )}
      {!user && !error && <p className="hint">One moment.</p>}
    </AccountPage>
  );
}
