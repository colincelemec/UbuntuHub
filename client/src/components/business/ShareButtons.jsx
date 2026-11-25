// ============================================
// ShareButtons — one "Share" button for a business listing
// On phones it opens the system share sheet (navigator.share).
// Elsewhere it opens a small menu: WhatsApp, email, copy link.
// One button instead of four keeps the page header readable.
// ============================================

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { getTranslation } from '../../locales/translations';
import { useToast } from '../../contexts/ToastContext';
import Icon from '../common/Icon';
import './ShareButtons.css';

const ShareButtons = ({ business, className = '' }) => {
  const { language } = useLanguage();
  const t = useCallback(
    (key) => getTranslation(`app.businessDetail.${key}`, language),
    [language]
  );
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const url = typeof window !== 'undefined' ? window.location.href : '';
  const title = business?.name || 'UbuntuHub';
  const text = `${t('shareText')} ${title}`;
  const canShareNatively = typeof navigator !== 'undefined' && !!navigator.share;

  // Close the menu on an outside click or with Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onShareClick = async () => {
    if (canShareNatively) {
      try {
        await navigator.share({ title, text, url });
      } catch {
        /* the user cancelled: nothing to do */
      }
      return;
    }
    setOpen(o => !o);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('linkCopied'));
    } catch {
      // Browser without clipboard access: fall back to manual selection
      window.prompt(t('copyLink'), url);
    }
    setOpen(false);
  };

  return (
    <div className={`sb ${className}`} ref={rootRef}>
      <button
        type="button"
        className="sb-trigger"
        onClick={onShareClick}
        aria-haspopup={canShareNatively ? undefined : 'menu'}
        aria-expanded={canShareNatively ? undefined : open}
      >
        <Icon name="send" size={15} /> {t('share')}
      </button>

      {open && (
        <div className="sb-menu" role="menu">
          <a
            role="menuitem"
            className="sb-item"
            href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <Icon name="chat" size={15} /> WhatsApp
          </a>
          <a
            role="menuitem"
            className="sb-item"
            href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n${url}`)}`}
            onClick={() => setOpen(false)}
          >
            <Icon name="mail" size={15} /> Email
          </a>
          <button role="menuitem" type="button" className="sb-item" onClick={copyLink}>
            <Icon name="grid" size={15} /> {t('copyLink')}
          </button>
        </div>
      )}
    </div>
  );
};

export default ShareButtons;
