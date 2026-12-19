// ============================================
// Routes: Authentication
// ============================================

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const {
  validateRegister,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  validateUpdatePassword,
  validateVerifyEmail,
  validateResendVerification
} = require('../middleware/validation');
const {
  authLimiter,
  passwordResetLimiter,
  verifyEmailLimiter,
  verificationEmailLimiter
} = require('../middleware/rateLimiter');

/**
 * POST /api/auth/register
 * Register a new user (no session until the email is confirmed)
 */
router.post('/register', verificationEmailLimiter, authLimiter, validateRegister, authController.register);

/**
 * POST /api/auth/verify-email
 * Confirm the address with the 6-digit code or the emailed link
 */
router.post('/verify-email', verifyEmailLimiter, validateVerifyEmail, authController.verifyEmail);

/**
 * POST /api/auth/resend-verification
 * Send a new confirmation email (at most one per minute)
 */
router.post('/resend-verification', verificationEmailLimiter, validateResendVerification, authController.resendVerification);

/**
 * POST /api/auth/login
 * Sign a user in
 */
router.post('/login', authLimiter, validateLogin, authController.login);

/**
 * POST /api/auth/logout
 * Sign out (optional — mostly handled client-side)
 */
router.post('/logout', protect, authController.logout);

/**
 * GET /api/auth/me
 * Return the signed-in user's details
 */
router.get('/me', protect, authController.getMe);

/**
 * PUT /api/auth/update-password
 * Change the password
 */
router.put('/update-password', protect, validateUpdatePassword, authController.updatePassword);

/**
 * POST /api/auth/forgot-password
 * Send a one-time link to choose a new password
 */
router.post('/forgot-password', passwordResetLimiter, validateForgotPassword, authController.forgotPassword);

/**
 * POST /api/auth/reset-password
 * Choose a new password with the emailed link
 */
router.post('/reset-password', authLimiter, validateResetPassword, authController.resetPassword);

/**
 * POST /api/auth/google
 * Sign in with Google OAuth (verifies the client-side idToken)
 */
router.post('/google', authLimiter, authController.googleAuth);

module.exports = router;
