// ============================================
// Categories — one list for the whole interface
// Slugs are identical to the database categories (seed).
//
// `image`: photorealistic product picture (256×256 WebP, transparent
// background) in public/categories/. If the file is missing,
// components fall back to the SVG `icon`.
// ============================================

export const CATEGORIES = [
  { slug: 'all',        labelKey: 'app.activities.catAll',         icon: 'all',        image: '/categories/all.webp' },
  { slug: 'restaurant', labelKey: 'app.activities.catRestaurants', icon: 'ristorante', image: '/categories/restaurant.webp' },
  { slug: 'coiffeur',   labelKey: 'app.activities.catHair',        icon: 'bellezza',   image: '/categories/coiffeur.webp' },
  { slug: 'epicerie',   labelKey: 'app.activities.catGrocery',     icon: 'negozio',    image: '/categories/epicerie.webp' },
  { slug: 'mode',       labelKey: 'app.activities.catFashion',     icon: 'moda',       image: '/categories/mode.webp' },
  { slug: 'beaute',     labelKey: 'app.activities.catBeauty',      icon: 'cosmetici',  image: '/categories/beaute.webp' },
  { slug: 'service',    labelKey: 'app.activities.catServices',    icon: 'servizi',    image: '/categories/service.webp' },
];

// The category entry for a business (falls back to a generic shop)
export const categoryFor = (slug) =>
  CATEGORIES.find(c => c.slug === slug) || { slug, icon: 'store', image: null };
