// ============================================
// OtpInput — one box per digit
// Typing moves to the next box, Backspace goes back, arrows move,
// and pasting "123456" (or "123 456") fills every box at once.
// autocomplete="one-time-code" lets phones offer the code from the email.
// ============================================

import React, { useRef } from 'react';

const OtpInput = ({ length = 6, value, onChange, disabled = false, invalid = false, label = 'Digit', autoFocus = true, labelledBy }) => {
  const refs = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  const focus = (i) => {
    const el = refs.current[Math.max(0, Math.min(length - 1, i))];
    if (el) { el.focus(); el.select(); }
  };

  const setFrom = (start, chars) => {
    const next = digits.slice();
    let i = start;
    for (const ch of chars) {
      if (i >= length) break;
      next[i] = ch;
      i += 1;
    }
    onChange(next.join('').slice(0, length));
    focus(i >= length ? length - 1 : i);
  };

  const handleChange = (i, e) => {
    const only = e.target.value.replace(/\D/g, '');
    if (!only) {
      const next = digits.slice();
      next[i] = '';
      onChange(next.join(''));
      return;
    }
    // Several digits at once (autofill, fast typing): spread them
    setFrom(i, only.split(''));
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      e.preventDefault();
      const next = digits.slice();
      next[i - 1] = '';
      onChange(next.join(''));
      focus(i - 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(i + 1);
    }
  };

  const handlePaste = (i, e) => {
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    setFrom(pasted.length >= length ? 0 : i, pasted.split(''));
  };

  return (
    <div className={`otp${invalid ? ' otp--invalid' : ''}`} role="group" aria-labelledby={labelledBy}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={length}
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`${label} ${i + 1}`}
          aria-invalid={invalid || undefined}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
};

export default OtpInput;
