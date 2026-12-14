import { useRef, useState } from 'react';
import { useDialog } from '../lib/useDialog';
import type { User } from '../api';
import { LoginForm, RegisterForm } from './AuthForms';

/**
 * Log in or sign up without leaving the page, for when someone is part-way through something (sharing a build,
 * adding a case, writing a review). The header's "Log in" goes to the full /login page instead.
 */
export function AuthDialog({ onDone, onClose }: { onDone: (u: User) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const register = mode === 'register';
  const boxRef = useRef<HTMLDivElement>(null);
  useDialog(boxRef, onClose);
  const swap = <button type="button" onClick={() => setMode(register ? 'login' : 'register')}>{register ? 'Have an account? Log in' : 'Register'}</button>;

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className="box narrow" role="dialog" aria-modal="true" aria-label={register ? 'Create account' : 'Log in'}>
        <div className="mh"><h2 style={{ margin: 0 }}>{register ? 'Create account' : 'Log in'}</h2><button type="button" className="ghost icon" onClick={onClose} aria-label="Close" title="Close"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button></div>
        {/* The forgot-password page opens in a new tab here, so whatever the person was doing stays put. */}
        {register ? <RegisterForm key="r" onDone={onDone} buttons={swap} /> : <LoginForm key="l" onDone={onDone} buttons={swap} newTabLinks />}
      </div>
    </div>
  );
}
