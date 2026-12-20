import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transporter = null;

function getTransporter() {
  if (!config.smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transporter;
}

export async function sendMail({ to, subject, text }) {
  const smtp = getTransporter();
  if (!smtp) {
    if (config.isProd) {
      console.error(`[mail] SMTP non configuré : e-mail « ${subject} » non envoyé.`);
      return false;
    }
    // Développement uniquement : affiche le message (et donc le lien) dans la console.
    console.warn(`[mail][dev] ${subject} → ${to}\n${text}`);
    return true;
  }
  await smtp.sendMail({ from: config.smtp.from, to, subject, text });
  return true;
}
