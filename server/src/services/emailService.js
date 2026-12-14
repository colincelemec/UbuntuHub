// ============================================
// Email service
// Sends the transactional emails (welcome, listing status, password reset).
//
// Two ways to send, chosen automatically:
//  1. BREVO_API_KEY set → Brevo's HTTP API (HTTPS, port 443). Required on
//     Render's free plan, which blocks outgoing SMTP (ports 25/465/587).
//  2. Otherwise SMTP_* set → Nodemailer over SMTP (local, paid hosting).
// When neither is configured (dev), the email is printed to the console
// instead of being sent, so development is never blocked.
// ============================================

const nodemailer = require('nodemailer');

const BRAND = 'UbuntuHub';
// Brand colours (brand guide, direction B)
const PRIMARY = '#b4552d'; // terracotta
const ACCENT = '#e0932f';  // amber
const INK = '#1d130b';
const CREAM = '#f7f1ea';

// --- SMTP configuration detection ---
// The example values in .env.example are NOT empty: without this check
// the service believed it was configured, opened a real connection with
// fake credentials, failed, and the error went unnoticed. They are
// therefore treated as "not configured", falling back to the console.
const PLACEHOLDERS = [
  'your-email@gmail.com',
  'your-app-password',
  'your-smtp-user',
  'votre-email',
  'changeme',
];

const isPlaceholder = (value) =>
  !value || PLACEHOLDERS.some(p => String(value).toLowerCase().includes(p.toLowerCase()));

const smtpHost = process.env.SMTP_HOST;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;

const brevoApiKey = process.env.BREVO_API_KEY;
const useBrevoApi = Boolean(brevoApiKey && !isPlaceholder(brevoApiKey));
const smtpConfigured = Boolean(
  smtpHost && !isPlaceholder(smtpUser) && !isPlaceholder(smtpPass)
);
const isConfigured = useBrevoApi || smtpConfigured;

let transporter = null;
if (!useBrevoApi && smtpConfigured) {
  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true', // true = 465
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    // Fail fast: a blocked port otherwise hangs for minutes, silently
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
} else if (smtpHost && (isPlaceholder(smtpUser) || isPlaceholder(smtpPass))) {
  // Tricky case: the variables exist but still hold the example values
  console.warn(
    '\n⚠️  SMTP ignoré : SMTP_USER/SMTP_PASS contiennent encore les valeurs ' +
    'd\'exemple de .env.example.\n   Les emails seront affichés dans la console. ' +
    'Renseignez de vrais identifiants pour les envoyer.\n'
  );
}

/**
 * Tests the connection to the SMTP server.
 * @returns {Promise<{ok: boolean, reason?: string}>}
 */
async function verifyConnection() {
  if (!isConfigured) {
    return { ok: false, reason: 'SMTP non configuré (ou valeurs d\'exemple)' };
  }
  if (useBrevoApi) return { ok: true, via: 'Brevo API' };
  try {
    await transporter.verify();
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

const FROM = process.env.EMAIL_FROM || `${BRAND} <ubuntuhubservice@gmail.com>`;

/**
 * Shared HTML wrapper (responsive, compatible with mail clients)
 */
function layout({ title, body }) {
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f4f1ec;font-family:Arial,Helvetica,sans-serif;color:#2d2118;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e8e0d6;">
          <tr>
            <td style="background:${INK};padding:22px 28px;">
              <span style="font-size:22px;font-weight:bold;letter-spacing:-0.3px;color:${CREAM};">Ubuntu<span style="color:${ACCENT};">Hub</span></span>
            </td>
          </tr>
          <tr><td style="height:4px;line-height:4px;font-size:0;background:${ACCENT};">&nbsp;</td></tr>
          <tr><td style="height:4px;line-height:4px;font-size:0;background:${PRIMARY};">&nbsp;</td></tr>
          <tr>
            <td style="padding:32px 28px;">
              <h1 style="margin:0 0 16px;font-size:21px;color:#2d2118;">${title}</h1>
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#faf8f5;border-top:1px solid #e8e0d6;">
              <p style="margin:0;font-size:12px;color:#7a6a5c;">
                © ${new Date().getFullYear()} ${BRAND} — ${tr('footer', 'it')}
              </p>
            </td>
          </tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function button(url, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr><td style="border-radius:10px;background:${PRIMARY};">
      <a href="${url}" target="_blank"
         style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:10px;">
        ${label}
      </a>
    </td></tr>
  </table>`;
}

// --- Small internal translations for the footer and fallbacks ---
function tr(key, lang) {
  const dict = {
    footer: {
      en: 'Discover the African diaspora businesses in Italy.',
      fr: 'Découvrez les entreprises de la diaspora africaine en Italie.',
      it: 'Scopri le attività della diaspora africana in Italia.',
    },
  };
  return (dict[key] && (dict[key][lang] || dict[key].en)) || '';
}

// "UbuntuHub <ubuntuhubservice@gmail.com>" → { name, email }
const parseFrom = (from) => {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from || '');
  return m ? { name: m[1] || BRAND, email: m[2] } : { name: BRAND, email: String(from || '').trim() };
};

// Brevo transactional email over HTTPS (works where SMTP ports are blocked)
async function sendWithBrevoApi({ to, subject, html, text }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': brevoApiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: parseFrom(FROM),
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Brevo API ${res.status}: ${body.message || body.code || 'errore sconosciuto'}`);
    err.status = res.status;
    throw err;
  }
  return body.messageId || 'brevo';
}

/**
 * Low-level send. Returns true when sent or printed without error.
 */
async function send({ to, subject, html, text }) {
  if (!isConfigured) {
    // Dev mode: no email provider → log the email instead of sending it
    console.log('\n📧 [EMAIL - mode dev, SMTP non configuré]');
    console.log('   To:', to);
    console.log('   Subject:', subject);
    if (text) console.log('   Text:', text);
    console.log('   (Configurez BREVO_API_KEY ou SMTP_* pour un envoi réel)\n');
    return false;
  }
  try {
    const id = useBrevoApi
      ? await sendWithBrevoApi({ to, subject, html, text })
      : (await transporter.sendMail({ from: FROM, to, subject, html, text })).messageId;
    console.log(`📧 Email envoyé à ${to} — « ${subject} » (id: ${id}, via ${useBrevoApi ? 'Brevo API' : 'SMTP'})`);
    return true;
  } catch (error) {
    // A send failure must not fail the request, but it must be clearly
    // visible in the logs: otherwise the problem goes unnoticed.
    console.error(`\n❌ Échec de l'envoi de l'email à ${to}`);
    console.error(`   Sujet : ${subject}`);
    console.error(`   Cause : ${error.message}`);
    if (/ETIMEDOUT|timeout|ECONNREFUSED|ENETUNREACH/i.test(error.message)) {
      console.error('   → Le serveur SMTP est injoignable. Sur l\'offre gratuite de Render,');
      console.error('     les ports SMTP sont bloqués : utilisez BREVO_API_KEY (API HTTP).\n');
    } else if (error.status === 401) {
      console.error('   → Clé API Brevo refusée, ou adresse IP non autorisée');
      console.error('     (Brevo → Security → Authorised IPs).\n');
    } else if (/auth|credential|username|password/i.test(error.message)) {
      console.error('   → Identifiants SMTP refusés.\n');
    } else {
      console.error('');
    }
    throw error;
  }
}

// ============================================
// TEMPLATES
// ============================================

const T = {
  welcome: {
    subject: {
      en: `Welcome to ${BRAND}!`,
      fr: `Bienvenue sur ${BRAND} !`,
      it: `Benvenuto su ${BRAND}!`,
    },
    title: {
      en: 'Welcome aboard 🎉',
      fr: 'Bienvenue à bord 🎉',
      it: 'Benvenuto a bordo 🎉',
    },
    intro: {
      en: (name) => `Hi ${name}, your account has been created successfully. You can now explore businesses, save your favorites, leave reviews, and publish your own service.`,
      fr: (name) => `Bonjour ${name}, votre compte a été créé avec succès. Vous pouvez désormais explorer les activités, enregistrer vos favoris, laisser des avis et publier votre propre service.`,
      it: (name) => `Ciao ${name}, il tuo account è stato creato con successo. Ora puoi esplorare le attività, salvare i preferiti, lasciare recensioni e pubblicare il tuo servizio.`,
    },
    cta: { en: 'Go to my dashboard', fr: 'Accéder à mon espace', it: 'Vai alla mia dashboard' },
  },
  bizApproved: {
    subject: {
      en: `Your business is now verified on ${BRAND} ✅`,
      fr: `Votre activité est maintenant vérifiée sur ${BRAND} ✅`,
      it: `La tua attività è ora verificata su ${BRAND} ✅`,
    },
    title: {
      en: 'Business verified',
      fr: 'Activité vérifiée',
      it: 'Attività verificata',
    },
    intro: {
      en: (biz) => `Good news! Our team has checked "${biz}": its listing now shows the "Verified" badge in the UbuntuHub directory.`,
      fr: (biz) => `Bonne nouvelle ! Notre équipe a contrôlé « ${biz} » : sa fiche affiche désormais le badge « Vérifiée » dans l'annuaire UbuntuHub.`,
      it: (biz) => `Ottima notizia! Il nostro team ha controllato "${biz}": la scheda ora mostra il badge «Verificata» nel catalogo UbuntuHub.`,
    },
    cta: { en: 'View my business', fr: 'Voir mon activité', it: 'Vedi la mia attività' },
  },
  bizRejected: {
    subject: {
      en: `Update about your business on ${BRAND}`,
      fr: `Mise à jour concernant votre activité sur ${BRAND}`,
      it: `Aggiornamento sulla tua attività su ${BRAND}`,
    },
    title: {
      en: 'Business not approved',
      fr: 'Activité non approuvée',
      it: 'Attività non approvata',
    },
    intro: {
      en: (biz) => `Unfortunately "${biz}" could not be approved at this time. Please review the information provided (address, category, photos) and update your listing. Our team will review it again.`,
      fr: (biz) => `Malheureusement, « ${biz} » n'a pas pu être approuvée pour le moment. Vérifiez les informations fournies (adresse, catégorie, photos) et mettez à jour votre fiche. Notre équipe la réexaminera.`,
      it: (biz) => `Purtroppo "${biz}" non è stata approvata per il momento. Controlla le informazioni fornite (indirizzo, categoria, foto) e aggiorna la tua scheda. Il nostro team la riesaminerà.`,
    },
    cta: { en: 'Update my listing', fr: 'Mettre à jour ma fiche', it: 'Aggiorna la mia scheda' },
  },
};

const pick = (obj, lang) => obj[lang] || obj.en;

// Escapes text inserted into the HTML of an email (names come from users)
const esc = (str = '') => String(str)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// CLIENT_URL may list several origins separated by commas (CORS):
// links in emails use the first one.
const clientBaseUrl = () =>
  (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/$/, '');

/**
 * Welcome email sent after registration
 */
async function sendWelcomeEmail(user, lang = 'it') {
  const name = user.firstName || (user.email ? user.email.split('@')[0] : '');
  const dashUrl = `${clientBaseUrl()}/dashboard`;
  const body = `
    <p style="font-size:15px;line-height:1.7;color:#2d2118;">${pick(T.welcome.intro, lang)(esc(name))}</p>
    ${button(dashUrl, pick(T.welcome.cta, lang))}
  `;
  return send({
    to: user.email,
    subject: pick(T.welcome.subject, lang),
    html: layout({ title: pick(T.welcome.title, lang), body }),
    text: `${pick(T.welcome.title, lang)} — ${pick(T.welcome.intro, lang)(name)} ${dashUrl}`,
  });
}

/**
 * Notifies an owner that their listing was approved or rejected
 */
async function sendBusinessStatusEmail(owner, business, status, lang = 'it') {
  if (!owner?.email) return false;
  const tpl = status === 'VERIFIED' ? T.bizApproved : T.bizRejected;
  const url = status === 'VERIFIED'
    ? `${clientBaseUrl()}/businesses/${business.slug}`
    : `${clientBaseUrl()}/edit-service/${business.id}`;
  const body = `
    <p style="font-size:15px;line-height:1.7;color:#2d2118;">${pick(tpl.intro, lang)(esc(business.name))}</p>
    ${button(url, pick(tpl.cta, lang))}
  `;
  return send({
    to: owner.email,
    subject: pick(tpl.subject, lang),
    html: layout({ title: pick(tpl.title, lang), body }),
    text: `${pick(tpl.title, lang)} — ${pick(tpl.intro, lang)(business.name)} ${url}`,
  });
}

/**
 * "Forgot password": the one-time link to choose a new password
 */
async function sendPasswordResetEmail(user, token, lang = 'it') {
  const url = `${clientBaseUrl()}/reset-password?token=${token}`;
  const tpl = {
    subject: {
      en: `Choose a new password — ${BRAND}`,
      fr: `Choisissez un nouveau mot de passe — ${BRAND}`,
      it: `Scegli una nuova password — ${BRAND}`,
    },
    title: { en: 'New password', fr: 'Nouveau mot de passe', it: 'Nuova password' },
    intro: {
      en: 'We received a request to reset the password of your UbuntuHub account. The link is valid for one hour and can be used once.',
      fr: 'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte UbuntuHub. Le lien est valable une heure et ne peut servir qu\'une fois.',
      it: 'Abbiamo ricevuto una richiesta di reimpostazione della password del tuo account UbuntuHub. Il link è valido per un\'ora e si può usare una sola volta.',
    },
    ignore: {
      en: 'If you did not ask for this, ignore this email: your password stays the same.',
      fr: 'Si vous n\'êtes pas à l\'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.',
      it: 'Se non sei stato tu, ignora questa email: la tua password resta invariata.',
    },
    cta: { en: 'Choose a new password', fr: 'Choisir un nouveau mot de passe', it: 'Scegli una nuova password' },
  };
  const body = `
    <p style="font-size:15px;line-height:1.7;color:#2d2118;">${pick(tpl.intro, lang)}</p>
    ${button(url, pick(tpl.cta, lang))}
    <p style="font-size:13px;line-height:1.6;color:#7a6a5c;">${pick(tpl.ignore, lang)}</p>
  `;
  return send({
    to: user.email,
    subject: pick(tpl.subject, lang),
    html: layout({ title: pick(tpl.title, lang), body }),
    text: `${pick(tpl.intro, lang)}\n${url}\n\n${pick(tpl.ignore, lang)}`,
  });
}

module.exports = {
  isConfigured,
  verifyConnection,
  sendWelcomeEmail,
  sendBusinessStatusEmail,
  sendPasswordResetEmail,
};
