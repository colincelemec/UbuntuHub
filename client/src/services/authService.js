// ============================================
// Authentication Service
// Handles all authentication-related API calls
// ============================================

import api from './api';

/**
 * The backend answers with { success, message, data: { user, token } }.
 * We normalise it, lifting user and token to the top level.
 */
const normalizeAuthResponse = (response) => {
  const payload = response?.data || response || {};
  return { ...response, user: payload.user, token: payload.token };
};

const authService = {
  /**
   * "Forgot password": ask for a one-time link by email.
   * The server answers the same way whether or not the address exists.
   */
  forgotPassword: (email, lang) => api.post('/auth/forgot-password', { email, lang }),

  /**
   * Choose a new password with the token from the emailed link
   */
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }),

  /**
   * Confirm the email address: { email, code } (6 digits) or { token }
   * (link from the email). On success the server opens the session.
   */
  verifyEmail: async (payload) => {
    const response = normalizeAuthResponse(await api.post('/auth/verify-email', payload));
    if (response.token) {
      localStorage.setItem('token', response.token);
      localStorage.setItem('user', JSON.stringify(response.user));
    }
    return response;
  },

  /**
   * Ask for a new confirmation email (the server sends at most one per minute)
   */
  resendVerification: (email, lang) => api.post('/auth/resend-verification', { email, lang }),

  /**
   * Register a new user
   * @param {Object} userData - User registration data
   * @returns {Promise} User data with token
   */
  register: async (userData) => {
    try {
      const response = normalizeAuthResponse(await api.post('/auth/register', userData));

      // Store token and user data in localStorage
      if (response.token) {
        localStorage.setItem('token', response.token);
        localStorage.setItem('user', JSON.stringify(response.user));
      }

      return response;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Login user
   * @param {Object} credentials - Email and password
   * @returns {Promise} User data with token
   */
  login: async (credentials) => {
    try {
      const response = normalizeAuthResponse(await api.post('/auth/login', credentials));

      // Store token and user data in localStorage
      if (response.token) {
        localStorage.setItem('token', response.token);
        localStorage.setItem('user', JSON.stringify(response.user));
      }

      return response;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Logout user
   */
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    // Navigation is handled by the caller (SPA, no full page reload)
  },

  /**
   * Get current user from localStorage
   * @returns {Object|null} User object or null
   */
  getCurrentUser: () => {
    try {
      const user = localStorage.getItem('user');
      return user ? JSON.parse(user) : null;
    } catch (error) {
      return null;
    }
  },

  /**
   * Check if user is authenticated
   * @returns {boolean}
   */
  isAuthenticated: () => {
    const token = localStorage.getItem('token');
    return !!token;
  },

  /**
   * Get user profile
   * @returns {Promise} User profile data
   */
  getProfile: async () => {
    try {
      const response = normalizeAuthResponse(await api.get('/auth/me'));

      // Update user data in localStorage
      if (response.user) {
        localStorage.setItem('user', JSON.stringify(response.user));
      }

      return response;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update user profile
   * @param {Object} userData - Updated user data
   * @returns {Promise} Updated user data
   */
  updateProfile: async (userData) => {
    try {
      const response = normalizeAuthResponse(await api.put('/users/profile', userData));

      // Update user data in localStorage
      if (response.user) {
        localStorage.setItem('user', JSON.stringify(response.user));
      }

      return response;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Login with Google
   * @param {string} idToken - Google ID token from @react-oauth/google
   * @returns {Promise} User data with token
   */
  googleLogin: async (idToken) => {
    try {
      const response = normalizeAuthResponse(await api.post('/auth/google', { idToken }));

      if (response.token) {
        localStorage.setItem('token', response.token);
        localStorage.setItem('user', JSON.stringify(response.user));
      }

      return response;
    } catch (error) {
      throw error;
    }
  }
};

export default authService;
