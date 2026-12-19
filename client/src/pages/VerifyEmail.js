// ============================================
// VerifyEmail — confirm the address after registration
// Two ways, from the same email:
//   - the 6-digit code, typed here (auto-submitted at the 6th digit);
//   - the button in the email, which opens /verify-email?token=…
// The address is passed in the router state / sessionStorage, never
// in the URL. The session opens only once the address is confirmed.
// ============================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { getTranslation } from '../locales/translations';
import authService from '../services/authService';
import useAuthStore from '../stores/authStore';
import usePageMeta from '../hooks/usePageMeta';
import OtpInput from '../components/common/OtpInput';
import Icon from '../components/common/Icon';
import '../styles/Auth.css';
import '../styles/VerifyEmail.css';

export const PENDING_EMAIL_KEY = 'ubh_pending_email';
const CODE_LENGTH = 6;
const COOLDOWN_S = 60;

const readPendingEmail = () => {
  try { return sessionStorage.getItem(PENDING_EMAIL_KEY) || ''; } catch { return ''; }
};
const clearPendingEmail = () => {
  try { sessionStorage.removeItem(PENDING_EMAIL_KEY); } catch { /* private mode */ }
};

const VerifyEmail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);
  const verifyEmail = useAuthStore((s) => s.verifyEmail);

  usePageMeta({ title: t('verifyEmail.title'), noIndex: true });

  // Where to go afterwards: internal paths only (no open redirect)
  const rawFrom = location.state?.from;
  const destination = typeof rawFrom === 'string' && /^\/(?![/\\])/.test(rawFrom) ? rawFrom : '/dashboard';

  const knownEmail = location.state?.email || readPendingEmail();
  const [email, setEmail] = useState(knownEmail);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('idle'); // idle | verifying | link | success | done
  const [error, setError] = useState('');
  const [info, setInfo] = useState(location.state?.fromLogin ? t('verifyEmail.fromLogin') : '');
  // A code was just sent by the registration or the sign-in attempt
  const [cooldown, setCooldown] = useState(knownEmail ? COOLDOWN_S : 0);
  const linkHandled = useRef(false);

  // Resend countdown
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  // Server reasons (code) → localised text; otherwise the server message
  // for rate limits and validation, or a generic message
  const errorText = (err) => {
    const key = err?.code ? `verifyEmail.errors.${err.code}` : '';
    const known = key ? getTranslation(key, language) : '';
    if (known && known !== key) {
      return err.code === 'INVALID_CODE' ? `${known} ${err.data?.remaining ?? ''}`.trim() : known;
    }
    if (err?.status === 429 || err?.status === 400) return err.message;
    return t('verifyEmail.errors.generic');
  };

  const succeed = useCallback(() => {
    clearPendingEmail();
    setStatus('success');
    setTimeout(() => navigate(destination, { replace: true }), 1200);
  }, [navigate, destination]);

  // 1. Arrived from the button in the email
  useEffect(() => {
    const token = searchParams.get('token');
    if (!token || linkHandled.current) return;
    linkHandled.current = true;
    setStatus('link');
    // The token must not stay in the address bar or the history
    window.history.replaceState(null, '', '/verify-email');
    verifyEmail({ token, lang: language })
      .then(succeed)
      .catch((err) => {
        setStatus('idle');
        setError(errorText(err));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Code typed on the page
  const submitCode = async (value = code) => {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError(t('register.errors.emailRequired'));
      return;
    }
    if (!/^\d{6}$/.test(value)) {
      setError(t('verifyEmail.errors.incomplete'));
      return;
    }
    setStatus('verifying');
    try {
      await verifyEmail({ email: email.trim(), code: value, lang: language });
      succeed();
    } catch (err) {
      setStatus(err.code === 'ALREADY_VERIFIED' ? 'done' : 'idle');
      setError(errorText(err));
      setCode('');
    }
  };

  const handleCodeChange = (value) => {
    setCode(value);
    if (error) setError('');
    if (value.length === CODE_LENGTH && status === 'idle') submitCode(value);
  };

  const resend = async () => {
    if (cooldown > 0 || !email.trim()) {
      if (!email.trim()) setError(t('register.errors.emailRequired'));
      return;
    }
    setError('');
    try {
      await authService.resendVerification(email.trim(), language);
      try { sessionStorage.setItem(PENDING_EMAIL_KEY, email.trim()); } catch { /* ignore */ }
      setInfo(t('verifyEmail.resent'));
      setCode('');
      setCooldown(COOLDOWN_S);
    } catch (err) {
      setError(errorText(err));
    }
  };

  // ── Screens ──
  if (status === 'link' || status === 'success') {
    return (
      <div className="auth-container">
        <div className="auth-card verify-card" role="status" aria-live="polite">
          <div className={`verify-badge${status === 'success' ? ' verify-badge--ok' : ''}`} aria-hidden="true">
            <Icon name={status === 'success' ? 'check' : 'mail'} size={30} />
          </div>
          <div className="auth-header">
            <h1>{status === 'success' ? t('verifyEmail.success') : t('verifyEmail.checkingLink')}</h1>
          </div>
        </div>
      </div>
    );
  }

  const busy = status === 'verifying';

  return (
    <div className="auth-container">
      <div className="auth-card verify-card">
        <div className="verify-badge" aria-hidden="true"><Icon name="mail" size={30} /></div>
        <div className="auth-header">
          <h1>{t('verifyEmail.title')}</h1>
          {knownEmail ? (
            <p>{t('verifyEmail.sentTo')} <strong className="verify-addr">{knownEmail}</strong></p>
          ) : (
            <p>{t('verifyEmail.sentToUnknown')}</p>
          )}
        </div>

        <form
          className="auth-form"
          onSubmit={(e) => { e.preventDefault(); submitCode(); }}
          noValidate
        >
          {info && <div className="success-message" role="status">{info}</div>}
          {error && <div className="error-message" role="alert">{error}</div>}

          {!knownEmail && (
            <div className="form-group">
              <label htmlFor="verify-email">{t('login.emailLabel')}</label>
              <input
                id="verify-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('login.emailPlaceholder')}
              />
            </div>
          )}

          {status !== 'done' && (
            <>
              <div className="form-group">
                <p id="otp-label" className="verify-label">{t('verifyEmail.codeLabel')}</p>
                <OtpInput
                  labelledBy="otp-label"
                  length={CODE_LENGTH}
                  value={code}
                  onChange={handleCodeChange}
                  disabled={busy}
                  invalid={!!error}
                  label={t('verifyEmail.digit')}
                  autoFocus={!!knownEmail}
                />
                <p className="verify-hint">{t('verifyEmail.hint')}</p>
              </div>

              <button type="submit" className="auth-button" disabled={busy}>
                {busy ? t('verifyEmail.verifying') : t('verifyEmail.verify')}
              </button>

              <p className="verify-resend">
                {t('verifyEmail.noEmail')}{' '}
                {cooldown > 0 ? (
                  <span className="verify-resend__wait">{t('verifyEmail.resendIn')} {cooldown} s</span>
                ) : (
                  <button type="button" className="verify-link" onClick={resend}>
                    {t('verifyEmail.resend')}
                  </button>
                )}
              </p>
            </>
          )}
        </form>

        <div className="auth-switch">
          {status === 'done' ? (
            <p><Link to="/login">{t('verifyEmail.goLogin')}</Link></p>
          ) : (
            <p>{t('verifyEmail.wrongEmail')} <Link to="/register" onClick={clearPendingEmail}>{t('verifyEmail.signUpAgain')}</Link></p>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
