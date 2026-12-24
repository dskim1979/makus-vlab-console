import { OpenSourceNote } from '../components/OpenSource';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { nextApi } from '../api/next';
import { api, isMock } from '../api/client';
import { BRAND } from '../brand';
import { useBranding, useSupportUrl } from '../branding';
import { BrandMark, BrandName } from '../components/Brand';
import { CompanyNotice } from '../components/CompanyNotice';
import { Icon } from '../components/Icon';
import { LangSwitch } from '../components/LangSwitch';
import { ChangePassword } from '../components/MyAccountDialog';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/messages';
import { useAuth } from './AuthContext';
import { SetupPage } from './SetupPage';

const ERRORS: Record<string, MessageKey> = {
  invalid: 'login.errInvalid',
  locked: 'login.errLocked',
  network: 'login.errNetwork',
};

export function LoginPage() {
  const { t, pick } = useI18n();
  const { b: brand } = useBranding();
  const support = useSupportUrl();
  const { status, signedIn, expired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // "/" is only the default landing page, so admins still go to the admin console.
  const from = (location.state as { from?: string } | null)?.from;
  const next = from && from !== '/' ? from : undefined;

  const [username, setUsername] = useState('');
  const [signupOpen, setSignupOpen] = useState(false);
  useEffect(() => { nextApi.signupConfig().then((c) => setSignupOpen(c.enabled)); }, []);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [totp, setTotp] = useState('');
  const [step, setStep] = useState<'password' | 'totp' | 'change'>('password');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unauth = status && !status.authenticated ? status : null;
  const firstStart = unauth?.initialized === false;

  async function submit(e: FormEvent) {
    e.preventDefault();
    await signIn(password);
  }

  async function signIn(pw: string) {
    setBusy(true);
    setError(null);
    const r = await api.login(username.trim(), pw, { remember, totp: step === 'totp' ? totp : undefined });
    setBusy(false);
    if (r.kind === 'ok' && r.mustChange) {
      setStep('change');   // the session is there, but an admin asked for a new password first
    } else if (r.kind === 'ok') {
      signedIn(r.user);
      // the page before a sign-out may be an admin's: someone else signing in here starts at home
      const admin = r.user.role === 'admin';
      navigate(next && (admin || !next.startsWith('/admin')) ? next : admin ? '/admin' : '/', { replace: true });
    } else if (r.kind === 'second_factor') {
      if (!r.methods.includes('totp')) { setError(t('login.errWebauthn')); return; }
      setStep('totp');
    } else {
      // on the code step the engine answers a wrong code with the same 401 as a wrong password
      setError(step === 'totp' && r.reason === 'invalid' ? t('login.errCode')
        : ERRORS[r.reason] ? t(ERRORS[r.reason]) : (r.message ?? t('login.errInvalid')));
    }
  }

  if (firstStart) return <SetupPage />;
  const b = brand;

  return (
    <div className="login-page">
      <div className="login-top">
        <a className="login-top-link" href={support} target="_blank" rel="noopener noreferrer"><Icon name="support" size={16} />{t('sup.remote')}</a>
        <LangSwitch />
      </div>

      <main className="login-card">
        <div className="login-brand">
          <BrandMark size={44} />
          <div>
            <h1><BrandName /></h1>
            <p className="muted">{b.loginTagline || pick(BRAND.tagline)}</p>
          </div>
        </div>

        {isMock && <div className="alert info">{t(import.meta.env.VITE_DEMO === '1' ? 'login.demo' : 'login.mock')}</div>}
        {expired && <div className="alert info small" role="status">{t('login.expired')}</div>}

        {step === 'change' ? (
          <div className="form">
            <h2>{t('login.title')}</h2>
            <div className="alert info small">{t('login.mustChange')}</div>
            {/* the engine ends every session on a change, so sign in again with the new one */}
            <ChangePassword current={password} onChanged={(np) => { setPassword(np); setTotp(''); setStep('password'); void signIn(np); }} />
            {error && <div className="alert error" role="alert">{error}</div>}
          </div>
        ) : (
        <form onSubmit={submit} className="form">
          <h2>{t('login.title')}</h2>
          {step === 'password' ? (
            <>
              <label>
                <span>{t('login.username')}</span>
                <input autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </label>
              <label>
                <span>{t('login.password')}</span>
                <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </label>
              <label className="check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span>{t('login.remember')}</span>
              </label>
            </>
          ) : (
            <label>
              <span>{t('login.totp')}</span>
              <input autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
                value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} required />
              <small className="muted">{t('login.totpHint')}</small>
            </label>
          )}

          {error && <div className="alert error" role="alert">{error}</div>}

          <button type="submit" className="btn primary block" disabled={busy}>
            {step === 'password' ? t('login.submit') : t('login.verify')}
          </button>
          {step === 'totp' && (
            <button type="button" className="btn-ghost block" onClick={() => { setStep('password'); setTotp(''); setError(null); }}>
              {t('login.back')}
            </button>
          )}

          {unauth?.oidc_enabled && step === 'password' && (
            <a className="btn block" href={`/api/auth/oidc/authorize?redirect_after=${encodeURIComponent(next ?? '/')}`}>
              {unauth.oidc_button_text || t('login.sso')}
            </a>
          )}
          {unauth?.ldap_enabled && <p className="muted small">{t('login.ldapOn')}</p>}
          {step === 'password' && (
            <p className="muted small login-forgot"><Link to="/forgot-password">{pick({ ko: '비밀번호를 잊었나요?', en: 'Forgot your password?' })}</Link></p>
          )}
          {signupOpen && step === 'password' && (
            <p className="muted small login-signup">{pick({ ko: '계정이 없나요?', en: 'No account?' })} <Link to="/signup">{pick({ ko: '가입 신청', en: 'Ask for one' })}</Link></p>
          )}
        </form>
        )}
      </main>

      <footer className="login-foot">
        <OpenSourceNote />
        <CompanyNotice />
      </footer>
    </div>
  );
}
