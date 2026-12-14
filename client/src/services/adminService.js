// ============================================
// Admin service — API calls used by the administration panel
// Every route requires an ADMIN user.
// ============================================

import api from './api';

const adminService = {
  // ── Overall statistics ──
  getStats: () => api.get('/admin/stats'),

  // ── Businesses ──
  getBusinesses: (params = {}) => api.get('/admin/businesses', params),
  getPendingBusinesses: () => api.get('/admin/businesses/pending'),

  /**
   * Approve a business → status VERIFIED
   */
  verifyBusiness: (id) => api.patch(`/businesses/${id}/verify`),

  /**
   * Change a business status
   * status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED'
   */
  /**
   * Grant (true) or withdraw (false) the verification badge
   */
  setBadge: (id, isVerified) =>
    api.patch(`/businesses/${id}/verify`, { isVerified }),

  updateBusinessStatus: (id, status) =>
    api.patch(`/businesses/${id}/status`, { status }),

  // ── Users ──
  getUsers: (params = {}) => api.get('/admin/users', params),

  /**
   * Change a user's role: 'USER' | 'BUSINESS' | 'ADMIN'
   */
  updateUserRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }),

  /**
   * Permanently delete a user (and their content)
   */
  deleteUser: (id) => api.delete(`/admin/users/${id}`),

  // ── Reviews ──
  getReportedReviews: () => api.get('/admin/reviews/reported'),
  deleteReview: (id) => api.delete(`/admin/reviews/${id}`)
};

export default adminService;
