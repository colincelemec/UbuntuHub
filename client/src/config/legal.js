// ============================================
// Legal information — FILL IN BEFORE GOING LIVE
// Used by the Privacy policy and the Terms of use pages.
// An empty value is shown on the page as "[da completare]",
// so nothing invented is ever published.
// ============================================

export const LEGAL = {
  // Data controller ("titolare del trattamento"): the person who runs UbuntuHub
  controllerName: '',          // e.g. 'Mario Rossi'
  controllerCity: '',          // e.g. 'Modena (MO), Italia'

  // Public contact address (set REACT_APP_CONTACT_EMAIL in client/.env)
  contactEmail: process.env.REACT_APP_CONTACT_EMAIL || '',

  // Providers actually used in production — confirm at deployment
  hosting: 'Railway (API e database) e Vercel (sito web)',
  emailProvider: '',           // e.g. 'Brevo', once chosen

  // How long the server keeps technical logs (days)
  logRetentionDays: 30,

  // Date of the last update of both texts
  lastUpdated: '25 novembre 2026',
};

// True when every field the texts depend on has been filled in
export const legalIsComplete = () =>
  Boolean(LEGAL.controllerName && LEGAL.controllerCity && LEGAL.contactEmail && LEGAL.emailProvider);
