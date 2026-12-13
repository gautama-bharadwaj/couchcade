// Behind a reverse proxy or tunnel (Cloudflare Tunnel, Caddy, nginx), requests arrive from the
// proxy, not from the phone. Two things then need the proxy's headers:
//
//   - the QR code and join link must use the public https address the TV was opened on, not the
//     server's LAN address, which phones on another network can't reach;
//   - rate limits must count the real visitor's address, not the proxy's.
//
// Forwarded headers are only believed from a proxy on this machine (cloudflared, or Caddy/nginx
// on the same host, connect from 127.0.0.1 / ::1), or from anywhere with TRUST_PROXY=1 (a proxy in
// another container). Otherwise anyone could send them.
//
// PUBLIC_URL (e.g. https://play.example.com) is used whenever the TV was opened through the proxy
// or on that host name. A TV opened on the LAN address still gets the LAN address, so local play
// stays local and fast even on a server that is also online.

const LOOPBACK = /^(127\.|::1$|::ffff:127\.)/;
const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$|^\[[0-9a-f:.]+\](:\d{1,5})?$/i;

const first = (v) => String(Array.isArray(v) ? v[0] : v ?? '').split(',')[0].trim();

/** Did this request come through a proxy we believe? */
export function trustedProxy(req, trustAll = false) {
  return trustAll || LOOPBACK.test(req.socket.remoteAddress ?? '');
}

/** True if the request carries any proxy's forwarding headers (trusted or not). */
export function forwarded(req) {
  const h = req.headers;
  return Boolean(h['x-forwarded-for'] || h['cf-connecting-ip'] || h['x-forwarded-host'] || h['x-forwarded-proto'] || h.forwarded);
}

/** The visitor's address: the proxy's word for it when the proxy is trusted, else the socket's. */
export function clientIp(req, trustAll = false) {
  const remote = req.socket.remoteAddress ?? '?';
  if (!trustedProxy(req, trustAll)) return remote;
  return first(req.headers['cf-connecting-ip']) || first(req.headers['x-forwarded-for']) || remote;
}

/** 'https://play.example.com/x/' -> 'https://play.example.com/x/' (always ending in /), or null. */
export function cleanPublicUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `${u.origin}${u.pathname.replace(/\/*$/, '/')}`;
  } catch {
    return null;
  }
}

/**
 * The public base URL phones should use for this request ('https://play.example.com/'), or null
 * when the TV was opened on the LAN, in which case the caller uses the LAN address as before.
 */
export function publicBase(req, { publicUrl = null, trustAll = false } = {}) {
  const host = first(req.headers.host).toLowerCase();
  const viaProxy = trustedProxy(req, trustAll) && forwarded(req);
  if (publicUrl && (viaProxy || host === new URL(publicUrl).host.toLowerCase())) return publicUrl;
  if (!viaProxy) return null;
  const fwdHost = first(req.headers['x-forwarded-host']) || host;
  const proto = first(req.headers['x-forwarded-proto']).toLowerCase() === 'http' ? 'http' : 'https';
  return HOST_RE.test(fwdHost) ? `${proto}://${fwdHost}/` : null;
}
