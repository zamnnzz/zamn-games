const {trackingUpdates}=require('./_lib/activation-tracking');
const {CODES,BUNDLES}=require('./_lib/activation-catalog');
const admin = require("firebase-admin");
const {normalizeEmail,purchasePath}=require("./_lib/email-purchases");

const PRODUCT_GAMES = {"1786902649":["506070"],"769912795":["1950"],"1919105503":["116677"],"1743830549":["20026"],"1190070368":["20066"],"1311241515":["19009"],"2017869223":["140004"],"932315838":["119900"],"1490828167":["191909"],"967171060":["109010"],"513710394":["203040"],"893537775":["1950","116677","191909","140004","20066","19009","119900"],"1029842905":["191909","20066","19009","20026"],"1738957153":["1950","116677"],"130244934":["1950","116677","140004","119900"],"1077969731":["224433"]};

PRODUCT_GAMES["906015293"]=Object.values(CODES);
const PRODUCT_BUNDLES={"906015293":"complete","893537775":"seven","130244934":"classic","1029842905":"new","1738957153":"duo"};
const NAME_GAMES = [
  [/باقة جميع الألعاب|باقة جميع الالعاب|باقة 12/u,Object.values(CODES)],
  [/^(?:لعبة )?زوم$/u, ["224433"]],
  [/من سيربح المليون|لعبة المليون/u, ["506070"]],
  [/باقة 7 العاب تفاعلية/u, ["1950", "116677", "140004", "119900", "19009", "191909", "20066"]],
  [/باقة 4 العاب.*الجديدة/u, ["19009", "20026", "191909", "20066"]],
  [/^باقة 4 العاب$/u, ["1950", "116677", "140004", "119900"]],
  [/حروف مع عزيز.*تحدي الصور/u, ["1950", "116677"]],
  [/خمن الشخصية/u, ["203040"]],
  [/حروف/u, ["1950"]],
  [/تحدي.*صور|خمن.*صور/u, ["116677"]],
  [/فوازير/u, ["20026"]],
  [/خمن الرابط/u, ["20066"]],
  [/فاميلي فيود/u, ["19009"]],
  [/الأطرش|الاطرش/u, ["140004"]],
  [/توب تن/u, ["119900"]],
  [/من أنا|من انا/u, ["191909"]],
  [/الجواب المجهول/u, ["109010"]]
];

function send(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function normalizePhone(value) {
  let phone = String(value || "").replace(/[^0-9]/g, "");
  if (phone.startsWith("00")) phone = phone.slice(2);
  if (phone.startsWith("05") && phone.length === 10) phone = "966" + phone.slice(1);
  if (phone.startsWith("5") && phone.length === 9) phone = "966" + phone;
  return phone;
}

function gamesForItem(item) {
  const productId = String(item?.product?.id || item?.product_id || "");
  if (PRODUCT_GAMES[productId]) return PRODUCT_GAMES[productId];
  const name = String(item?.name || item?.product?.name || "").trim();
  const match = NAME_GAMES.find(([pattern]) => pattern.test(name));
  return match ? match[1] : [];
}

function getApp() {
  if (admin.apps.length) return admin.app();
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: "https://zamn-games-default-rtdb.europe-west1.firebasedatabase.app"
  });
}

module.exports = async function activateOrder(req, res) {
  if (req.method !== "POST") return send(res, 405, { ok: false, error: "method_not_allowed" });

  const expected = process.env.ZAMN_ACTIVATION_SECRET || "";
  const supplied = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!expected || supplied !== expected) return send(res, 401, { ok: false, error: "unauthorized" });

  const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
  if (body.status !== "completed") return send(res, 422, { ok: false, error: "order_not_completed" });

  const phone = normalizePhone(body.phone);
  if (phone.length < 10 || phone.length > 15) return send(res, 422, { ok: false, error: "invalid_phone" });

  const items = Array.isArray(body.items) ? body.items : [];
  const gameCodes = [...new Set(items.flatMap(gamesForItem))];
  if (!gameCodes.length) return send(res, 422, { ok: false, error: "unmapped_products" });

  const orderId = String(body.order_id || "").replace(/[^0-9A-Za-z_-]/g, "");
  if (!orderId) return send(res, 422, { ok: false, error: "invalid_order_id" });

  getApp();
  const updates = {};
  for (const code of gameCodes) updates[`customers/${phone}/games/${code}`] = true;
  updates[`customers/${phone}/purchases/${orderId}`] = {
    gameCodes,
    source: "salla",
    activatedAt: admin.database.ServerValue.TIMESTAMP
  };
  const email = normalizeEmail(body.email || body.customer?.email);
  if (email) updates[purchasePath(email) + '/' + orderId] = { gameCodes };
  const subjects=[];
  for(const item of items){
    const productId=String(item?.product?.id||item?.product_id||'');
    const bundle=PRODUCT_BUNDLES[productId]||Object.values(BUNDLES).find(b=>{const list=gamesForItem(item);return list.length===b.games.length&&b.games.every(g=>list.includes(CODES[g]));})?.id;
    if(bundle)subjects.push({type:'bundle',id:bundle});
    else for(const code of gamesForItem(item)){const slug=Object.keys(CODES).find(g=>CODES[g]===code);if(slug)subjects.push({type:'game',id:slug});}
  }
  const unique=[...new Map(subjects.map(s=>[s.type+':'+s.id,s])).values()];
  Object.assign(updates,await trackingUpdates(admin.database(),phone,unique,'order'));
  await admin.database().ref().update(updates);

  return send(res, 200, { ok: true, order_id: orderId, activated_games: gameCodes });
};
