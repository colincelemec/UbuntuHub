// ============================================
// ServerWakeBanner — shown when the API is slow to answer
// (free hosting: the server sleeps after 15 minutes without visits and
// needs up to a minute to wake up). Driven by the "api:slow" event
// emitted in services/api.js.
// ============================================

import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { getTranslation } from '../../locales/translations';
import '../../styles/ServerWakeBanner.css';

const ServerWakeBanner = () => {
  const { language } = useLanguage();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const onSlow = (e) => setSlow(Boolean(e.detail));
    window.addEventListener('api:slow', onSlow);
    return () => window.removeEventListener('api:slow', onSlow);
  }, []);

  if (!slow) return null;

  return (
    <div className="wake-banner" role="status" aria-live="polite">
      <span className="wake-banner__spinner" aria-hidden="true" />
      <span>{getTranslation('common.serverWaking', language)}</span>
    </div>
  );
};

export default ServerWakeBanner;
