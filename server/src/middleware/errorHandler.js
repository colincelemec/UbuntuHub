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

  // Body that is not valid JSON (express.json parser)
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Richiesta non valida: il corpo non è un JSON corretto'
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

  // Default error. In production an unexpected (5xx) error never shows
  // its internal message: it can reveal details of the database or code.
  const statusCode = err.statusCode || err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';
  const message = statusCode >= 500 && isProd
    ? 'Errore interno del server. Riprova più tardi.'
    : (err.message || 'Errore interno del server');

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

module.exports = errorHandler;
