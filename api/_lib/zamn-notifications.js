const { ownerEmail } = require('./zamn-admin-session');

async function dispatchNotification(key, content) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const from = String(process.env.SUPPORT_EMAIL_FROM || '').trim();
  const updatedAt = Date.now();
  if (!apiKey || !from || /[\r\n]/.test(from)) return {status: 'not_configured', updatedAt};
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'Idempotency-Key': key},
      body: JSON.stringify({from, to: [ownerEmail], ...content}),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json().catch(() => ({}));
    return response.ok && typeof data.id === 'string'
      ? {status: 'accepted', providerId: data.id, updatedAt}
      : {status: 'failed', reason: 'provider_rejected', updatedAt};
  } catch {
    return {status: 'failed', reason: 'provider_unavailable', updatedAt};
  }
}

async function sendRecoveryNotification(ref, requestId) {
  const request = (await ref.get()).val();
  if (request?.requestId !== requestId || request.status !== 'pending') return null;
  if (request.notification?.status === 'accepted') return request.notification;

  const createdAt = new Date(request.createdAt).toLocaleString('ar-SA', {timeZone: 'Asia/Riyadh'});
  const link = 'https://zamn.games/admin/#recoveryRequests';
  const notification = await dispatchNotification('zamn-recovery/' + requestId, {
    subject: 'طلب استرجاع مشتريات جديد في ألعاب زامن',
    text: [
      'وصلك طلب استرجاع مشتريات من أحد العملاء.',
      'وقت الطلب: ' + createdAt,
      'راجع الطلب في لوحة الإدارة للموافقة عليه أو رفضه.',
      link
    ].join('\n')
  });
  await ref.transaction(current => {
    if (current === null) return null;
    if (current.requestId !== requestId || current.notification?.status === 'accepted') return;
    return {...current, notification};
  });
  return notification;
}

module.exports = { dispatchNotification, sendRecoveryNotification };
