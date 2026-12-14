// ============================================
// Footer — one discreet line, on every page
// © year · Contact
// ============================================

import React from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { getTranslation } from '../../locales/translations';
import '../../styles/Footer.css';

// Public contact address (REACT_APP_CONTACT_EMAIL can override it)
const CONTACT_EMAIL = process.env.REACT_APP_CONTACT_EMAIL || 'ubuntuhubservice@gmail.com';

const Footer = () => {
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);

  return (
    <footer className="footer">
      {/* Signature motif: the only decorative element shared by every page */}
      <div className="motif-band" aria-hidden="true" />
      <div className="footer-inner">
        <span>© {new Date().getFullYear()} UbuntuHub</span>
        <nav className="footer-links" aria-label="Footer">
          <a href={`mailto:${CONTACT_EMAIL}`}>{t('footer.contact')}</a>
        </nav>
      </div>
    </footer>
  );
};

export default Footer;
