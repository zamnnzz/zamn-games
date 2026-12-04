import { createRequire } from 'node:module';
import { QueueClient } from '@vercel/queue';
import { sendCheckoutReminder } from './_lib/zamn-checkout-reminders.mjs';

const require = createRequire(import.meta.url);
const { emailDatabase, purchaseDatabase } = require('./_lib/baynana-email-database');
const { sendWelcomeReminder } = require('./_lib/zamn-welcome-mail');
const queue = new QueueClient();

export default queue.handleNodeCallback(async message => {
  const { VERCEL_ENV, ZAMN_STREAM_API_KEY: key, ZAMN_STREAM_ORIGIN: origin } = process.env;
  if (VERCEL_ENV !== 'production') return;
  if (!origin || !process.env.RESEND_API_KEY || !process.env.SUPPORT_EMAIL_FROM) {
    throw new Error('Customer email configuration is unavailable.');
  }
  const site = new URL(origin);
  if (site.protocol !== 'https:' || site.origin !== origin) throw new Error('Invalid checkout origin.');
  if (message?.kind === 'welcome') {
    await sendWelcomeReminder(emailDatabase(), purchaseDatabase(), origin, message.accountId);
    return;
  }
  if (!key) throw new Error('Checkout reminder configuration is unavailable.');
  await sendCheckoutReminder(emailDatabase(), purchaseDatabase(), { key, origin }, message?.orderId);
});
