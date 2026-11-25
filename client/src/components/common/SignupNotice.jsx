// ============================================
// SignupNotice — the line that links Terms and Privacy at sign-up
// Shown wherever an account can be created (form and Google button).
// ============================================

import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { getTranslation } from '../../locales/translations';

const SignupNotice = () => {
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);
  return (
    <p className="auth-legal">
      {t('legal.signupNotice')}{' '}
      <Link to="/termini" target="_blank">{t('legal.termsLink')}</Link>{' '}
      {t('legal.signupNoticeAnd')}{language === 'it' ? '' : ' '}
      <Link to="/privacy" target="_blank">{t('legal.privacyLink')}</Link>.
    </p>
  );
};

export default SignupNotice;
