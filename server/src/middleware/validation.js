// ============================================
// Middleware: Validation
// ============================================

const { body, validationResult } = require('express-validator');

// ── Business phone numbers ──
// Accepts: "+39 02 1234567", "02 1234567", "333 123 4567", "02-1234567",
// "(02) 1234567", "+39.06.12345678". Requires 6 to 15 digits in total.
const PHONE_REGEX = /^\+?[\d\s().-]{6,25}$/;
const PHONE_MIN_DIGITS = 6;
const PHONE_MAX_DIGITS = 15;

/** Checks both the shape AND the real digit count */
const isValidPhone = (value) => {
  if (!PHONE_REGEX.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= PHONE_MIN_DIGITS && digits.length <= PHONE_MAX_DIGITS;
};

/**
 * Middleware collecting the validation errors
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Alcuni campi non sono validi',
      errors: errors.array()
    });
  }

  next();
};

/**
 * Validation rules for creating or updating a business
 */
const validateBusiness = [
  body('name')
    .trim()
    .notEmpty().withMessage('Il nome è obbligatorio')
    .isLength({ min: 2, max: 255 }).withMessage('Il nome deve contenere tra 2 e 255 caratteri'),

  body('description')
    .trim()
    .notEmpty().withMessage('La descrizione è obbligatoria')
    .isLength({ min: 20 }).withMessage('La descrizione deve contenere almeno 20 caratteri'),

  // IDs are cuid values (not UUIDs) → we only check that they are present
  body('cityId')
    .notEmpty().withMessage('La città è obbligatoria')
    .isString().withMessage('ID città non valido'),

  body('categoryId')
    .notEmpty().withMessage('La categoria è obbligatoria')
    .isString().withMessage('ID categoria non valido'),

  body('address')
    .trim()
    .notEmpty().withMessage('L\'indirizzo è obbligatorio'),

  // Coordinates are optional: the controller falls back to the city centre
  body('latitude')
    .optional({ checkFalsy: true })
    .isFloat({ min: -90, max: 90 }).withMessage('Latitudine non valida'),

  body('longitude')
    .optional({ checkFalsy: true })
    .isFloat({ min: -180, max: 180 }).withMessage('Longitudine non valida'),

  // Phone: business numbers are accepted the way they are written in
  // Italy — landlines AND mobiles, with spaces, dots, dashes, brackets
  // and the international prefix. (isMobilePhone rejected landlines, e.g. 02 1234567.)
  body('phone')
    .optional({ checkFalsy: true })
    .trim()
    .custom(isValidPhone).withMessage('Numero di telefono non valido'),

  body('whatsapp')
    .optional({ checkFalsy: true })
    .trim()
    .custom(isValidPhone).withMessage('Numero WhatsApp non valido'),

  body('email')
    .optional({ checkFalsy: true })
    .isEmail().withMessage('Email non valida'),

  // require_tld: a complete domain is required (https://example → invalid)
  body('website')
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ require_protocol: false, require_tld: true })
    .withMessage('Indirizzo del sito web non valido'),

  validate
];

const validateRegister = [
  body('email')
    .trim()
    .notEmpty().withMessage('L\'email è obbligatoria')
    .isEmail().withMessage('Email non valida')
    .normalizeEmail(),

  body('password')
    .notEmpty().withMessage('La password è obbligatoria')
    .isLength({ min: 8 }).withMessage('La password deve contenere almeno 8 caratteri')
    .matches(/\d/).withMessage('La password deve contenere almeno un numero')
    .matches(/[a-zA-Z]/).withMessage('La password deve contenere almeno una lettera'),

  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Il nome deve contenere tra 2 e 100 caratteri'),

  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Il cognome deve contenere tra 2 e 100 caratteri'),

  validate
];

// Same password rules everywhere a password is chosen
const passwordRules = (field) => body(field)
  .notEmpty().withMessage('La password è obbligatoria')
  .isLength({ min: 8 }).withMessage('La password deve contenere almeno 8 caratteri')
  .matches(/\d/).withMessage('La password deve contenere almeno un numero')
  .matches(/[a-zA-Z]/).withMessage('La password deve contenere almeno una lettera');

/**
 * "Forgot password": only an email address
 */
const validateForgotPassword = [
  body('email')
    .trim()
    .notEmpty().withMessage('L\'email è obbligatoria')
    .isEmail().withMessage('Email non valida')
    .normalizeEmail(),
  validate
];

/**
 * "Choose a new password" from the emailed link
 */
const validateResetPassword = [
  body('token')
    .isString().withMessage('Link non valido o scaduto')
    .isLength({ min: 64, max: 64 }).withMessage('Link non valido o scaduto')
    .isHexadecimal().withMessage('Link non valido o scaduto'),
  passwordRules('password'),
  validate
];

/**
 * Email confirmation: either the token of the emailed link,
 * or the address plus the 6-digit code.
 */
const validateVerifyEmail = [
  body('token')
    .optional({ checkFalsy: true })
    .isString().withMessage('Link non valido o scaduto')
    .isLength({ min: 64, max: 64 }).withMessage('Link non valido o scaduto')
    .isHexadecimal().withMessage('Link non valido o scaduto'),
  body('email')
    .if(body('token').not().exists({ checkFalsy: true }))
    .trim()
    .notEmpty().withMessage('L\'email è obbligatoria')
    .isEmail().withMessage('Email non valida')
    .normalizeEmail(),
  body('code')
    .if(body('token').not().exists({ checkFalsy: true }))
    .trim()
    .matches(/^\d{6}$/).withMessage('Il codice è composto da 6 cifre'),
  validate
];

/**
 * New confirmation email: only the address
 */
const validateResendVerification = [
  body('email')
    .trim()
    .notEmpty().withMessage('L\'email è obbligatoria')
    .isEmail().withMessage('Email non valida')
    .normalizeEmail(),
  validate
];

/**
 * Password change from the profile: the new one follows the same rules
 */
const validateUpdatePassword = [
  body('currentPassword').notEmpty().withMessage('La password attuale è obbligatoria'),
  passwordRules('newPassword'),
  validate
];

/**
 * Validation rules for sign-in
 */
const validateLogin = [
  // Normalised exactly like at registration, so that the same address
  // typed differently (capitals, Gmail dots) finds the same account
  body('email')
    .trim()
    .notEmpty().withMessage('L\'email è obbligatoria')
    .isEmail().withMessage('Email non valida')
    .normalizeEmail(),

  body('password')
    .notEmpty().withMessage('La password è obbligatoria'),

  validate
];

/**
 * Validation rules for a review
 */
const validateReview = [
  // IDs are cuid values (e.g. "cmf3x8k2p0000qw3h5n8t2y1a"), not UUIDs:
  // isUUID() therefore rejected every review submission.
  body('businessId')
    .notEmpty().withMessage('L\'ID dell\'attività è obbligatorio')
    .isString().withMessage('ID attività non valido'),

  body('rating')
    .notEmpty().withMessage('Il voto è obbligatorio')
    .isInt({ min: 1, max: 5 }).withMessage('Il voto deve essere compreso tra 1 e 5'),

  body('comment')
    .optional()
    .trim()
    .isLength({ max: 1000 }).withMessage('Il commento non può superare i 1000 caratteri'),

  validate
];

module.exports = {
  validate,
  validateBusiness,
  validateRegister,
  validateLogin,
  validateReview,
  validateForgotPassword,
  validateResetPassword,
  validateUpdatePassword,
  validateVerifyEmail,
  validateResendVerification
};
