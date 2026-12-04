const {ADMIN_GAMES,adminStats,buildAdminStats,customerSuggestions,onlinePresence}=require('./_lib/admin-tracking');
const {trackingUpdates}=require('./_lib/activation-tracking');
const {ownerEmail,requireAdmin}=require('./_lib/zamn-admin-session');
const {hasVerifiedCredential,sign}=require('./_lib/baynana-email-session');
const {emailPurchaseKey,listRecoveryRequests,normalizePurchasePhone,readLibrary,recoveryRequestRef,reviewPhoneRecovery}=require('./_lib/zamn-library');
const {dispatchNotification,sendRecoveryNotification}=require('./_lib/zamn-notifications');
const crypto = require('crypto');
const admin = require('firebase-admin');
const OWNER_PHONE = '+966591216299';
const BASE = 'supportInboxV1';
const REPORTS = BASE + '/baynanaReports';
const COOKIE = 'zamn_support_session';

function escapeHTML(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function notificationContent(ticket) {
  const whatsapp = 'https://wa.me/' + ticket.phone + '?text=' + encodeURIComponent('أهلًا ' + ticket.name + '، معك دعم ألعاب زامن بخصوص رسالتك.');
  const when = new Date(ticket.createdAt).toLocaleString('ar-SA', { timeZone: 'Asia/Riyadh' });
  return {
    subject: 'رسالة دعم جديدة في ألعاب زامن',
    text: ['وصلتك رسالة دعم جديدة في ألعاب زامن', '', 'الاسم: ' + ticket.name, 'رقم التواصل: +' + ticket.phone, 'وقت الرسالة: ' + when, '', ticket.message, '', 'الرد عبر واتساب: ' + whatsapp, 'فتح رسائل الدعم: https://zamn.games/', 'رقم الرسالة: ' + ticket.id].join('\n'),
    html: `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f4f0fa;color:#32124e;font-family:Tahoma,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:28px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:auto;background:#fff;border:1px solid #e5d7f1;border-radius:18px;overflow:hidden"><tr><td style="background:#40166b;padding:25px;color:#fff"><p style="margin:0 0 9px;color:#ffe1a0;font-size:13px">ألعاب زامن</p><h1 style="font-size:23px;line-height:1.5;margin:0">وصلتك رسالة دعم جديدة</h1></td></tr><tr><td style="padding:25px;line-height:1.9"><p style="margin-top:0"><strong>${escapeHTML(ticket.name)}</strong><br><span dir="ltr">+${escapeHTML(ticket.phone)}</span><br><span style="font-size:12px;color:#7c688b">${escapeHTML(when)}</span></p><div style="white-space:pre-wrap;overflow-wrap:anywhere;background:#faf6ff;border:1px solid #e7dbf2;border-radius:12px;padding:16px">${escapeHTML(ticket.message)}</div><p style="margin:24px 0 16px"><a href="${escapeHTML(whatsapp)}" style="display:inline-block;background:#197344;color:#fff;text-decoration:none;font-weight:bold;border-radius:10px;padding:11px 20px">رد عبر واتساب</a></p><p style="margin:0"><a href="https://zamn.games/" style="color:#65319c;font-weight:bold">افتح رسائل الدعم في الموقع</a></p><p style="font-size:11px;color:#96859e;margin-bottom:0">رقم الرسالة: <span dir="ltr">${escapeHTML(ticket.id)}</span></p></td></tr></table></td></tr></table></body></html>`
  };
}
async function sendNotification(ref, ticket) {
  const existing = (await ref.get()).val();
  if (existing?.notification?.status === 'accepted') return existing.notification;
  const notification = await dispatchNotification('zamn-support/' + ticket.id, notificationContent(ticket));
  try { await ref.update({ notification }); } catch { console.error('support notification status: write_failed'); }
  return notification;
}

function reply(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(body));
}
function digits(value) {
  return String(value || '').replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]).replace(/\D/g, '');
}
function phone(value) {
  let n = digits(value);
  if (n.startsWith('00')) n = n.slice(2);
  if (/^05\d{8}$/.test(n)) n = '966' + n.slice(1);
  if (/^5\d{8}$/.test(n)) n = '966' + n;
  return n;
}
function services() {
  const credential = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
  if (!credential.private_key || !credential.project_id || !credential.client_email) throw Error('support_not_configured');
  if (!admin.apps.some(app => app?.name === '[DEFAULT]')) admin.initializeApp({
    credential: admin.credential.cert(credential),
    databaseURL: 'https://zamn-games-default-rtdb.europe-west1.firebasedatabase.app'
  });
  // Keep message bodies/numbers private even if legacy database rules permit reads.
  // An explicit stable key can be supplied when rotating the service account.
  const secret = process.env.ZAMN_SUPPORT_ENCRYPTION_KEY || credential.private_key;
  const key = crypto.createHash('sha256').update('zamn-support-v1\0').update(secret).digest();
  return { db: admin.database(), key };
}
function seal(message, key) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(message), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), data: data.toString('base64'), tag: cipher.getAuthTag().toString('base64') };
}
function unseal(value, key) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]).toString('utf8'));
}
function cookieOptions(req) {
  return '; Path=/api/support; HttpOnly; SameSite=Strict' + (req.headers.host?.startsWith('localhost') || req.headers.host?.startsWith('127.0.0.1') ? '' : '; Secure');
}
function requireOwner(req, key) {
  const cookies = String(req.headers.cookie || '').split(';').map(v => v.trim());
  const token = cookies.find(v => v.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  const [payload, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', key).update('session:' + (payload || '')).digest('base64url');
  if (!signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw Error('unauthorized');
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { throw Error('unauthorized'); }
  if (data.phone !== OWNER_PHONE || !Number.isFinite(data.expires) || data.expires < Date.now()) throw Error('unauthorized');
  return data;
}

async function manageCustomerGames(db, body) {
 const number=phone(body.phone);
 if(!/^[1-9]\d{9,14}$/.test(number))return {status:422,error:'invalid_phone'};
 const ref=db.ref('customers/'+number),customer=(await ref.get()).val();
 if(!customer)return {status:404,error:'customer_not_found'};
 const games=ADMIN_GAMES.map(g=>({slug:g.slug,name:g.name,owned:customer.games?.[g.code]===true||(g.slug==='photos-1'&&(customer.games?.['1850']===true||customer.games?.['17007']===true))}));
 if(body.action==='customer-games')return {status:200,ok:true,customer:{phone:number,name:String(customer.name||'لاعب').slice(0,100)},games};
 const game=ADMIN_GAMES.find(g=>g.slug===body.slug);
 if(!game||typeof body.enabled!=='boolean')return {status:422,error:'invalid_game'};
 const updates={};updates['customers/'+number+'/games/'+game.code]=body.enabled?true:null;
 if(!body.enabled&&game.slug==='photos-1')for(const legacy of ['1850','17007'])updates['customers/'+number+'/games/'+legacy]=null;
 const audit=db.ref('adminGameChangesV1').push().key;
 updates['adminGameChangesV1/'+audit]={admin:OWNER_PHONE,phone:number,slug:game.slug,enabled:body.enabled,at:Date.now()};
 if(body.enabled)Object.assign(updates,await trackingUpdates(db,number,[{type:'game',id:game.slug}],'admin'));
 await db.ref().update(updates);
 games.find(g=>g.slug===game.slug).owned=body.enabled;
 return {status:200,ok:true,customer:{phone:number,name:String(customer.name||'لاعب').slice(0,100)},games};
}

async function manageEmailCustomerGames(accounts, store, body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!emailPurchaseKey(email)) return {status:422, error:'invalid_email'};
  const id = sign('email:' + email);
  const account = (await accounts.ref('baynanaEmailAuth/' + id).get()).val();
  if (!hasVerifiedCredential(id, account?.credential)) return {status:404, error:'email_account_not_found'};

  const {games: owned} = await readLibrary(accounts, store, id);
  const games = ADMIN_GAMES.map(({slug,name}) => ({slug, name, owned:owned.includes(slug)}));
  if (body.action === 'set-customer-game') {
    const game = ADMIN_GAMES.find(entry => entry.slug === body.slug);
    if (!game || body.enabled !== true) return {status:422, error:'invalid_game'};
    if (!owned.includes(game.slug)) {
      const at = Date.now();
      const audit = sign('zamn-admin-game:' + id + ':' + game.slug);
      const tracking = await trackingUpdates(accounts, 'email:' + id, [{type:'game',id:game.slug}], 'admin', at);
      await accounts.ref().update({
        ...tracking,
        ['baynanaEmailPlayers/' + id + '/games/' + game.code]:true,
        ['adminGameChangesV1/' + audit]:{admin:ownerEmail,accountId:id,slug:game.slug,enabled:true,at}
      });
      games.find(entry => entry.slug === game.slug).owned = true;
    }
  }
  return {status:200, ok:true, customer:{email,name:String(account.name || 'لاعب').slice(0,100)}, games};
}

module.exports = async function support(req, res) {
  try {
    const origin = req.headers.origin;
    if (origin && !['https://zamn.games', 'https://www.zamn.games', 'http://localhost:8765', 'http://127.0.0.1:8765'].includes(origin)) return reply(res, 403, { error: 'forbidden_origin' });
    if (!['GET', 'POST', 'PATCH'].includes(req.method)) { res.setHeader('Allow', 'GET, POST, PATCH'); return reply(res, 405, { error: 'method_not_allowed' }); }
    const { db, key } = services();
    if (req.method === 'GET') {
      if (req.query?.action === 'baynana-reports') {
        const session = requireOwner(req, key);
        if (!session.baynanaReports || !process.env.ZAMN_SUPPORT_ADMIN_PIN) throw Error('unauthorized');
        const snapshot = await db.ref(REPORTS).orderByKey().limitToLast(100).get();
        const reports = Object.entries(snapshot.val() || {}).reverse().map(([id, value]) => {
          try { return { id, ...unseal(value.sealed, key), createdAt: value.createdAt }; }
          catch { return { id, createdAt: value.createdAt, message: 'تعذّر قراءة البلاغ.' }; }
        });
        return reply(res, 200, { ok: true, reports });
      }
      const accounts = await requireAdmin(req);
      if (req.query?.action === 'customer-mail') {
        const {listCustomerMail} = await import('./_lib/zamn-admin-mail.mjs');
        return reply(res, 200, await listCustomerMail(accounts, req.query.kind, req.query.after));
      }
      if (req.query?.action === 'recovery-requests') {
        const after = req.query?.after || '';
        if (after && (typeof after !== 'string' || !/^[a-f0-9]{64}$/.test(after))) return reply(res, 400, {error:'invalid_cursor'});
        return reply(res, 200, {ok:true, ...await listRecoveryRequests(accounts, after)});
      }
      if (req.query?.action === 'session') return reply(res, 200, { ok: true });
      if (req.query?.action === 'customer-suggestions') return reply(res, 200, { ok: true, customers: await customerSuggestions(db, accounts) });
      if (req.query?.action === 'online-count') {
        const details = req.query.details === '1';
        return reply(res, 200, {ok:true,...await onlinePresence(db, details ? accounts : null)});
      }
      if (req.query?.action === 'stats') return reply(res, 200, { ok: true, stats: await adminStats(db, accounts) });
      if (req.query?.action === 'visitor-sessions') {
        const limit = [20,50,100].includes(Number(req.query?.limit)) ? Number(req.query.limit) : 20;
        const snapshot = await db.ref('analytics/sessionEvents').orderByKey().limitToLast(limit).get();
        const sessions = Object.entries(snapshot.val() || {}).map(([id, values]) => {
          const events = Object.values(values || {}).filter(event => Number.isFinite(event?.at))
            .sort((a,b) => a.at - b.at).slice(-200)
            .map(({at, type, path, target}) => ({at, type, path:String(path || '').split(/[?#]/)[0], target:String(target || '').slice(0,100)}));
          return {id, events, last:events.at(-1)?.at || 0};
        }).sort((a,b) => b.last - a.last);
        return reply(res, 200, {ok:true, sessions});
      }
      const before = String(req.query?.before || '');
      if (before && !/^[-\w]{20}$/.test(before)) return reply(res, 400, { error: 'invalid_cursor' });
      let query = db.ref(BASE + '/messages').orderByKey();
      if (before) query = query.endAt(before);
      const snap = await query.limitToLast(before ? 101 : 100).get();
      const entries = Object.entries(snap.val() || {}).filter(([id]) => id !== before).slice(-100);
      const messages = entries.map(([id, value]) => {
        try { return { id, ...unseal(value.sealed, key), createdAt: value.createdAt, status: value.status === 'done' ? 'done' : 'new', notification: { status: ['accepted', 'failed', 'not_configured', 'pending'].includes(value.notification?.status) ? value.notification.status : 'not_sent' } }; }
        catch { return { id, unavailable: true, createdAt: value.createdAt, status: value.status, message: 'تعذر قراءة هذه الرسالة. راجع مفتاح تشفير الدعم.' }; }
      }).reverse();
      return reply(res, 200, { messages, nextCursor: entries.length === 100 ? entries[0][0] : null });
    }
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return reply(res, 415, { error: 'json_required' });
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return reply(res, 400, { error: 'invalid_json' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(res, 400, { error: 'invalid_json' });
    if (req.method === 'POST' && body.action === 'resend-customer-mail') {
      const accounts = await requireAdmin(req);
      const {resendCustomerMail} = await import('./_lib/zamn-admin-mail.mjs');
      return reply(res, 200, {message: await resendCustomerMail(accounts, req, body.id)});
    }
    if(req.method==='POST'&&['customer-games','set-customer-game'].includes(body.action)){
      const accounts = await requireAdmin(req);
      const result = Object.hasOwn(body,'email') ? await manageEmailCustomerGames(accounts,db,body) : await manageCustomerGames(db,body);
      const {status,...data}=result;
      return reply(res,status,data);
    }
    if (req.method === 'POST' && body.action === 'baynana-report') {
      const bank = require('./_lib/baynana-questions.json');
      const question = bank.find(entry => entry.id === body.questionId);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!question || !message || message.length > 1000) return reply(res, 422, { error: 'invalid_report' });
      const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      const hash = crypto.createHmac('sha256', key).update('baynana-report:' + ip).digest('hex');
      const now = Date.now();
      const bucket = Math.floor(now / 600000);
      const limit = await db.ref(BASE + '/baynanaReportLimits/' + hash).transaction(old => {
        if (old?.bucket === bucket && old.count >= 8) return;
        return { bucket, count: old?.bucket === bucket ? old.count + 1 : 1 };
      });
      if (!limit.committed) return reply(res, 429, { error: 'report_limited' });
      await db.ref(REPORTS).push({
        createdAt: now,
        sealed: seal({ questionId: question.id, category: question.category, points: question.points, message }, key)
      });
      return reply(res, 201, { ok: true });
    }
    if (req.method === 'POST' && body.action === 'admin-login') {
      const configuredPin = process.env.ZAMN_SUPPORT_ADMIN_PIN;
      if (body.baynanaReports !== true || !configuredPin) return reply(res, 403, {error: 'unauthorized'});
      const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      const hash = crypto.createHmac('sha256', key).update('admin:' + ip).digest('hex');
      const now = Date.now();
      const attempt = await db.ref(BASE + '/loginLimits/' + hash).transaction(old => {
        if (!old || now - Number(old.since) >= 15 * 60 * 1000) return { since: now, count: 1 };
        if (Number(old.count) >= 5) return;
        return { since: old.since, count: Number(old.count) + 1 };
      });
      if (!attempt.committed) { res.setHeader('Retry-After', '900'); return reply(res, 429, { error: 'login_limited' }); }
      const supplied = crypto.createHash('sha256').update(digits(body.pin)).digest();
      const expected = crypto.createHash('sha256').update(configuredPin).digest();
      if ('+' + phone(body.phone) !== OWNER_PHONE || !crypto.timingSafeEqual(supplied, expected)) return reply(res, 401, { error: 'invalid_pin' });
      const payload = Buffer.from(JSON.stringify({ phone: OWNER_PHONE, expires: now + 12 * 60 * 60 * 1000, baynanaReports: Boolean(configuredPin) })).toString('base64url');
      const signature = crypto.createHmac('sha256', key).update('session:' + payload).digest('base64url');
      res.setHeader('Set-Cookie', COOKIE + '=' + payload + '.' + signature + '; Max-Age=43200' + cookieOptions(req));
      return reply(res, 200, { ok: true });
    }
    if (req.method === 'POST' && body.action === 'admin-logout') {
      res.setHeader('Set-Cookie', COOKIE + '=; Max-Age=0' + cookieOptions(req));
      return reply(res, 200, { ok: true });
    }
    if (req.method === 'PATCH') {
      const accounts = await requireAdmin(req);
      if (['review-recovery', 'retry-recovery-notification'].includes(body.action)) {
        const {id, requestId, decision} = body;
        if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) ||
            typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestId)) {
          return reply(res, 422, {error:'invalid_request'});
        }
        if (body.action === 'retry-recovery-notification') {
          const notification = await sendRecoveryNotification(recoveryRequestRef(accounts, id), requestId);
          return notification ? reply(res, 200, {ok:true, notification}) : reply(res, 404, {error:'request_not_found'});
        }
        if (!['approved','rejected'].includes(decision)) return reply(res, 422, {error:'invalid_decision'});
        const error = await reviewPhoneRecovery(accounts, db, id, requestId, decision);
        const status = {request_not_found:404, account_not_found:404, no_matching_purchases:404, purchase_unavailable:503}[error] || 409;
        return error ? reply(res, status, {error}) : reply(res, 200, {ok:true, status:decision});
      }
      if (body.action === 'retry-notification') {
        if (!/^[-\w]{20}$/.test(String(body.id || ''))) return reply(res, 400, { error: 'invalid_message' });
        const ref = db.ref(BASE + '/messages/' + body.id);
        const snap = await ref.get();
        if (!snap.exists()) return reply(res, 404, { error: 'not_found' });
        const value = snap.val();
        const notification = await sendNotification(ref, { ...unseal(value.sealed, key), id: body.id, createdAt: value.createdAt });
        return reply(res, 200, { ok: true, notification: { status: notification.status } });
      }
      const ids = [...new Set(Array.isArray(body.ids) ? body.ids : [body.id])];
      if (!ids.length || ids.length > 100 || ids.some(id => typeof id !== 'string' || !/^[-\w]{20}$/.test(id)) || !['new', 'done'].includes(body.status)) return reply(res, 400, { error: 'invalid_message' });
      const snapshots = await Promise.all(ids.map(id => db.ref(BASE + '/messages/' + id).get()));
      if (snapshots.some(snap => !snap.exists())) return reply(res, 404, { error: 'not_found' });
      const updates = Object.fromEntries(ids.map(id => [id + '/status', body.status]));
      await db.ref(BASE + '/messages').update(updates);
      return reply(res, 200, { ok: true });
    }
    if (body.website) return reply(res, 200, { ok: true });
    const name = String(body.name || '').trim(), number = normalizePurchasePhone(body.phone), message = String(body.message || '').trim();
    if (!number) return reply(res, 422, { error: 'invalid_contact_phone' });
    if (!name || name.length > 80 || message.length < 5 || message.length > 2000) return reply(res, 422, { error: 'invalid_fields' });
    const now = Date.now();
    const fingerprint = crypto.createHmac('sha256', key).update(number + '\0' + message.normalize('NFC').replace(/\s+/g, ' ')).digest('hex');
    const phoneHash = crypto.createHmac('sha256', key).update('phone:' + number).digest('hex');
    const phoneLimit = db.ref(BASE + '/limits/' + phoneHash);
    const previous = (await phoneLimit.get()).val();
    // Return the already-saved ticket when a double click or retry repeats a message.
    if (previous?.fingerprint === fingerprint && previous.id && now - Number(previous.at) < 120000) {
      if ((await db.ref(BASE + '/messages/' + previous.id).get()).exists()) return reply(res, 201, { ok: true, id: previous.id });
      if (now - Number(previous.leaseAt || previous.at) < 10000) return reply(res, 409, { error: 'message_processing' });
    }
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const ipHash = crypto.createHmac('sha256', key).update('ip:' + ip).digest('hex');
    const ipLimit = await db.ref(BASE + '/limits/' + ipHash).transaction(old => {
        if (old && now - Number(old.at) < 30000) return;
        return { at: now };
    });
    if (!ipLimit.committed) { res.setHeader('Retry-After', '30'); return reply(res, 429, { error: 'rate_limited' }); }
    const candidate = db.ref(BASE + '/messages').push().key;
    const lease = crypto.randomBytes(16).toString('hex');
    const claim = await phoneLimit.transaction(old => {
      if (old?.fingerprint === fingerprint && old.id && now - Number(old.at) < 120000) {
        if (now - Number(old.leaseAt || old.at) < 10000) return old;
        return { ...old, leaseAt: now, lease };
      }
      if (old && now - Number(old.at) < 30000) return;
      return { at: now, id: candidate, fingerprint, leaseAt: now, lease };
    });
    if (!claim.committed) { res.setHeader('Retry-After', '30'); return reply(res, 429, { error: 'rate_limited' }); }
    const reservation = claim.snapshot.val();
    const ref = db.ref(BASE + '/messages/' + reservation.id);
    if (reservation.lease !== lease) {
      if ((await ref.get()).exists()) return reply(res, 201, { ok: true, id: reservation.id });
      return reply(res, 409, { error: 'message_processing' });
    }
    await ref.transaction(old => old || { createdAt: reservation.at, status: 'new', notification: { status: 'pending' }, sealed: seal({ name, phone: number, message, page: String(body.page || '').slice(0,300) }, key) });
    // Email failure must never turn a saved support message into a failed submission.
    try { await sendNotification(ref, { id: reservation.id, name, phone: number, message, createdAt: reservation.at }); }
    catch { console.error('support notification: dispatch_failed'); }
    return reply(res, 201, { ok: true, id: reservation.id });
  } catch (error) {
    const code = error.message;
    if (code === 'unauthorized') return reply(res, 401, { error: code });
    if (code === 'forbidden') return reply(res, 403, { error: code });
    const mailErrors = {
      mail_invalid: 400, mail_read_denied: 403, mail_not_found: 404, mail_not_retryable: 409,
      mail_no_longer_eligible: 409, mail_rate_limited: 429, mail_read_not_configured: 503,
      mail_send_failed: 503, mail_unavailable: 503
    };
    if (Object.hasOwn(mailErrors, code)) return reply(res, mailErrors[code], {error: code});
    console.error('support endpoint:', code === 'support_not_configured' ? code : 'service_unavailable');
    return reply(res, 503, { error: code === 'support_not_configured' ? code : 'service_unavailable' });
  }
};

module.exports.buildAdminStats = buildAdminStats;
