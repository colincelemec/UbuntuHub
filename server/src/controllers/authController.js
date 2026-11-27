// ============================================
// Controller: Authentication
// ============================================

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const emailService = require('../services/emailService');
const { devDetails } = require('../utils/errorResponse');

const prisma = new PrismaClient();

// Languages supported for outgoing emails
const SUPPORTED_LANGS = ['it', 'fr', 'en'];
const pickLang = (lang) => (SUPPORTED_LANGS.includes(lang) ? lang : 'it');

/**
 * Generate a JWT token
 */
const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

/**
 * POST /api/auth/register
 * Register a new user
 */
exports.register = async (req, res) => {
  try {
    const { email, password, firstName, lastName, phone } = req.body;

    // Check whether the user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Esiste già un account con questa email',
      });
    }

    // Hash the password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create the user
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName,
        lastName,
        phone,
      },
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
      },
    });

    // Issue the token
    const token = generateToken(user.id);

    // Send the welcome email (non-blocking: a mail failure must not fail the sign-up)
    emailService
      .sendWelcomeEmail(user, pickLang(req.body.lang))
      .catch((err) => console.error('Email de bienvenue non envoyé:', err.message));

    res.status(201).json({
      success: true,
      message: 'Registrazione completata',
      data: {
        user,
        token,
      },
    });
  } catch (error) {
    console.error('Erreur lors de l\'inscription:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante la registrazione',
      ...devDetails(error),
    });
  }
};

/**
 * POST /api/auth/login
 * Sign a user in
 */
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find the user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email o password non corretti',
      });
    }

    // Verify the password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Email o password non corretti',
      });
    }

    // Issue the token
    const token = generateToken(user.id);

    // Return the user without the password
    const { passwordHash, ...userWithoutPassword } = user;

    res.status(200).json({
      success: true,
      message: 'Accesso effettuato',
      data: {
        user: userWithoutPassword,
        token,
      },
    });
  } catch (error) {
    console.error('Erreur lors de la connexion:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'accesso',
      ...devDetails(error),
    });
  }
};

/**
 * POST /api/auth/logout
 * Sign out (mostly handled on the client)
 */
exports.logout = async (req, res) => {
  try {
    // Signing out is mostly a client-side matter: it discards the token
    // A token blacklist could be added here if it ever becomes necessary

    res.status(200).json({
      success: true,
      message: 'Disconnessione effettuata',
    });
  } catch (error) {
    console.error('Erreur lors de la déconnexion:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante la disconnessione',
      ...devDetails(error),
    });
  }
};

/**
 * GET /api/auth/me
 * Return the signed-in user's details
 */
exports.getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        role: true,
        isVerified: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utente non trovato',
      });
    }

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération du profil:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante il caricamento del profilo',
      ...devDetails(error),
    });
  }
};

/**
 * PUT /api/auth/update-password
 * Change the password
 */
exports.updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Load the user together with the password hash
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utente non trovato',
      });
    }

    // Check the current password
    const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'La password attuale non è corretta',
      });
    }

    // Hash the new password
    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    // Store the new password
    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash: newPasswordHash },
    });

    res.status(200).json({
      success: true,
      message: 'Password aggiornata',
    });
  } catch (error) {
    console.error('Erreur lors de la mise à jour du mot de passe:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'aggiornamento della password',
      ...devDetails(error),
    });
  }
};

// Google client used only to verify ID tokens (no secret needed:
// verification relies on Google's public signing keys)
const googleClient = new OAuth2Client();

/**
 * POST /api/auth/google
 * Google sign-in. The client sends the ID token issued by Google
 * Identity Services; the server verifies it before trusting anything:
 *   - signature and expiry, against Google's public keys;
 *   - audience: the token must have been issued for UbuntuHub's own
 *     client ID, so a token obtained by another application is refused;
 *   - email_verified: an existing account is linked by email only when
 *     Google certifies that the address belongs to the user.
 */
exports.googleAuth = async (req, res) => {
  const { idToken } = req.body;

  if (!idToken) {
    return res.status(400).json({ success: false, message: 'Token Google mancante' });
  }

  if (!process.env.GOOGLE_CLIENT_ID) {
    console.error('GOOGLE_CLIENT_ID non configurato: accesso Google disattivato');
    return res.status(503).json({ success: false, message: 'Accesso con Google non configurato' });
  }

  // 1. Verify the token: signature, expiry and audience
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Token Google non valido' });
  }

  const {
    sub: googleId,
    email,
    email_verified: emailVerified,
    given_name: firstName,
    family_name: lastName,
    picture: avatar,
  } = payload;

  // 2. Only an address verified by Google may identify the user
  if (!email || emailVerified !== true) {
    return res.status(401).json({ success: false, message: 'Email Google non verificata' });
  }

  try {
    // 3. Same Google account already known?
    let user = await prisma.user.findUnique({ where: { googleId } });

    if (!user) {
      // 4. Existing account with the same (verified) email: link it
      const byEmail = await prisma.user.findUnique({ where: { email } });

      if (byEmail && byEmail.googleId && byEmail.googleId !== googleId) {
        // The address is already linked to a different Google account
        return res.status(409).json({ success: false, message: 'Email già collegata a un altro account Google' });
      }

      if (byEmail) {
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: { googleId, avatar: byEmail.avatar || avatar, isVerified: true },
        });
      } else {
        // 5. Brand-new user
        user = await prisma.user.create({
          data: { email, googleId, firstName, lastName, avatar, isVerified: true },
        });

        // Welcome email (non-blocking)
        emailService
          .sendWelcomeEmail(user, pickLang(req.body.lang))
          .catch((err) => console.error('Email di benvenuto (Google) non inviata:', err.message));
      }
    }

    const token = generateToken(user.id);
    const { passwordHash, ...userWithoutPassword } = user;

    res.status(200).json({
      success: true,
      message: 'Accesso con Google riuscito',
      data: { user: userWithoutPassword, token },
    });
  } catch (error) {
    console.error('Errore Google Auth:', error);
    res.status(500).json({
      success: false,
      message: "Errore durante l'accesso con Google",
      ...devDetails(error),
    });
  }
};


// ============================================
// FORGOT PASSWORD
// A random token is emailed; only its SHA-256 hash is stored.
// The link is valid for one hour and can be used once.
// ============================================

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Same answer whether or not the address exists: the form must not
// reveal who has an account on UbuntuHub.
const FORGOT_OK_MESSAGE =
  'Se l\'indirizzo è registrato, riceverai a breve un\'email con il link per scegliere una nuova password.';

/**
 * POST /api/auth/forgot-password
 */
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      // Any previous unused link stops working
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });

      const token = crypto.randomBytes(32).toString('hex');
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS)
        }
      });

      // Non-blocking: the answer must not depend on the mail server
      emailService
        .sendPasswordResetEmail(user, token, pickLang(req.body.lang))
        .catch(err => console.error('Email reimpostazione password non inviata:', err.message));
    }

    res.status(200).json({ success: true, message: FORGOT_OK_MESSAGE });
  } catch (error) {
    console.error('Erreur forgotPassword:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante la richiesta. Riprova più tardi.',
      ...devDetails(error)
    });
  }
};

/**
 * POST /api/auth/reset-password
 */
exports.resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) }
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Link non valido o scaduto. Richiedine uno nuovo.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      // Single use: every link of this user is invalidated
      prisma.passwordResetToken.deleteMany({ where: { userId: record.userId } })
    ]);

    res.status(200).json({
      success: true,
      message: 'Password aggiornata. Ora puoi accedere con la nuova password.'
    });
  } catch (error) {
    console.error('Erreur resetPassword:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'aggiornamento della password',
      ...devDetails(error)
    });
  }
};
