// ============================================
// ResetPassword — choose a new password from the emailed link
// The token travels in the URL (?token=…); it is valid one hour, once.
// ============================================

import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { getTranslation } from '../locales/translations';
import authService from '../services/authService';
import PasswordInput from '../components/common/PasswordInput';
import usePageMeta from '../hooks/usePageMeta';
import '../styles/Auth.css';

// Same rules as the server: 8+ characters, a letter and a number
const isStrong = (p) => p.length >= 8 && /\d/.test(p) && /[a-zA-Z]/.test(p);

const ResetPassword = () => {
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tokenLooksValid = /^[a-f0-9]{64}$/.test(token);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [linkInvalid, setLinkInvalid] = useState(!tokenLooksValid);

  usePageMeta({ title: t('passwordReset.resetTitle'), noIndex: true });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isStrong(password)) { setError(t('passwordReset.tooWeak')); return; }
    if (password !== confirm) { setError(t('passwordReset.mismatch')); return; }

    setSaving(true);
    try {
      await authService.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      if (err.status === 400 && /link/i.test(err.message || '')) setLinkInvalid(true);
      else setError(err.message || t('passwordReset.error'));
    } finally {
      setSaving(false);
    }
  };

  const showPw = getTranslation('common.showPassword', language);
  const hidePw = getTranslation('common.hidePassword', language);

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h1>{t('passwordReset.resetTitle')}</h1>
          {!done && !linkInvalid && <p>{t('passwordReset.resetSubtitle')}</p>}
        </div>

        {linkInvalid ? (
          <>
            <div className="error-message" role="alert">{t('passwordReset.invalidLink')}</div>
            <Link to="/forgot-password" className="auth-button" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
              {t('passwordReset.requestNew')}
            </Link>
          </>
        ) : done ? (
          <>
            <div className="success-message" role="status">{t('passwordReset.done')}</div>
            <Link to="/login" className="auth-button" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
              {t('passwordReset.goToLogin')}
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div className="error-message" role="alert">{error}</div>}
            <div className="form-group">
              <label htmlFor="new-password">{t('passwordReset.newPassword')}</label>
              <PasswordInput
                id="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                showLabel={showPw}
                hideLabel={hidePw}
              />
            </div>
            <div className="form-group">
              <label htmlFor="confirm-password">{t('passwordReset.confirmPassword')}</label>
              <PasswordInput
                id="confirm-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                showLabel={showPw}
                hideLabel={hidePw}
              />
            </div>
            <button type="submit" className="auth-button" disabled={saving}>
              {saving ? t('passwordReset.saving') : t('passwordReset.save')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
