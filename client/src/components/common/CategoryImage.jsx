// ============================================
// CategoryImage — the 3D illustration of a category
// Falls back to the SVG icon when the image is missing or fails to load.
// ============================================

import React from 'react';
import SafeImage from './SafeImage';
import Icon from './Icon';
import { categoryFor } from '../../utils/categories';

const CategoryImage = ({ slug, size = 32, className = '' }) => {
  const cat = categoryFor(slug);
  return (
    <SafeImage
      src={cat.image}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`cat-img ${className}`}
      style={{ width: size, height: size, objectFit: 'contain' }}
      fallback={<Icon name={cat.icon} size={Math.round(size * 0.6)} className={className} />}
    />
  );
};

export default CategoryImage;
