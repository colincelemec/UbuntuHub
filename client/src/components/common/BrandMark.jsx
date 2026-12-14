// ============================================
// UbuntuHub symbol: a map pin carrying two zigzag lines
// (amber over terracotta), the brand's signature motif.
// Source files: brand/logo/symbol.svg and symbol-reverse.svg
// ============================================

import React from 'react';

const ZIG = (y) => `M17 ${y}L22 ${y - 6} 27 ${y} 32 ${y - 6} 37 ${y} 42 ${y - 6} 47 ${y}`;

const BrandMark = ({ size = 36, reverse = false, className = '' }) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 64 64"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M32 3C18.7 3 8 13.4 8 26.3 8 43.5 32 61 32 61S56 43.5 56 26.3C56 13.4 45.3 3 32 3z"
      fill={reverse ? '#f7f1ea' : 'var(--color-ink, #1d130b)'}
    />
    <path d={ZIG(28)} fill="none" stroke="#e0932f" strokeWidth="4" strokeMiterlimit="10" />
    <path d={ZIG(37)} fill="none" stroke="#b4552d" strokeWidth="4" strokeMiterlimit="10" />
  </svg>
);

export default BrandMark;
