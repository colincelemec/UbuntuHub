// ============================================
// Middleware: Global Error Handler
// ============================================

const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // Erreur de validation Prisma
  if (err.code === 'P2002') {
    return res.status(400).json({
      success: false,
      message: 'Esiste già un elemento con questi dati',
      field: err.meta?.target
    });
  }

  // Prisma "record not found" error
  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: 'Risorsa non trovata'
    });
  }

  // Erreur JWT
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Sessione non valida, accedi di nuovo'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Sessione scaduta, accedi di nuovo'
    });
  }

  // Erreur de validation
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Dati non validi',
      errors: err.errors
    });
  }

  // Default error
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Erreur serveur interne';

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

module.exports = errorHandler;
