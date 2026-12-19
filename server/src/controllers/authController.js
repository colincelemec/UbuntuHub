// ============================================
// Controller: Authentication
// ============================================

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const emailService = require('../services/emailService');
const {
  MAX_ATTEMPTS,
  hashCode,
  hashToken: hashLinkToken,
  sameHash,
  issueVerification,
} = require('../services/emailVerification');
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

    // Create the user: not verified yet, so no session is opened
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName,
        lastName,
        phone,
        isVerified: false,
      },
      select: { id: true, email: true, firstName: true },
    });

    // Email with the 6-digit code and the confirmation link
    await issueVerification(prisma, user, pickLang(req.body.lang), { force: true });

    res.status(201).json({
      success: true,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Account creato. Ti abbiamo inviato un codice di conferma via email.',
      data: {
        email: user.email,
        requiresVerification: true,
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

    // Unknown address, or a Google-only account (no password): same answer
    if (!user || !user.passwordHash) {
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

    // Right password but unconfirmed address: no session. A fresh code is
    // emailed (unless one was sent less than a minute ago). Checked only
    // after the password, so it reveals nothing about other people.
    if (!user.isVerified) {
      const { retryAfter } = await issueVerification(prisma, user, pickLang(req.body.lang));
      return res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Conferma prima il tuo indirizzo email: ti abbiamo inviato un codice.',
        data: { email: user.email, retryAfter },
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
        // Google has just confirmed the address: any pending code is obsolete
        await prisma.emailVerification.deleteMany({ where: { userId: byEmail.id } });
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
      // The link arrived in the mailbox: that also confirms the address
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash, isVerified: true } }),
      // Single use: every link of this user is invalidated
      prisma.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
      prisma.emailVerification.deleteMany({ where: { userId: record.userId } })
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

// ============================================
// EMAIL CONFIRMATION
// See services/emailVerification.js for the rules (15 min, 5 attempts,
// 60 s between emails, hashed code and link).
// ============================================

const INVALID_CODE_MESSAGE = 'Codice scaduto o non valido. Richiedine uno nuovo.';

// Shape of the user returned once signed in (never the password hash)
const publicUser = ({ passwordHash, ...user }) => user;

/** Marks the address as confirmed, opens the session and says welcome */
async function completeVerification(req, res, userId) {
  const [user] = await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { isVerified: true } }),
    prisma.emailVerification.deleteMany({ where: { userId } }),
  ]);

  emailService
    .sendWelcomeEmail(user, pickLang(req.body.lang))
    .catch((err) => console.error('Email di benvenuto non inviata:', err.message));

  return res.status(200).json({
    success: true,
    message: 'Email confermata. Benvenuto su UbuntuHub!',
    data: { user: publicUser(user), token: generateToken(user.id) },
  });
}

/**
 * POST /api/auth/verify-email
 * Body: { token } (link from the email) or { email, code } (6 digits)
 */
exports.verifyEmail = async (req, res) => {
  try {
    const { token, email, code } = req.body;

    // 1. One-click link: 256-bit token, looked up by its hash
    if (token) {
      const record = await prisma.emailVerification.findUnique({
        where: { tokenHash: hashLinkToken(token) },
      });
      if (!record || record.expiresAt < new Date()) {
        return res.status(400).json({
          success: false,
          code: 'LINK_INVALID',
          message: 'Link scaduto o non valido. Inserisci il codice o richiedine uno nuovo.',
        });
      }
      return completeVerification(req, res, record.userId);
    }

    // 2. Six-digit code
    const user = await prisma.user.findUnique({
      where: { email },
      include: { emailVerification: true },
    });

    if (user && user.isVerified) {
      return res.status(400).json({
        success: false,
        code: 'ALREADY_VERIFIED',
        message: 'Questo indirizzo è già confermato: puoi accedere.',
      });
    }

    const record = user?.emailVerification;
    if (!record || record.expiresAt < new Date()) {
      return res.status(400).json({ success: false, code: 'CODE_EXPIRED', message: INVALID_CODE_MESSAGE });
    }

    // The attempt is counted BEFORE comparing (atomic increment):
    // parallel requests cannot get more than MAX_ATTEMPTS guesses.
    const counted = await prisma.emailVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });

    if (counted.attempts > MAX_ATTEMPTS) {
      return res.status(400).json({
        success: false,
        code: 'TOO_MANY_ATTEMPTS',
        message: 'Troppi tentativi con questo codice. Richiedine uno nuovo.',
      });
    }

    if (!sameHash(hashCode(user.id, code), record.codeHash)) {
      const remaining = MAX_ATTEMPTS - counted.attempts;
      return res.status(400).json({
        success: false,
        code: remaining > 0 ? 'INVALID_CODE' : 'TOO_MANY_ATTEMPTS',
        message: remaining > 0
          ? `Codice errato. Tentativi rimasti: ${remaining}.`
          : 'Troppi tentativi con questo codice. Richiedine uno nuovo.',
        data: { remaining },
      });
    }

    return completeVerification(req, res, user.id);
  } catch (error) {
    console.error('Erreur verifyEmail:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante la conferma dell\'email',
      ...devDetails(error),
    });
  }
};

/**
 * POST /api/auth/resend-verification
 * Same answer whether or not the account exists (no enumeration).
 */
exports.resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    if (user && !user.isVerified) {
      await issueVerification(prisma, user, pickLang(req.body.lang));
    }

    res.status(200).json({
      success: true,
      message: 'Se l\'account esiste e non è ancora confermato, ti abbiamo inviato un nuovo codice.',
      data: { retryAfter: 60 },
    });
  } catch (error) {
    console.error('Erreur resendVerification:', error);
    res.status(500).json({
      success: false,
      message: 'Errore durante l\'invio del codice. Riprova più tardi.',
      ...devDetails(error),
    });
  }
};
