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

  return (
    <div className="landing-page">

      {/* ════════ HERO ════════ */}
      <section className="lp-hero">
        <div className="lp-container">
          <span className="lp-eyebrow">{t('landing.hero.eyebrow')}</span>
          <h1 className="lp-hero__title">{t('landing.hero.title')}</h1>
          <p className="lp-hero__desc">{t('landing.hero.description')}</p>

          {/* Search: the home page's primary action, no account needed */}
          <div className="hero-search-wrap" ref={searchRef}>
            <form className="hero-search" onSubmit={submitSearch} role="search">
              <Icon name="search" size={20} className="hero-search__icon" />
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
            <Link to="/activities" className="lp-link">
              {t('landing.search.browseAll')} <Icon name="arrowR" size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* ════════ BROWSE BY CATEGORY ════════ */}
      <section className="lp-cats-section">
        <div className="lp-container">
          <h2 className="lp-cats__title">{t('landing.categories.title')}</h2>
          <div className="lp-cats">
            {CATEGORIES.filter(c => c.slug !== 'all').map(c => (
              <Link key={c.slug} to={`/activities?category=${c.slug}`} className="lp-cat">
                <span className="lp-cat__img"><CategoryImage slug={c.slug} size={88} /></span>
                <span className="lp-cat__label">{t(c.labelKey)}</span>
                {total !== null && <span className="lp-cat__count">{catCounts[c.slug] || 0}</span>}
              </Link>
            ))}
            <Link to="/activities" className="lp-cat">
              <span className="lp-cat__img"><CategoryImage slug="all" size={88} /></span>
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
            <div className="lp-section__head lp-section__head--row">
              <div>
                <h2 className="lp-title">{t('landing.latest.title')}</h2>
                <p className="lp-subtitle">{t('landing.latest.subtitle')}</p>
              </div>
              <Link to="/activities" className="lp-link">
                {t('landing.latest.seeAll')} <Icon name="arrowR" size={15} />
              </Link>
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

      {/* ════════ PRINCIPLES ════════ */}
      <section className="lp-section lp-section--alt">
        <div className="lp-container">
          <div className="lp-section__head">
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
      <section className="lp-section">
        <div className="lp-container">
          <div className="lp-section__head">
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

      {/* ════════ FINAL CALL TO ACTION ════════ */}
      <section className="lp-cta">
        <div className="lp-container">
          <h2 className="lp-title">{t('landing.finalCta.title')}</h2>
          <p>{t('landing.finalCta.description')}</p>
          {/* Browsing comes first: an account is only needed to contribute. */}
          <div className="lp-cta__buttons">
            <Link to="/activities" className="lp-btn lp-btn--primary">
              {t('landing.finalCta.exploreButton')}
              <Icon name="arrowR" size={16} />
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
