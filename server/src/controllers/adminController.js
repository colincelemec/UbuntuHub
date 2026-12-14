// ============================================
// Controller: Admin
// ============================================

const { PrismaClient } = require('@prisma/client');
const { devDetails } = require('../utils/errorResponse');
const prisma = new PrismaClient();

/**
 * GET /api/admin/stats
 * Platform-wide statistics
 */
exports.getStats = async (req, res) => {
  try {
    // Count the various entities
    const [
      totalUsers,
      totalBusinesses,
      totalReviews,
      totalCategories,
      totalCities,
      pendingBusinesses,
      verifiedBusinesses,
      reportedReviews,
      badgedBusinesses,
      toCheckBusinesses,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.business.count(),
      prisma.review.count(),
      prisma.category.count(),
      prisma.city.count(),
      prisma.business.count({ where: { status: 'PENDING' } }),
      prisma.business.count({ where: { status: 'VERIFIED' } }),
      prisma.review.count({ where: { isReported: true } }),
      // With the "Verificata" badge / published but not yet checked
      prisma.business.count({ where: { isVerified: true } }),
      prisma.business.count({ where: { status: 'VERIFIED', isVerified: false } }),
    ]);

    // Breakdown by role
    const usersByRole = await prisma.user.groupBy({
      by: ['role'],
      _count: true,
    });

    // Breakdown by business status
    const businessesByStatus = await prisma.business.groupBy({
      by: ['status'],
      _count: true,
    });

    // Businesses added in the last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const recentBusinesses = await prisma.business.count({
      where: {
        createdAt: {
          gte: sevenDaysAgo,
        },
      },
    });

    res.status(200).json({
      success: true,
      data: {
        stats: {
          users: {
            total: totalUsers,
            byRole: usersByRole,
          },
          businesses: {
            total: totalBusinesses,
            pending: pendingBusinesses,
            verified: verifiedBusinesses,
            badged: badgedBusinesses,
            toCheck: toCheckBusinesses,
            recent: recentBusinesses,
            byStatus: businessesByStatus,
          },
          reviews: {
            total: totalReviews,
            reported: reportedReviews,
          },
          categories: totalCategories,
          cities: totalCities,
        },
      },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des statistiques:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante il caricamento delle statistiche',
      ...devDetails(error),
    });
  }
};

/**
 * GET /api/admin/businesses
 * List every business, with filters
 */
exports.getAllBusinesses = async (req, res) => {
  try {
    const { status, cityId, categoryId, search, badge } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const skip = (page - 1) * limit;

    // Build the filters
    const where = {};
    if (['PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'].includes(status)) where.status = status;
    // badge=missing → published listings still waiting for the team's check
    if (badge === 'missing') {
      where.status = 'VERIFIED';
      where.isVerified = false;
    }
    if (cityId) where.cityId = cityId;
    if (categoryId) where.categoryId = categoryId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, businesses] = await Promise.all([
      prisma.business.count({ where }),
      prisma.business.findMany({
        where,
        include: {
          owner: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          city: true,
          category: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
      }),
    ]);

    res.status(200).json({
      success: true,
      count: businesses.length,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit)),
      data: { businesses },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des entreprises:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante il caricamento delle attività',
      ...devDetails(error),
    });
  }
};

/**
 * GET /api/admin/businesses/pending
 * Businesses awaiting a check
 */
exports.getPendingBusinesses = async (req, res) => {
  try {
    const businesses = await prisma.business.findMany({
      where: { status: 'PENDING' },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
        city: true,
        category: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    res.status(200).json({
      success: true,
      count: businesses.length,
      data: { businesses },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des entreprises en attente:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante il caricamento delle attività in attesa',
      ...devDetails(error),
    });
  }
};

/**
 * GET /api/admin/users
 * List every user
 */
exports.getAllUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20, role, search } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build the filters
    const where = {};
    if (role) where.role = role;
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          role: true,
          avatar: true,
          isVerified: true,
          createdAt: true,
          _count: {
            select: {
              businesses: true,
              reviews: true,
              favorites: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
      }),
    ]);

    res.status(200).json({
      success: true,
      count: users.length,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit)),
      data: { users },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des utilisateurs:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante il caricamento degli utenti',
      ...devDetails(error),
    });
  }
};

/**
 * PATCH /api/admin/users/:id/role
 * Change a user's role
 */
exports.updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    // Validate the role
    if (!['USER', 'BUSINESS', 'ADMIN'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Ruolo non valido',
      });
    }

    // Make sure the user exists
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utente non trovato',
      });
    }

    // Nobody may change their own role
    if (id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Non puoi modificare il tuo ruolo',
      });
    }

    // Apply the new role
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Ruolo aggiornato',
      data: { user: updatedUser },
    });
  } catch (error) {
    console.error('Erreur lors de la mise à jour du rôle:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'aggiornamento del ruolo',
      ...devDetails(error),
    });
  }
};

/**
 * GET /api/admin/reviews/reported
 * Fetch the reported reviews
 */
exports.getReportedReviews = async (req, res) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { isReported: true },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      count: reviews.length,
      data: { reviews },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des avis signalés:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante il caricamento delle recensioni segnalate',
      ...devDetails(error),
    });
  }
};

/**
 * DELETE /api/admin/reviews/:id
 * Delete a review (moderation)
 */
exports.deleteReview = async (req, res) => {
  try {
    const { id } = req.params;

    const review = await prisma.review.findUnique({
      where: { id },
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Recensione non trovata',
      });
    }

    const businessId = review.businessId;

    // Delete the review
    await prisma.review.delete({
      where: { id },
    });

    // Refresh the business statistics
    const reviews = await prisma.review.findMany({
      where: { businessId, isVisible: true },
      select: { rating: true },
    });

    const averageRating = reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

    await prisma.business.update({
      where: { id: businessId },
      data: {
        reviewCount: reviews.length,
        averageRating: Math.round(averageRating * 10) / 10,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Recensione eliminata',
    });
  } catch (error) {
    console.error('Erreur lors de la suppression de l\'avis:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'eliminazione della recensione',
      ...devDetails(error),
    });
  }
};

/**
 * DELETE /api/admin/users/:id
 * Delete a user
 */
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utente non trovato',
      });
    }

    // Nobody may delete their own account
    if (id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Non puoi eliminare il tuo account da qui',
      });
    }

    // Delete the user (cascade removes businesses, reviews and favourites)
    await prisma.user.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: 'Utente eliminato',
    });
  } catch (error) {
    console.error('Erreur lors de la suppression de l\'utilisateur:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'eliminazione dell\'utente',
      ...devDetails(error),
    });
  }
};
