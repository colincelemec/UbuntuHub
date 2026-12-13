import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import api from '../services/api';
import ShareButtons from '../components/business/ShareButtons';
import useAuthStore from '../stores/authStore';
import { useToast } from '../contexts/ToastContext';
import { useLanguage } from '../contexts/LanguageContext';
import { getTranslation } from '../locales/translations';
import usePageMeta from '../hooks/usePageMeta';
import { getCategoryLabel } from '../utils/categoryLabel';
import Icon from '../components/common/Icon';
import SafeImage from '../components/common/SafeImage';
import ConfirmDialog from '../components/common/ConfirmDialog';
import '../styles/BusinessDetail.css';

// Fix leaflet default marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const StarRating = ({ rating, size = 'sm' }) => (
  <div className="star-row">
    {[1, 2, 3, 4, 5].map(i => (
      <Icon key={i} name="star" size={size === 'lg' ? 20 : 14} className={`star ${i <= Math.round(rating) ? 'filled' : ''} ${size}`} />
    ))}
  </div>
);

// Real buttons: the rating can be chosen with the keyboard and is announced
// by screen readers ("4 / 5", pressed or not).
const StarPicker = ({ value, onChange }) => (
  <div className="star-picker" role="group" aria-label="1–5">
    {[1, 2, 3, 4, 5].map(i => (
      <button
        type="button"
        key={i}
        className={`star-pick ${i <= value ? 'filled' : ''}`}
        onClick={() => onChange(i)}
        aria-label={`${i} / 5`}
        aria-pressed={i === value}
      ><Icon name="star" size={26} /></button>
    ))}
  </div>
);

// Day order; the labels come from the translations
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const BusinessDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuthStore();
  const toast = useToast();
  const { language } = useLanguage();
  const t = useCallback((path) => getTranslation(`app.businessDetail.${path}`, language), [language]);

  const [business, setBusiness] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isFavorite, setIsFavorite] = useState(false);

  // Review form
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  // Inline editing of your own review: `editingId` holds the review being
  // edited, so at most one card is ever in edit mode.
  const [editingId, setEditingId] = useState(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // The review awaiting delete confirmation (null = no dialog open)
  const [reviewToDelete, setReviewToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [activeImage, setActiveImage] = useState(0);

  const fetchBusiness = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/businesses/${slug}`);
      setBusiness(res.data);
    } catch (err) {
      setError(t('notFound'));
    } finally {
      setLoading(false);
    }
  }, [slug, t]);

  const fetchReviews = useCallback(async (businessId) => {
    try {
      const res = await api.get(`/reviews/${businessId}`);
      setReviews(res.data?.reviews || []);
    } catch {
      setReviews([]);
    }
  }, []);

  useEffect(() => {
    fetchBusiness();
  }, [fetchBusiness]);

  useEffect(() => {
    if (business?.id) {
      fetchReviews(business.id);
    }
  }, [business, fetchReviews]);

  // The heart must reflect reality: when signed in, check whether this
  // business is already among the user's favourites.
  useEffect(() => {
    if (!isAuthenticated || !business?.id) { setIsFavorite(false); return; }
    let active = true;
    (async () => {
      try {
        const res = await api.get('/users/favorites');
        const favs = res.data?.favorites || [];
        if (active) setIsFavorite(favs.some(f => (f.businessId || f.business?.id) === business.id));
      } catch {
        /* not blocking: the heart simply stays empty */
      }
    })();
    return () => { active = false; };
  }, [isAuthenticated, business?.id]);

  // The visitor is never kicked off the page: we invite them to sign in
  // while remembering where they were, so they come back here.
  const goToLogin = () => navigate('/login', { state: { from: location.pathname } });

  const handleFavorite = async () => {
    if (!isAuthenticated) {
      toast.info(t('signInToFavorite'));
      return;
    }
    try {
      // The server answers with the new state: trust it rather than guessing
      const res = await api.post(`/businesses/${business.id}/favorite`);
      const nowFavorite = typeof res?.isFavorite === 'boolean' ? res.isFavorite : !isFavorite;
      setIsFavorite(nowFavorite);
      toast.success(nowFavorite ? t('favoriteAdded') : t('favoriteRemoved'));
    } catch (err) {
      toast.error(err.message || t('favoriteError'));
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) { setReviewError(t('signInToReview')); return; }
    if (!reviewComment.trim()) { setReviewError(t('reviewEmpty')); return; }

    setSubmittingReview(true);
    setReviewError('');
    setReviewSuccess('');

    try {
      await api.post('/reviews', {
        businessId: business.id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewSuccess(t('reviewSuccess'));
      setReviewComment('');
      setReviewRating(5);
      setShowReviewForm(false);
      fetchReviews(business.id);
      fetchBusiness();
    } catch (err) {
      // The server's validation messages are in French: in a translated
      // interface we show our own localised message instead.
      const isValidationError = Boolean(err.fieldErrors && Object.keys(err.fieldErrors).length);
      setReviewError(isValidationError ? t('reviewError') : (err.message || t('reviewError')));
    } finally {
      setSubmittingReview(false);
    }
  };

  // ── Editing your own review, in place on its card ──

  const startEdit = (review) => {
    setEditingId(review.id);
    setEditRating(review.rating);
    setEditComment(review.comment || '');
    setEditError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError('');
  };

  const handleUpdateReview = async (e) => {
    e.preventDefault();
    if (!editComment.trim()) { setEditError(t('reviewEmpty')); return; }

    setSavingEdit(true);
    setEditError('');
    try {
      await api.put(`/reviews/${editingId}`, {
        rating: editRating,
        comment: editComment.trim(),
      });
      setEditingId(null);
      toast.success(t('reviewUpdated'));
      // The rating changed, so both the list and the average must be refetched.
      fetchReviews(business.id);
      fetchBusiness();
    } catch (err) {
      setEditError(err.message || t('reviewError'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!reviewToDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/reviews/${reviewToDelete.id}`);
      setReviewToDelete(null);
      toast.success(t('reviewDeleted'));
      fetchReviews(business.id);
      fetchBusiness();
    } catch (err) {
      toast.error(err.message || t('reviewDeleteError'));
      setReviewToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  // Page metadata: the business name in the tab title and when shared
  usePageMeta({
    title: business ? `${business.name}${business.city?.name ? ` — ${business.city.name}` : ''}` : null,
    description: business?.shortDesc || business?.description?.slice(0, 160),
    image: business?.coverImage || business?.logo,
  });

  const userHasReviewed = reviews.some(r => r.user?.id === user?.id);
  const allImages = business ? [business.coverImage, ...(business.images || [])].filter(Boolean) : [];

  if (loading) {
    return (
      <div className="bd-loading">
        <div className="spinner"></div>
        <p>{t('loading')}</p>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="bd-error">
        <p><Icon name="alert" size={18} /> {error || t('notFound')}</p>
        <button onClick={() => navigate('/activities')} className="bd-back-btn">{t('backToDirectory')}</button>
      </div>
    );
  }

  const hasCoords = business.latitude && business.longitude;
  const categoryLabel = getCategoryLabel(business.category, language);
  const reviewCount = business.reviewCount || 0;
  const hasContacts = business.phone || business.email || business.website
    || business.instagram || business.facebook || business.tiktok;
  const hasHours = business.hours && Object.keys(business.hours).length > 0;

  return (
    <div className="bd-page">
      <div className="bd-container">

        {/* ── Back to the catalogue ── */}
        <button onClick={() => navigate('/activities')} className="bd-back-link">
          <Icon name="arrowL" size={14} /> {t('directory')}
        </button>

        {/* ── Photos: shown only when the business has some ── */}
        {allImages.length > 0 && (
          <div className="bd-gallery">
            <div className="bd-gallery__main">
              <SafeImage src={allImages[activeImage]} alt={business.name} fallback={null} />
            </div>
            {allImages.length > 1 && (
              <div className="bd-thumbs">
                {allImages.map((img, i) => (
                  <button
                    type="button"
                    key={i}
                    className={`bd-thumb ${i === activeImage ? 'active' : ''}`}
                    onClick={() => setActiveImage(i)}
                    aria-label={`${i + 1} / ${allImages.length}`}
                  >
                    <img src={img} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Identity: name, badge, one line of key facts ── */}
        <header className="bd-head">
          <SafeImage src={business.logo} alt="" className="bd-logo" fallback={null} />
          <div className="bd-head__text">
            <div className="bd-title-row">
              <h1 className="bd-title">{business.name}</h1>
              {/* Publishing is not verifying: the badge says whether a
                  person on the team has checked the listing. */}
              {business.isVerified ? (
                <span className="bd-badge bd-badge--ok" title={t('verifiedExplain')}>
                  <Icon name="check" size={12} /> {t('verifiedBadge')}
                </span>
              ) : (
                <span className="bd-badge" title={t('notVerifiedExplain')}>
                  {t('notVerifiedBadge')}
                </span>
              )}
            </div>
            <p className="bd-facts">
              <span>{categoryLabel}</span>
              {business.city?.name && <span>{business.city.name}</span>}
              {reviewCount > 0 ? (
                <a href="#recensioni" className="bd-facts__rating">
                  <StarRating rating={business.averageRating || 0} size="sm" />
                  <strong>{(business.averageRating || 0).toFixed(1)}</strong>
                  ({reviewCount} {t(reviewCount === 1 ? 'reviewCountOne' : 'reviewsCount')})
                </a>
              ) : (
                <span className="bd-facts__muted">{t('noRatingYet')}</span>
              )}
            </p>
          </div>
        </header>

        {/* ── Actions: what a visitor actually does ── */}
        <div className="bd-actions">
          {business.phone && (
            <a href={`tel:${business.phone}`} className="bd-btn bd-btn--primary">
              <Icon name="phone" size={15} /> {t('call')}
            </a>
          )}
          {business.whatsapp && (
            <a
              href={`https://wa.me/${business.whatsapp.replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="bd-btn"
            >
              <Icon name="chat" size={15} /> WhatsApp
            </a>
          )}
          {hasCoords && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${business.latitude},${business.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`bd-btn ${!business.phone ? 'bd-btn--primary' : ''}`}
            >
              <Icon name="pin" size={15} /> {t('directions')}
            </a>
          )}
          <ShareButtons business={business} />
          <button
            type="button"
            className={`bd-btn bd-btn--fav ${isFavorite ? 'active' : ''}`}
            onClick={handleFavorite}
            aria-pressed={isFavorite}
            title={isFavorite ? t('removeFavorite') : t('addFavorite')}
          >
            <Icon name="heart" size={15} /> {isFavorite ? t('savedFavorite') : t('saveFavorite')}
          </button>
        </div>

        <div className="bd-grid">
          {/* ════════ MAIN COLUMN ════════ */}
          <div className="bd-main">
            {business.description && (
              <section className="bd-section">
                <h2>{t('about')}</h2>
                <p className="bd-description">{business.description}</p>
              </section>
            )}

            {/* ── Reviews ── */}
            <section className="bd-section" id="recensioni">
              <div className="bd-section__head">
                <h2>{t('tabReviews')} {reviewCount > 0 && <span className="bd-count">({reviewCount})</span>}</h2>
                {isAuthenticated && !userHasReviewed && !showReviewForm && (
                  <button className="bd-btn" onClick={() => setShowReviewForm(true)}>
                    <Icon name="pen" size={14} /> {t('writeReview')}
                  </button>
                )}
              </div>

              {reviewCount > 0 && (
                <div className="bd-reviews-summary">
                  <span className="bd-avg-score">{(business.averageRating || 0).toFixed(1)}</span>
                  <div>
                    <StarRating rating={business.averageRating || 0} size="lg" />
                    <p className="bd-review-total">{reviewCount} {t(reviewCount === 1 ? 'reviewCountOne' : 'reviewsCount')}</p>
                  </div>
                </div>
              )}

              {isAuthenticated && !userHasReviewed && showReviewForm && (
                <form className="bd-review-form" onSubmit={handleSubmitReview}>
                  <div className="bd-review-form-rating">
                    <label>{t('rating')}</label>
                    <StarPicker value={reviewRating} onChange={setReviewRating} />
                  </div>
                  <textarea
                    className="bd-review-textarea"
                    placeholder={t('reviewPlaceholder')}
                    value={reviewComment}
                    onChange={e => setReviewComment(e.target.value)}
                    rows={4}
                    required
                  />
                  {reviewError && <p className="bd-form-error">{reviewError}</p>}
                  <div className="bd-review-form-actions">
                    <button type="button" className="bd-cancel-btn" onClick={() => setShowReviewForm(false)}>
                      {t('cancel')}
                    </button>
                    <button type="submit" className="bd-submit-btn" disabled={submittingReview}>
                      {submittingReview ? t('publishing') : t('publish')}
                    </button>
                  </div>
                </form>
              )}

              {reviewSuccess && <p className="bd-form-success">{reviewSuccess}</p>}

              {reviews.length === 0 ? (
                <p className="bd-no-reviews">
                  {t('noReviews')}
                  {!isAuthenticated && (
                    <>
                      {' '}
                      <button className="bd-login-link" onClick={goToLogin}>{t('login')}</button>
                      {' '}{t('loginToReview')}
                    </>
                  )}
                </p>
              ) : (
                <>
                  {!isAuthenticated && (
                    <p className="bd-login-prompt">
                      <button className="bd-login-link" onClick={goToLogin}>{t('login')}</button>
                      {' '}{t('loginToReview')}
                    </p>
                  )}
                  <div className="bd-reviews-list">
                    {reviews.map(review => {
                      const isMine = isAuthenticated && review.user?.id === user?.id;
                      const isEditing = editingId === review.id;

                      return (
                        <article key={review.id} className={`bd-review-card ${isEditing ? 'is-editing' : ''}`}>
                          <div className="bd-review-header">
                            <div className="bd-reviewer-avatar">
                              {review.user?.avatar
                                ? <img src={review.user.avatar} alt="" />
                                : <span>{(review.user?.firstName?.[0] || '?').toUpperCase()}</span>
                              }
                            </div>
                            <div className="bd-reviewer-info">
                              <strong>{review.user?.firstName} {review.user?.lastName}</strong>
                              <span className="bd-review-date">
                                {new Date(review.createdAt).toLocaleDateString('it-IT', {
                                  day: 'numeric', month: 'long', year: 'numeric'
                                })}
                                {review.updatedAt && review.updatedAt !== review.createdAt && (
                                  <> · {t('reviewEdited')}</>
                                )}
                              </span>
                            </div>
                            {!isEditing && (
                              <div className="bd-review-stars">
                                <StarRating rating={review.rating} size="sm" />
                              </div>
                            )}
                          </div>

                          {isEditing ? (
                            <form className="bd-review-edit" onSubmit={handleUpdateReview}>
                              <div className="bd-review-form-rating">
                                <label>{t('rating')}</label>
                                <StarPicker value={editRating} onChange={setEditRating} />
                              </div>
                              <textarea
                                className="bd-review-textarea"
                                value={editComment}
                                onChange={e => setEditComment(e.target.value)}
                                rows={3}
                                required
                              />
                              {editError && <p className="bd-form-error">{editError}</p>}
                              <div className="bd-review-form-actions">
                                <button type="button" className="bd-cancel-btn" onClick={cancelEdit}>
                                  {t('cancel')}
                                </button>
                                <button type="submit" className="bd-submit-btn" disabled={savingEdit}>
                                  {savingEdit ? t('saving') : t('save')}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <p className="bd-review-comment">{review.comment}</p>
                              {isMine && (
                                <div className="bd-review-actions">
                                  <button type="button" className="bd-review-action" onClick={() => startEdit(review)}>
                                    <Icon name="pen" size={14} /> {t('editReview')}
                                  </button>
                                  <button
                                    type="button"
                                    className="bd-review-action bd-review-action--danger"
                                    onClick={() => setReviewToDelete(review)}
                                  >
                                    <Icon name="trash" size={14} /> {t('deleteReview')}
                                  </button>
                                </div>
                              )}
                            </>
                          )}

                          {review.response && (
                            <div className="bd-owner-response">
                              <strong>{t('ownerResponse')}</strong>
                              <p>{review.response}</p>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* ════════ SIDEBAR: practical information ════════ */}
          <aside className="bd-aside">
            <section className="bd-card">
              <h3>{t('location')}</h3>
              {hasCoords && (
                <div className="bd-minimap">
                  <MapContainer
                    center={[business.latitude, business.longitude]}
                    zoom={15}
                    style={{ width: '100%', height: '100%' }}
                    scrollWheelZoom={false}
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <Marker position={[business.latitude, business.longitude]}>
                      <Popup><strong>{business.name}</strong></Popup>
                    </Marker>
                  </MapContainer>
                </div>
              )}
              <p className="bd-address">
                {business.address}{business.city?.name ? `, ${business.city.name}` : ''}
              </p>
            </section>

            {hasContacts && (
              <section className="bd-card">
                <h3>{t('contacts')}</h3>
                <ul className="bd-contact-list">
                  {business.phone && (
                    <li><Icon name="phone" size={15} /><a href={`tel:${business.phone}`}>{business.phone}</a></li>
                  )}
                  {business.email && (
                    <li><Icon name="mail" size={15} /><a href={`mailto:${business.email}`}>{business.email}</a></li>
                  )}
                  {business.website && (
                    <li>
                      <Icon name="globe" size={15} />
                      <a href={business.website} target="_blank" rel="noopener noreferrer">{t('websiteLink')}</a>
                    </li>
                  )}
                  {business.instagram && (
                    <li>
                      <Icon name="globe" size={15} />
                      <a href={`https://instagram.com/${business.instagram}`} target="_blank" rel="noopener noreferrer">Instagram</a>
                    </li>
                  )}
                  {business.facebook && (
                    <li>
                      <Icon name="globe" size={15} />
                      <a href={business.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>
                    </li>
                  )}
                  {business.tiktok && (
                    <li>
                      <Icon name="globe" size={15} />
                      <a href={`https://tiktok.com/@${business.tiktok}`} target="_blank" rel="noopener noreferrer">TikTok</a>
                    </li>
                  )}
                </ul>
              </section>
            )}

            {hasHours && (
              <section className="bd-card">
                <h3>{t('hours')}</h3>
                <div className="bd-hours">
                  {Object.entries(business.hours).map(([day, times]) => (
                    <div key={day} className="bd-hours-row">
                      <span className="bd-hours-day">{DAY_KEYS.includes(day) ? t(day) : day}</span>
                      <span className="bd-hours-time">
                        {times?.open && times?.close
                          ? `${times.open} – ${times.close}`
                          : <em className="bd-closed">{t('closed')}</em>
                        }
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      </div>

      {/* Deleting a review is irreversible: always ask first */}
      <ConfirmDialog
        open={Boolean(reviewToDelete)}
        tone="danger"
        icon="trash"
        title={t('deleteReviewTitle')}
        message={t('deleteReviewMessage')}
        yesLabel={deleting ? t('deleting') : t('deleteReview')}
        cancelLabel={t('cancel')}
        onConfirm={handleDeleteReview}
        onCancel={() => setReviewToDelete(null)}
      />
    </div>
  );
};

export default BusinessDetail;
