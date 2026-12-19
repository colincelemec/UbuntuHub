// ============================================
// Middleware: Authentication & Authorization
// ============================================

const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Middleware protecting routes that require authentication.
 */
exports.protect = async (req, res, next) => {
  try {
    let token;

    // Read the token from the Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // Make sure a token was provided
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Non autenticato: accedi per continuare.'
      });
    }

    // Verify and decode the token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Load the user from the database
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        avatar: true,
        isVerified: true
      }
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Utente non trovato'
      });
    }

    // Defence in depth: unconfirmed accounts never receive a token, but
    // should one exist, it must not open the protected routes either
    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Conferma prima il tuo indirizzo email.'
      });
    }

    // Attach the user to the request
    req.user = user;
    next();

  } catch (error) {
    console.error('Auth Error:', error);

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Sessione non valida, accedi di nuovo'
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Sessione scaduta, accedi di nuovo'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Errore di autenticazione'
    });
  }
};

/**
 * Middleware restricting access to specific roles.
 * @param  {...string} roles - Allowed roles (e.g. 'ADMIN', 'BUSINESS')
 */
exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Non autenticato'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Accesso negato: permessi insufficienti.'
      });
    }

    next();
  };
};

/**
 * Optional middleware: attaches the user when signed in, otherwise continues.
 */
exports.optionalAuth = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true
        }
      });

      if (user) {
        req.user = user;
      }
    }

    next();
  } catch (error) {
    // On error, carry on without a user
    next();
  }
};
