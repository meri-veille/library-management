const crypto = require('node:crypto');
const express = require('express');

const COOKIE_NAME = 'library_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const PASSWORD_KEY_LENGTH = 64;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString('hex');
}

function routerFor(db, options = {}) {
  const router = express.Router();
  const secret = Buffer.from(options.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'));
  const secureCookie = process.env.NODE_ENV === 'production' ? '; Secure' : '';

  function getSession(req) {
    const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME}=`));
    if (!cookie) return null;
    let token;
    try {
      token = decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1));
    } catch {
      return null;
    }
    const [sessionId, expires, signature] = token.split('.');
    if (!/^[a-f0-9]{64}$/.test(sessionId || '') || !/^\d+$/.test(expires || '') || !signature) return null;
    if (Number(expires) <= Math.floor(Date.now() / 1000)) return null;
    const payload = `${sessionId}.${expires}`;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest();
    let received;
    try {
      received = Buffer.from(signature, 'base64url');
    } catch {
      return null;
    }
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;
    const session = db.prepare(`
      SELECT s.id AS session_id, a.id, a.username
      FROM admin_sessions s JOIN admins a ON a.id = s.admin_id
      WHERE s.id = ? AND s.expires_at > ?
    `).get(sessionId, Math.floor(Date.now() / 1000));
    return session || null;
  }

  function setSession(res, admin) {
    const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
    const sessionId = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(Math.floor(Date.now() / 1000));
    db.prepare('INSERT INTO admin_sessions (id, admin_id, expires_at) VALUES (?, ?, ?)')
      .run(sessionId, admin.id, expires);
    const payload = `${sessionId}.${expires}`;
    const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${payload}.${signature}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secureCookie}`);
  }

  function clearSession(res) {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secureCookie}`);
  }

  router.get('/status', (req, res) => {
    const session = getSession(req);
    const setupRequired = db.prepare('SELECT COUNT(*) AS count FROM admins').get().count === 0;
    res.json({
      setup_required: setupRequired,
      authenticated: Boolean(session),
      username: session ? session.username : null
    });
  });

  router.post('/setup', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || username.trim().length < 3 || username.trim().length > 60) {
      return res.status(400).json({ error: 'Username must be between 3 and 60 characters.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const createAdmin = db.transaction(() => {
      if (db.prepare('SELECT COUNT(*) AS count FROM admins').get().count > 0) return null;
      const result = db.prepare('INSERT INTO admins (username, password_hash, password_salt) VALUES (?, ?, ?)')
        .run(username.trim(), passwordHash, salt);
      return db.prepare('SELECT id, username FROM admins WHERE id = ?').get(result.lastInsertRowid);
    });
    let admin;
    try {
      admin = createAdmin();
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ error: 'An administrator account already exists.' });
      }
      throw error;
    }
    if (!admin) return res.status(409).json({ error: 'Administrator setup has already been completed.' });
    setSession(res, admin);
    return res.status(201).json({ authenticated: true, username: admin.username });
  });

  router.post('/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 128) {
      return res.status(400).json({ error: 'Enter your username and password.' });
    }
    const admin = db.prepare('SELECT id, username, password_hash, password_salt FROM admins WHERE username = ?')
      .get(username.trim());
    const salt = admin ? admin.password_salt : 'librarydesk-invalid-user-salt';
    const expected = admin ? Buffer.from(admin.password_hash, 'hex') : Buffer.alloc(PASSWORD_KEY_LENGTH);
    const received = Buffer.from(hashPassword(password, salt), 'hex');
    if (!admin || !crypto.timingSafeEqual(received, expected)) {
      return res.status(401).json({ error: 'Username or password is incorrect.' });
    }
    setSession(res, admin);
    return res.json({ authenticated: true, username: admin.username });
  });

  router.post('/logout', (req, res) => {
    const session = getSession(req);
    if (session) db.prepare('DELETE FROM admin_sessions WHERE id = ?').run(session.session_id);
    clearSession(res);
    return res.json({ authenticated: false });
  });

  function requireAuth(req, res, next) {
    const session = getSession(req);
    if (!session) return res.status(401).json({ error: 'Please sign in to continue.' });
    req.authenticatedAdmin = { id: session.id, username: session.username };
    return next();
  }

  return { router, requireAuth };
}

module.exports = routerFor;
