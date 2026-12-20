// ============================================
// LandingPage — the public home page
// Hero with search, the best-rated listings (real data from the API),
// the principles, how it works, and a final call to action.
// Every sentence describes a feature that actually exists.
// ============================================

import React, { useEffect, useState, useRef } from 'react';
import Icon from '../components/common/Icon';
import SafeImage from '../components/common/SafeImage';
import CategoryImage from '../components/common/CategoryImage';
import { CATEGORIES } from '../utils/categories';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { getCategoryLabel } from '../utils/categoryLabel';
import { useLanguage } from '../contexts/LanguageContext';
import { getTranslation } from '../locales/translations';
import usePageMeta from '../hooks/usePageMeta';
import '../styles/LandingPage.css';

const TOP_COUNT = 6;

const Stars = ({ value }) => (
  <span className="lp-stars" aria-label={`${(value || 0).toFixed(1)} / 5`}>
    {[1, 2, 3, 4, 5].map(i => (
      <Icon key={i} name="star" size={13} className={i <= Math.round(value || 0) ? 'on' : 'off'} />
    ))}
  </span>
);

const LandingPage = () => {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const t = (path) => getTranslation(path, language);

  const [query, setQuery] = useState('');

  // ── Suggestions while typing ──
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const [activeSuggest, setActiveSuggest] = useState(-1);
  const searchRef = useRef(null);

  // ── Real content: best-rated listings and the directory size ──
  const [top, setTop] = useState([]);
  const [total, setTotal] = useState(null);
  const [catCounts, setCatCounts] = useState({});
  const [figures, setFigures] = useState(null); // { cities, verified }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // One request: the list is already ordered by rating, so the first
        // ones are the "top rated", and the whole page gives the number of
        // listings per category (shown under each category tile).
        const res = await api.get('/businesses', { page: 1, limit: 100 });
        if (!active) return;
        const list = res.data || [];
        setTop(list.slice(0, TOP_COUNT));
        setTotal(res.pagination?.total ?? null);
        const counts = {};
        list.forEach(b => { const s = b.category?.slug; if (s) counts[s] = (counts[s] || 0) + 1; });
        setCatCounts(counts);
        setFigures({
          cities: new Set(list.map(b => b.city?.slug).filter(Boolean)).size,
          verified: list.filter(b => b.isVerified).length,
        });
      } catch {
        if (active) { setTop([]); setTotal(null); }
      }
    })();
    return () => { active = false; };
  }, []);

  // Suggestions from the very first letter: every business, all
  // categories, whose name STARTS with what was typed (case-insensitive).
  // Deferred: the server is not queried on every keystroke.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/businesses/search', { q, mode: 'prefix' });
        if (active) setSuggestions(res.data || []);
      } catch {
        if (active) setSuggestions([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 250);

    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  // Close on an outside click
  useEffect(() => {
    if (!showSuggest) return;
    const onClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggest(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [showSuggest]);

  const openBusiness = (b) => {
    setShowSuggest(false);
    navigate(`/businesses/${b.slug}`);
  };

  const submitSearch = (e) => {
    e.preventDefault();
    if (activeSuggest >= 0 && suggestions[activeSuggest]) {
      openBusiness(suggestions[activeSuggest]);
      return;
    }
    const q = query.trim();
    setShowSuggest(false);
    navigate(q ? `/activities?q=${encodeURIComponent(q)}` : '/activities');
  };

  // Keyboard navigation inside the list
  const onSearchKeyDown = (e) => {
    if (!showSuggest || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggest(i => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggest(i => Math.max(i - 1, -1));
    } else if (e.key === 'Escape') {
      setShowSuggest(false);
      setActiveSuggest(-1);
    }
  };

  usePageMeta({
    title: t('landing.hero.title'),
    description: t('landing.hero.description'),
  });

  // Trades shown in the photo mosaic (each tile opens its category)
  const mosaic = [
    { photo: 'chef', slug: 'restaurant', label: t('app.activities.catRestaurants') },
    { photo: 'parrucchiera', slug: 'coiffeur', label: t('app.activities.catHair') },
    { photo: 'tessuti-wax', slug: 'mode', label: t('app.activities.catFashion') },
    { photo: 'finestra', slug: null, label: t('landing.mosaic.allTile') },
  ];

  const photo = (name) => ({
    src: `/photos/${name}-1920.webp`,
    srcSet: `/photos/${name}-960.webp 960w, /photos/${name}-1920.webp 1920w`,
  });

  return (
    <div className="landing-page">

      {/* ════════ HERO: full-bleed photo, headline bottom-left ════════ */}
      <section className="lp-hero">
        <img
          className="lp-hero__photo"
          {...photo('epicerie')}
          sizes="100vw"
          alt={t('landing.hero.photoAlt')}
          fetchpriority="high"
        />
        <div className="lp-hero__shade" aria-hidden="true" />
        <div className="lp-container lp-hero__inner">
          <span className="lp-eyebrow lp-eyebrow--light">{t('landing.hero.eyebrow')}</span>
          {/* "La diaspora africana. In tutta Italia." → one sentence per line */}
          <h1 className="lp-hero__title">
            {t('landing.hero.headline').split(/(?<=\.)\s+/).map((line, i) => (
              <span key={i} className="lp-hero__line">{line}</span>
            ))}
          </h1>
          <p className="lp-hero__desc">{t('landing.hero.lead')}</p>

          {/* Search: the home page's primary action, no account needed */}
          <div className="hero-search-wrap" ref={searchRef}>
            <form className="hero-search" onSubmit={submitSearch} role="search">
              <Icon name="search" size={19} className="hero-search__icon" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSuggest(true);
                  setActiveSuggest(-1);
                }}
                onFocus={() => setShowSuggest(true)}
                onKeyDown={onSearchKeyDown}
                placeholder={t('landing.search.placeholder')}
                aria-label={t('landing.search.placeholder')}
                role="combobox"
                aria-expanded={showSuggest && suggestions.length > 0}
                aria-controls="hero-suggest-list"
                aria-autocomplete="list"
              />
              <button type="submit" className="hero-search__btn">
                {t('landing.search.button')}
              </button>
            </form>

            {showSuggest && query.trim().length >= 1 && (
              <div className="hero-suggest" id="hero-suggest-list" role="listbox">
                {searching && suggestions.length === 0 ? (
                  <div className="hero-suggest__msg">{t('landing.search.searching')}</div>
                ) : suggestions.length === 0 ? (
                  <div className="hero-suggest__msg">{t('landing.search.noResult')}</div>
                ) : (
                  <>
                    {suggestions.map((b, i) => (
                      <button
                        type="button"
                        key={b.id}
                        role="option"
                        aria-selected={i === activeSuggest}
                        className={`hero-suggest__item ${i === activeSuggest ? 'is-active' : ''}`}
                        onMouseDown={(e) => { e.preventDefault(); openBusiness(b); }}
                        onMouseEnter={() => setActiveSuggest(i)}
                      >
                        <span className="hero-suggest__icon">
                          <Icon name="store" size={16} />
                        </span>
                        <span className="hero-suggest__text">
                          <strong>{b.name}</strong>
                          <small>
                            {getCategoryLabel(b.category, language)}
                            {b.city?.name ? ` · ${b.city.name}` : ''}
                          </small>
                        </span>
                        <Icon name="arrowR" size={14} className="hero-suggest__go" />
                      </button>
                    ))}
                    <button
                      type="button"
                      className="hero-suggest__all"
                      onMouseDown={(e) => { e.preventDefault(); submitSearch(e); }}
                    >
                      {t('landing.search.seeAllResults')} « {query.trim()} »
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="lp-hero__foot">
            {total !== null && total > 0 && (
              <span className="lp-hero__count">
                <strong>{total}</strong> {t('landing.latest.inCatalog')}
              </span>
            )}
            <Link to="/activities" className="lp-link lp-link--light">
              {t('landing.search.browseAll')} ›
            </Link>
          </div>
        </div>
      </section>

      {/* ════════ BROWSE BY CATEGORY (sand) ════════ */}
      <section className="lp-section lp-section--sand lp-cats-section">
        <div className="lp-container">
          <div className="lp-section__head lp-section__head--center">
            <h2 className="lp-title">{t('landing.categories.title')}</h2>
            <p className="lp-subtitle">{t('landing.categories.subtitle')}</p>
          </div>
          <div className="lp-cats">
            {CATEGORIES.filter(c => c.slug !== 'all').map(c => (
              <Link key={c.slug} to={`/activities?category=${c.slug}`} className="lp-cat">
                <span className="lp-cat__img"><CategoryImage slug={c.slug} size={80} /></span>
                <span className="lp-cat__label">{t(c.labelKey)}</span>
                {total !== null && <span className="lp-cat__count">{catCounts[c.slug] || 0}</span>}
              </Link>
            ))}
            <Link to="/activities" className="lp-cat">
              <span className="lp-cat__img"><CategoryImage slug="all" size={80} /></span>
              <span className="lp-cat__label">{t('app.activities.catAll')}</span>
              {total !== null && <span className="lp-cat__count">{total}</span>}
            </Link>
          </div>
        </div>
      </section>

      {/* ════════ BEST-RATED LISTINGS (real data) ════════ */}
      {top.length > 0 && (
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-section__head lp-section__head--center">
              <h2 className="lp-title">{t('landing.latest.title')}</h2>
              <p className="lp-subtitle">
                {t('landing.latest.subtitle')}{' '}
                <Link to="/activities" className="lp-link">{t('landing.latest.seeAll')} ›</Link>
              </p>
            </div>

            <div className="lp-grid">
              {top.map(b => (
                <Link key={b.id} to={`/businesses/${b.slug}`} className="lp-biz">
                  <div className="lp-biz__media">
                    <SafeImage
                      src={b.coverImage || b.logo}
                      alt=""
                      loading="lazy"
                      fallback={<CategoryImage slug={b.category?.slug} size={110} className="lp-biz__fallback" />}
                    />
                  </div>
                  <div className="lp-biz__body">
                    <h3 className="lp-biz__name">
                      <span>{b.name}</span>
                      {b.isVerified && (
                        <span className="lp-verified" title={t('landing.latest.verified')}>
                          <Icon name="check" size={13} />
                          <span className="sr-only">{t('landing.latest.verified')}</span>
                        </span>
                      )}
                    </h3>
                    <p className="lp-biz__meta">
                      {getCategoryLabel(b.category, language)}
                      {b.city?.name ? ` · ${b.city.name}` : ''}
                    </p>
                    <div className="lp-biz__rating">
                      <Stars value={b.averageRating} />
                      <span>({b.reviewCount || 0})</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ════════ "RUN A BUSINESS?" — photo beside the text (savanna) ════════ */}
      <section className="lp-split">
        <img
          className="lp-split__photo"
          {...photo('caffe')}
          sizes="(max-width: 860px) 100vw, 50vw"
          alt={t('landing.split.photoAlt')}
          loading="lazy"
        />
        <div className="lp-split__text">
          <h2 className="lp-title">{t('landing.split.title')}</h2>
          <p>{t('landing.split.description')}</p>
          <div className="lp-split__actions">
            <Link to="/add-service" className="lp-btn lp-btn--primary">
              {t('landing.finalCta.publishButton')}
            </Link>
            <a href="#come-funziona" className="lp-link lp-link--ink">
              {t('landing.split.howLink')} ›
            </a>
          </div>
        </div>
      </section>

      {/* ════════ PHOTO MOSAIC OF TRADES ════════ */}
      <section className="lp-section">
        <div className="lp-container">
          <div className="lp-section__head lp-section__head--center">
            <h2 className="lp-title">{t('landing.mosaic.title')}</h2>
            <p className="lp-subtitle">{t('landing.mosaic.subtitle')}</p>
          </div>
          <div className="lp-mosaic">
            {mosaic.map(m => (
              <Link
                key={m.photo}
                to={m.slug ? `/activities?category=${m.slug}` : '/activities'}
                className={`lp-tile lp-tile--${m.photo}`}
              >
                <img {...photo(m.photo)} sizes="(max-width: 760px) 100vw, 50vw" alt="" loading="lazy" />
                <span className="lp-tile__label">{m.label} ›</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ════════ PRINCIPLES (sand) ════════ */}
      <section className="lp-section lp-section--sand">
        <div className="lp-container">
          <div className="lp-section__head lp-section__head--center">
            <span className="lp-eyebrow">{t('landing.mission.eyebrow')}</span>
            <h2 className="lp-title">{t('landing.mission.title')}</h2>
          </div>
          <div className="lp-cards">
            {[
              { n: 1, icon: 'pin' },
              { n: 2, icon: 'shield' },
              { n: 3, icon: 'check' },
            ].map(({ n, icon }) => (
              <div className="lp-card" key={n}>
                <span className="lp-card__icon"><Icon name={icon} size={20} /></span>
                <h3>{t(`landing.mission.card${n}.title`)}</h3>
                <p>{t(`landing.mission.card${n}.description`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════ HOW IT WORKS ════════ */}
      <section className="lp-section" id="come-funziona">
        <div className="lp-container">
          <div className="lp-section__head lp-section__head--center">
            <span className="lp-eyebrow">{t('landing.howItWorks.eyebrow')}</span>
            <h2 className="lp-title">{t('landing.howItWorks.title')}</h2>
          </div>
          <ol className="lp-steps">
            {[1, 2, 3].map((n) => (
              <li className="lp-step" key={n}>
                <span className="lp-step__num" aria-hidden="true">{n}</span>
                <h3>{t(`landing.howItWorks.step${n}.title`)}</h3>
                <p>{t(`landing.howItWorks.step${n}.description`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ════════ LIVE FIGURES (ebony) ════════ */}
      {total !== null && total > 0 && (
        <section className="lp-stats">
          <div className="lp-container">
            <h2 className="lp-title">{t('landing.stats.title')}</h2>
            <p className="lp-subtitle">{t('landing.stats.subtitle')}</p>
            <dl className="lp-stats__grid">
              <div><dt>{t('landing.stats.businesses')}</dt><dd>{total}</dd></div>
              {figures && <div><dt>{t('landing.stats.cities')}</dt><dd>{figures.cities}</dd></div>}
              {figures && <div><dt>{t('landing.stats.verified')}</dt><dd>{figures.verified}</dd></div>}
            </dl>
          </div>
        </section>
      )}

      {/* ════════ FINAL CALL TO ACTION ════════ */}
      <section className="lp-cta">
        <div className="lp-container">
          <h2 className="lp-title">{t('landing.finalCta.title')}</h2>
          <p>{t('landing.finalCta.description')}</p>
          {/* Browsing comes first: an account is only needed to contribute. */}
          <div className="lp-cta__buttons">
            <Link to="/activities" className="lp-btn lp-btn--primary">
              {t('landing.finalCta.exploreButton')}
            </Link>
            <Link to="/add-service" className="lp-btn lp-btn--secondary">
              {t('landing.finalCta.publishButton')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
