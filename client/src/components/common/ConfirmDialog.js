// ============================================
// ConfirmDialog — reusable confirmation popup
// Cancel / Confirm, dismissed with Escape or an outside click.
//
// tone="neutral" (default): an ordinary action such as logging out.
//   Dark confirm button, focus on confirm.
// tone="danger": an irreversible action (deleting).
//   Red confirm button, focus on Cancel so Enter never deletes by accident.
// children: optional extra content shown between the message and the buttons.
// ============================================

import React, { useEffect, useRef } from 'react';
import Icon from './Icon';
import '../../styles/ConfirmDialog.css';

const ConfirmDialog = ({
  open,
  title,
  message,
  yesLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  icon,
  tone = 'neutral',
  children,
}) => {
  const yesRef = useRef(null);
  const cancelRef = useRef(null);
  const isDanger = tone === 'danger';
  const iconName = icon || (isDanger ? 'trash' : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    (isDanger ? cancelRef : yesRef).current?.focus();
    // freeze the page scroll behind the popup
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onCancel, isDanger]);

  if (!open) return null;

  return (
    <div className="cdialog-overlay" onClick={onCancel} role="presentation">
      <div
        className={`cdialog ${isDanger ? 'cdialog--danger' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cdialog-title"
        aria-describedby="cdialog-message"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="cdialog__close" onClick={onCancel} aria-label={cancelLabel}>
          <Icon name="close" size={16} />
        </button>

        <div className="cdialog__body">
          {iconName && (
            <span className="cdialog__icon" aria-hidden="true">
              <Icon name={iconName} size={20} />
            </span>
          )}
          <div className="cdialog__text">
            <h3 id="cdialog-title" className="cdialog__title">{title}</h3>
            {message && <p id="cdialog-message" className="cdialog__message">{message}</p>}
          </div>
        </div>

        {children && <div className="cdialog__extra">{children}</div>}

        <div className="cdialog__actions">
          <button ref={cancelRef} type="button" className="cdialog__btn cdialog__btn--cancel" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button ref={yesRef} type="button" className="cdialog__btn cdialog__btn--yes" onClick={onConfirm}>
            {yesLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
