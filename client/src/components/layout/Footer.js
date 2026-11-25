// ============================================
// Footer — one discreet line, on every page
// © year · Privacy · Terms of use · Contact
// The legal links must be reachable from anywhere, signed in or not.
// ============================================

import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { getTranslation } from '../../locales/translations';
import '../../styles/Footer.css';

// Public contact address, set in client/.env (REACT_APP_CONTACT_EMAIL).
// Without it the "Contact" link is simply not shown: no invented address.
const CONTACT_EMAIL = process.env.REACT_APP_CONTACT_EMAIL || '';

const Footer = () => {
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);

  return (
    <footer className="footer">
      <div className="footer-inner">
        <span>© {new Date().getFullYear()} UbuntuHub</span>
        <nav className="footer-links" aria-label="Footer">
          <Link to="/privacy">{t('footer.privacy')}</Link>
          <Link to="/termini">{t('footer.terms')}</Link>
          {CONTACT_EMAIL && (
            <a href={`mailto:${CONTACT_EMAIL}`}>{t('footer.contact')}</a>
          )}
        </nav>
      </div>
    </footer>
  );
};

export default Footer;
