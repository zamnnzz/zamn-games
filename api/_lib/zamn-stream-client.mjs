const api = 'https://stream-app-service.streampay.sa/api/v2';

export const uuid = value => typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);
export const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

export function priceInHalalas(value) {
  const match = /^(\d{1,9})(?:\.(\d{1,2})0*)?$/.exec(String(value));
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null;
}

export async function stream(config, path, body, signal = AbortSignal.timeout(12000)) {
  const response = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-api-key': config.key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error', signal
  });
  if (!response.ok) {
    const error = new Error('Stream API request failed');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export function checkoutUrl(value) {
  if (typeof value !== 'string') return false;
  const url = new URL(value);
  return url.origin === 'https://streampay.sa' && !url.username && !url.password &&
    /^\/(?:s|ds)\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
}
