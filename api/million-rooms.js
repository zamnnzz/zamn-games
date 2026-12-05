const upstream = 'https://zamn-million-demo-1024.oaturgmi.chatgpt.site';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const methods = { command: ['POST'], signal: ['GET', 'POST'], sync: ['POST'] };

module.exports = async function millionRooms(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const { room, operation, after } = req.query || {};
  const { method, headers } = req;
  if (headers.origin && headers.origin !== 'https://' + headers.host && headers.origin !== 'http://' + headers.host) {
    return res.status(403).json({ error: 'origin' });
  }
  let path = '/api/rooms';
  const forward = {};
  if (room === undefined) {
    if (method !== 'POST' || operation !== undefined || after !== undefined) {
      return res.status(405).json({ error: 'method' });
    }
  } else {
    const allowed = operation === undefined ? ['GET'] : Object.hasOwn(methods, operation) ? methods[operation] : [];
    if (typeof room !== 'string' || !uuid.test(room) || !allowed.includes(method)) {
      return res.status(400).json({ error: 'route' });
    }
    if (!/^Bearer [\w-]{64}$/.test(headers.authorization || '')) {
      return res.status(401).json({ error: 'room_token' });
    }
    forward.authorization = headers.authorization;
    path += '/' + room + (operation ? '/' + operation : '');
    if (after !== undefined) {
      if (operation !== 'signal' || method !== 'GET' || typeof after !== 'string' || !/^\d{1,15}$/.test(after)) {
        return res.status(400).json({ error: 'cursor' });
      }
      path += '?after=' + after;
    }
  }
  const body = room !== undefined && method === 'POST'
    ? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}))
    : undefined;
  if (body && Buffer.byteLength(body) > 64000) return res.status(413).json({ error: 'body' });
  if (body) forward['Content-Type'] = 'application/json';
  try {
    // Only room requests and room tokens reach the current game server.
    const response = await fetch(upstream + path, {
      method, headers: forward, body, redirect: 'error', signal: AbortSignal.timeout(7000)
    });
    const result = await response.json();
    return res.status(response.status).json(result);
  } catch {
    return res.status(502).json({ error: 'rooms_unavailable' });
  }
};
