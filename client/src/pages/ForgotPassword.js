// ============================================
// ForgotPassword — ask for a one-time link to choose a new password
// The confirmation is the same whether or not the address exists,
// so the page never reveals who has an account.
// ============================================

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { getTranslation } from '../locales/translations';
import authService from '../services/authService';
import usePageMeta from '../hooks/usePageMeta';
import '../styles/Auth.css';

const ForgotPassword = () => {
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  usePageMeta({ title: t('passwordReset.forgotTitle'), noIndex: true });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    setError('');
    try {
      await authService.forgotPassword(email.trim(), language);
      setSent(true);
    } catch (err) {
      // Rate limit or validation: the server message is already in Italian;
      // otherwise a generic localised message.
      setError(err.status === 429 || err.status === 400 ? err.message : t('passwordReset.error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h1>{t('passwordReset.forgotTitle')}</h1>
          <p>{t('passwordReset.forgotSubtitle')}</p>
        </div>

        {sent ? (
          <div className="success-message" role="status">{t('passwordReset.sent')}</div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div className="error-message" role="alert">{error}</div>}
            <div className="form-group">
              <label htmlFor="email">{t('login.emailLabel')}</label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('login.emailPlaceholder')}
                autoComplete="email"
                required
              />
            </div>
            <button type="submit" className="auth-button" disabled={sending}>
              {sending ? t('passwordReset.sending') : t('passwordReset.sendLink')}
            </button>
            <p className="auth-legal">{t('passwordReset.googleHint')}</p>
          </form>
        )}

        <div className="auth-switch">
          <p><Link to="/login">{t('passwordReset.backToLogin')}</Link></p>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
