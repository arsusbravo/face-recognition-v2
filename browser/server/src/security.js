import crypto from 'node:crypto';
import { config } from './config.js';

function digest(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function safeEqual(a, b) {
  return crypto.timingSafeEqual(digest(a), digest(b));
}

/**
 * HTTP Basic Auth for the whole app (SPA, /api, /photos): the same login prompt
 * the old Caddy setup gave. Refuses to start without a password unless
 * AUTH_DISABLED=true (local development only).
 */
export function basicAuth() {
  const { disabled, username, password } = config.auth;
  if (disabled) {
    console.warn('AUTH_DISABLED=true: the app is running WITHOUT authentication.');
    return (req, res, next) => next();
  }
  if (!password) {
    throw new Error('AUTH_PASSWORD is not set. Set it in .env (or AUTH_DISABLED=true for local development).');
  }

  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, encoded] = header.split(' ');
    if (scheme === 'Basic' && encoded) {
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const sep = decoded.indexOf(':');
      const user = sep >= 0 ? decoded.slice(0, sep) : '';
      const pass = sep >= 0 ? decoded.slice(sep + 1) : '';
      // Evaluate both comparisons so timing doesn't reveal which one failed.
      const userOk = safeEqual(user, username);
      const passOk = safeEqual(pass, password);
      if (userOk && passOk) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Face Recognition", charset="UTF-8"');
    res.status(401).json({ message: 'Authentication required.' });
  };
}

/**
 * CORS/CSRF guard for /api: requests that carry an Origin header must come from
 * an allowed origin (default https://$DOMAIN). Same-origin requests from the SPA
 * either send no Origin (GET) or the app's own origin, which is always allowed.
 */
export function originGuard() {
  const allowed = new Set(config.allowedOrigins);

  return (req, res, next) => {
    const origin = req.headers.origin;
    res.vary('Origin');
    if (!origin) return next();

    const ownOrigin = `${req.protocol}://${req.get('host')}`;
    if (origin !== ownOrigin && !allowed.has(origin)) {
      return res.status(403).json({ message: 'Origin not allowed.' });
    }

    if (allowed.has(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Credentials', 'true');
    }
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      return res.sendStatus(204);
    }
    next();
  };
}
