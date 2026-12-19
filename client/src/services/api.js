// ============================================
// API service — AJAX configuration built on Fetch
// ============================================

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// ============================================
// SLOW-SERVER NOTICE
// On the free hosting plan the API sleeps after 15 minutes without
// visits and takes up to a minute to wake up. When a request is still
// pending after SLOW_AFTER_MS, we tell the interface (event "api:slow"),
// which shows a short message instead of an endless spinner.
// ============================================

const SLOW_AFTER_MS = 4000;
let pending = 0;
let slowTimer = null;
const emitSlow = (slow) => window.dispatchEvent(new CustomEvent('api:slow', { detail: slow }));

const trackedFetch = async (...args) => {
  pending += 1;
  if (!slowTimer) slowTimer = setTimeout(() => emitSlow(true), SLOW_AFTER_MS);
  try {
    return await fetch(...args);
  } finally {
    pending -= 1;
    if (pending === 0) {
      clearTimeout(slowTimer);
      slowTimer = null;
      emitSlow(false);
    }
  }
};

// ============================================
// CONFIGURATION HEADERS
// ============================================

const getHeaders = () => {
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': 'application/json'
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
};

// ============================================
// ERROR HANDLING
// ============================================

const handleResponse = async (response) => {
  const data = await response.json();

  if (!response.ok) {
    // When the token has expired (401), sign the user out
    if (response.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    // Validation errors (express-validator): the server returns a detailed
    // `errors` array. We surface it instead of the generic and useless
    // "validation failed" message.
    let message = data.message || 'Si è verificato un errore';
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      const details = data.errors
        .map(e => e.msg || e.message)
        .filter(Boolean);
      if (details.length > 0) message = details.join(' · ');
    }

    const error = new Error(message);
    // Per-field detail, directly usable by the forms:
    // { phone: 'Invalid phone number', … }
    if (Array.isArray(data.errors)) {
      error.fieldErrors = data.errors.reduce((acc, e) => {
        const field = e.path || e.param; // express-validator v7 uses `path`, v6 used `param`
        if (field && !acc[field]) acc[field] = e.msg || e.message;
        return acc;
      }, {});
      error.errors = data.errors;
    }
    error.status = response.status;
    // Machine-readable reason (e.g. EMAIL_NOT_VERIFIED) and extra details
    error.code = data.code;
    error.data = data.data;
    throw error;
  }

  return data;
};

// ============================================
// HTTP METHODS (AJAX with the Fetch API)
// ============================================

const api = {
  /**
   * GET request
   */
  get: async (endpoint, params = {}) => {
    try {
      const queryString = new URLSearchParams(params).toString();
      const url = queryString ? `${API_URL}${endpoint}?${queryString}` : `${API_URL}${endpoint}`;

      const response = await trackedFetch(url, {
        method: 'GET',
        headers: getHeaders()
      });

      return handleResponse(response);
    } catch (error) {
      console.error('GET Error:', error);
      throw error;
    }
  },

  /**
   * POST request
   */
  post: async (endpoint, data = {}) => {
    try {
      const response = await trackedFetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(data)
      });

      return handleResponse(response);
    } catch (error) {
      console.error('POST Error:', error);
      throw error;
    }
  },

  /**
   * PUT request
   */
  put: async (endpoint, data = {}) => {
    try {
      const response = await trackedFetch(`${API_URL}${endpoint}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data)
      });

      return handleResponse(response);
    } catch (error) {
      console.error('PUT Error:', error);
      throw error;
    }
  },

  /**
   * PATCH request
   */
  patch: async (endpoint, data = {}) => {
    try {
      const response = await trackedFetch(`${API_URL}${endpoint}`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(data)
      });

      return handleResponse(response);
    } catch (error) {
      console.error('PATCH Error:', error);
      throw error;
    }
  },

  /**
   * DELETE request
   */
  delete: async (endpoint) => {
    try {
      const response = await trackedFetch(`${API_URL}${endpoint}`, {
        method: 'DELETE',
        headers: getHeaders()
      });

      return handleResponse(response);
    } catch (error) {
      console.error('DELETE Error:', error);
      throw error;
    }
  },

  /**
   * Upload de fichiers (FormData)
   */
  upload: async (endpoint, formData) => {
    try {
      const token = localStorage.getItem('token');
      const headers = {};

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Do not set Content-Type for FormData (the browser does it automatically)
      const response = await trackedFetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers,
        body: formData
      });

      return handleResponse(response);
    } catch (error) {
      console.error('Upload Error:', error);
      throw error;
    }
  }
};

export default api;
