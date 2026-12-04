const { BUNDLES } = require('./activation-catalog');
const catalog = require('./zamn-stream-catalog.json');
const { decode, key } = require('./activation-tracking');

const metric = () => ({today:0, week:0, month:0, total:0});
const periodsList = ['today','week','month','total'];

function buildActivationStats(receipts, games, periods, resolveCustomer, streamOrders) {
  const offer = catalog['new-games-offer'];
  const bundles = [
    ...['complete','seven','classic','new','duo'].map(id => Object.values(BUNDLES).find(bundle => bundle.id === id)),
    {id:'new-games-offer', name:offer.reviewName || offer.name, games:offer.games}
  ].map(({id,name,games}) => ({id,name,gameCount:games.length,counts:metric()}));
  const gameRows = games.map(({slug,name}) => ({id:slug,name,counts:metric()}));
  const rows = {bundle:new Map(bundles.map(row=>[row.id,row])), game:new Map(gameRows.map(row=>[row.id,row]))};
  const entries = new Map();
  const result = {
    bundles, games:gameRows, entries:[], bundleActivations:metric(), gameActivations:metric(),
    bundlePeople:metric(), gamePeople:metric(), firstRecordedAt:null, unreadable:0, periods
  };

  function add(activation, firstAt, lastAt) {
    const row = rows[activation.type]?.get(activation.id);
    const customer = resolveCustomer(activation.phone);
    if (!row || !customer || customer.isAdmin) return;
    const identity = customer.id + ':' + activation.type + ':' + activation.id;
    const previous = entries.get(identity);
    const entry = {
      customerId:customer.id, phone:customer.phone, email:customer.email, name:customer.name,
      type:activation.type, id:activation.id, label:row.name, gameCount:row.gameCount || 1,
      firstAt:firstAt || null, lastAt:lastAt || firstAt || null,
      source:activation.source, lastSource:activation.lastSource || activation.source
    };
    if (!previous) {
      entries.set(identity, entry);
      return;
    }
    if (entry.firstAt && (!previous.firstAt || entry.firstAt < previous.firstAt)) {
      previous.firstAt = entry.firstAt;
      previous.source = entry.source;
    }
    if (entry.lastAt && entry.lastAt > (previous.lastAt || 0)) {
      previous.lastAt = entry.lastAt;
      previous.lastSource = entry.lastSource;
    }
  }

  const validTime = at => Number.isFinite(at) && at > 0 && at <= periods.now + 300000;
  const encryptionKey = receipts.length ? key() : null;
  for (const receipt of receipts) {
    try {
      const entry = decode(receipt, encryptionKey);
      const first = Number(receipt.firstAt);
      const last = Number(receipt.lastAt);
      if (validTime(first)) add(entry, first, validTime(last) ? last : first);
    } catch {
      result.unreadable++;
    }
  }
  for (const {accountId, purchase} of streamOrders) {
    if (typeof purchase?.product !== 'string') continue;
    const slug = purchase.product;
    const id = slug.startsWith('bundle-') ? slug.slice(7) : slug;
    const type = rows.bundle.has(id) ? 'bundle' : 'game';
    const at = validTime(purchase.activatedAt) ? purchase.activatedAt : null;
    add({phone:'email:'+accountId, type, id, source:'stream'}, at, at);
  }

  const distinct = {
    bundle:Object.fromEntries(periodsList.map(period=>[period,new Set()])),
    game:Object.fromEntries(periodsList.map(period=>[period,new Set()]))
  };
  for (const entry of entries.values()) {
    const totals = entry.type === 'bundle' ? result.bundleActivations : result.gameActivations;
    const row = rows[entry.type].get(entry.id);
    for (const period of periodsList) {
      if (period !== 'total' && (!entry.firstAt || entry.firstAt < periods[period])) continue;
      totals[period]++;
      row.counts[period]++;
      distinct[entry.type][period].add(entry.customerId);
    }
    if (entry.firstAt) result.firstRecordedAt = Math.min(result.firstRecordedAt || entry.firstAt, entry.firstAt);
  }

  result.bundlePeople = Object.fromEntries(periodsList.map(period=>[period,distinct.bundle[period].size]));
  result.gamePeople = Object.fromEntries(periodsList.map(period=>[period,distinct.game[period].size]));
  result.entries = [...entries.values()].sort((a,b)=>(b.firstAt || 0)-(a.firstAt || 0));
  return result;
}

module.exports = { buildActivationStats };
