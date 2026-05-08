require('dotenv').config({ override: true });

const path = require('path');
const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

const allowed = process.env.ALLOWED_ORIGIN
  ? process.env.ALLOWED_ORIGIN.split(',').map(s => s.trim())
  : true;

app.use(cors({ origin: allowed }));
app.use(express.static(path.join(__dirname, 'public')));

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
const sanitize = (s = '') => String(s).trim();

const escapeHtml = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

const escapeAttr = escapeHtml;

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;

/*
  Use FROM_EMAIL if supplied.
  If it is missing, fall back to SMTP_USER.
*/
const FROM_EMAIL = process.env.FROM_EMAIL || SMTP_USER;

/*
  Support both CONTACT_TO and TO_EMAIL.
  If both are missing, fall back to FROM_EMAIL.
*/
const CONTACT_TO = process.env.CONTACT_TO || process.env.TO_EMAIL || FROM_EMAIL;

console.log('Mail config on startup:', {
  SMTP_HOST: !!SMTP_HOST,
  SMTP_PORT: !!SMTP_PORT,
  SMTP_USER: !!SMTP_USER,
  SMTP_PASS: !!SMTP_PASS,
  FROM_EMAIL: !!FROM_EMAIL,
  CONTACT_TO: !!CONTACT_TO,
});

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: false,
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS,
  },
});

transporter.verify((error, success) => {
  if (error) {
    console.error('Transporter verification error:', error);
  } else {
    console.log('SMTP ready:', success);
  }
});

app.post('/send-email', async (req, res) => {
  let { name, email, message } = req.body || {};

  name = sanitize(name);
  email = sanitize(email);
  message = sanitize(message);

  if (!name || !email || !message) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  if (!isEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  if (message.length > 5000) {
    return res.status(400).json({ error: 'Message is too long.' });
  }

  try {
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
      return res.status(500).json({
        error: 'SMTP settings are not fully configured on the server.',
      });
    }

    if (!FROM_EMAIL) {
      return res.status(500).json({
        error: 'FROM_EMAIL is not configured on the server.',
      });
    }

    const info = await transporter.sendMail({
      from: `"Portfolio Contact" <${FROM_EMAIL}>`,
      to: CONTACT_TO,
      replyTo: `"${name}" <${email}>`,
      subject: `New portfolio message: ${name}`,
      text: `Name: ${name}
Email: ${email}
Message:
${message}`,
      html: `
        <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;line-height:1.6;color:#111">
          <h2 style="margin:0 0 12px">New portfolio message</h2>
          <p style="margin:0 0 16px">You have received a new message from your website:</p>

          <table role="presentation" cellspacing="0" cellpadding="8" style="width:100%;max-width:560px;border-collapse:collapse;background:#f8f9fb;border:1px solid #eceff3">
            <tr>
              <td style="width:120px;font-weight:600;border-bottom:1px solid #eceff3">Name</td>
              <td style="border-bottom:1px solid #eceff3">${escapeHtml(name)}</td>
            </tr>
            <tr>
              <td style="font-weight:600;border-bottom:1px solid #eceff3">Email</td>
              <td style="border-bottom:1px solid #eceff3">
                <a href="mailto:${escapeAttr(email)}">${escapeHtml(email)}</a>
              </td>
            </tr>
            <tr>
              <td style="font-weight:600;vertical-align:top">Message</td>
              <td>${escapeHtml(message).split('\n').join('<br>')}</td>
            </tr>
          </table>

          <p style="margin:16px 0 0;color:#555;font-size:12px">Sent from Ndabenhle Sithole Portfolio</p>
        </div>
      `,
    });

    console.log('Message sent:', info.messageId);
    return res.status(200).json({
      success: true,
      message: 'Email sent successfully.',
    });
  } catch (error) {
    console.error('Error sending email:', error);
    return res.status(500).json({
      error: 'Failed to send email.',
    });
  }
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'portfolio-backend',
    env: {
      SMTP_HOST: !!SMTP_HOST,
      SMTP_PORT: !!SMTP_PORT,
      SMTP_USER: !!SMTP_USER,
      SMTP_PASS: !!SMTP_PASS,
      FROM_EMAIL: !!FROM_EMAIL,
      CONTACT_TO: !!CONTACT_TO,
    },
  });
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, () => {
  console.log(`Server listening at http://localhost:${port}`);
});