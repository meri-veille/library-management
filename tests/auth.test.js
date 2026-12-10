const request = require('supertest');
const { createApp } = require('../src/app');

describe('Administrator authentication', () => {
  let app;
  let db;

  beforeEach(() => {
    app = createApp({ databasePath: ':memory:', sessionSecret: 'test-session-secret' });
    db = app.locals.db;
  });

  afterEach(() => db.close());

  test('requires a one-time administrator setup before accessing library data', async () => {
    const guest = request.agent(app);
    await guest.get('/api/auth/status').expect(200).expect((res) => {
      expect(res.body).toMatchObject({ setup_required: true, authenticated: false });
    });
    await guest.get('/api/books').expect(401);

    const response = await guest.post('/api/auth/setup').send({
      username: 'library-admin', password: 'a-secure-password'
    }).expect(201);
    expect(response.body).toMatchObject({ authenticated: true, username: 'library-admin' });
    expect(db.prepare('SELECT password_hash FROM admins').get().password_hash).not.toBe('a-secure-password');
    await guest.get('/api/books').expect(200);
    await request(app).post('/api/auth/setup').send({
      username: 'another-admin', password: 'another-secure-password'
    }).expect(409);
  });

  test('logs in with valid credentials and logs out, revoking API access', async () => {
    await request(app).post('/api/auth/setup').send({
      username: 'library-admin', password: 'a-secure-password'
    }).expect(201);

    const user = request.agent(app);
    await user.post('/api/auth/login').send({
      username: 'library-admin', password: 'incorrect-password'
    }).expect(401);
    await user.post('/api/auth/login').send({
      username: 'library-admin', password: 'a-secure-password'
    }).expect(200);
    await user.get('/api/dashboard/stats').expect(200);
    await user.post('/api/auth/logout').expect(200);
    await user.get('/api/dashboard/stats').expect(401);
    await user.get('/api/auth/status').expect(200).expect((res) => {
      expect(res.body.authenticated).toBe(false);
    });
  });

  test('validates administrator setup credentials', async () => {
    const response = await request(app).post('/api/auth/setup').send({
      username: 'ab', password: 'short'
    }).expect(400);
    expect(response.body.error).toContain('Username must');
  });
});
