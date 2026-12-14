// ============================================
// Tests: email sending through Brevo's HTTP API
// (Render's free plan blocks outgoing SMTP: the API goes over HTTPS)
// ============================================

describe('emailService — Brevo API', () => {
  const ORIGINAL_ENV = process.env;
  let fetchMock;

  beforeEach(() => {
    jest.resetModules();
    process.env = {
      ...ORIGINAL_ENV,
      BREVO_API_KEY: 'xkeysib-test-key',
      EMAIL_FROM: 'UbuntuHub <ubuntuhubservice@gmail.com>',
      CLIENT_URL: 'https://ubuntu-hub.vercel.app,https://www.example.com',
    };
    fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ messageId: '<abc@brevo>' }) });
    global.fetch = fetchMock;
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    jest.restoreAllMocks();
  });

  it('invia il link di reimpostazione tramite l\'API HTTPS di Brevo', async () => {
    const emailService = require('../src/services/emailService');
    const ok = await emailService.sendPasswordResetEmail({ email: 'mario@example.com' }, 'a'.repeat(64), 'it');

    expect(ok).toBe(true);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options.headers['api-key']).toBe('xkeysib-test-key');
    const body = JSON.parse(options.body);
    expect(body.sender).toEqual({ name: 'UbuntuHub', email: 'ubuntuhubservice@gmail.com' });
    expect(body.to).toEqual([{ email: 'mario@example.com' }]);
    // The link uses the FIRST site address only
    expect(body.htmlContent).toContain('https://ubuntu-hub.vercel.app/reset-password?token=' + 'a'.repeat(64));
    expect(body.htmlContent).not.toContain('example.com/reset');
  });

  it('segnala chiaramente un rifiuto di Brevo', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: 'Key not found' }) });
    const emailService = require('../src/services/emailService');
    await expect(
      emailService.sendWelcomeEmail({ email: 'x@example.com', firstName: 'X' })
    ).rejects.toThrow(/Brevo API 401/);
  });

  it('protegge il nome nell\'HTML dell\'email', async () => {
    const emailService = require('../src/services/emailService');
    await emailService.sendWelcomeEmail({ email: 'x@example.com', firstName: '<script>x</script>' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.htmlContent).not.toContain('<script>x</script>');
    expect(body.htmlContent).toContain('&lt;script&gt;');
  });
});
