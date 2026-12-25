const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/db');
const { redis } = require('../src/config/redis');

describe('Authentication API Suite (/api/v1/auth)', () => {
  const timestamp = Date.now();
  const testUserData = {
    name: 'Jest Auth Tester',
    email: `jest_auth_${timestamp}@example.com`,
    password: 'SecurePassword123!'
  };

  let createdUserId = null;
  let accessToken = null;
  let refreshToken = null;

  afterAll(async () => {
    if (createdUserId) {
      await prisma.auditLog.deleteMany({ where: { userId: createdUserId } }).catch(() => {});
      await prisma.user.delete({ where: { id: createdUserId } }).catch(() => {});
    }
    await prisma.$disconnect();
    await redis.quit();
  });

  describe('POST /api/v1/auth/signup', () => {
    it('should successfully register a new user with dual tokens', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send(testUserData);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(testUserData.email);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();

      createdUserId = res.body.data.user.id;
      accessToken = res.body.data.accessToken;
      refreshToken = res.body.data.refreshToken;

      // Verify cookies set
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      expect(cookies.some((c) => c.includes('token='))).toBe(true);
      expect(cookies.some((c) => c.includes('refreshToken='))).toBe(true);
    });

    it('should return 409 Conflict if email is already registered', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send(testUserData);

      expect(res.statusCode).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already exists');
    });

    it('should return 400 Bad Request if required fields are missing', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send({ email: 'incomplete@example.com' });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 400 if password is less than 6 characters', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send({
          name: 'Short Pass',
          email: `short_${timestamp}@example.com`,
          password: '123'
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('at least 6 characters');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('should successfully login user with correct credentials', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUserData.email,
          password: testUserData.password
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.user.email).toBe(testUserData.email);

      // Update tokens
      accessToken = res.body.data.accessToken;
      refreshToken = res.body.data.refreshToken;
    });

    it('should return 401 Unauthorized with incorrect password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUserData.email,
          password: 'WrongPassword999'
        });

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid email or password');
    });

    it('should return 401 Unauthorized for non-existent email', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'nonexistent_user@example.com',
          password: 'SomePassword123'
        });

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/auth/me (Protected Route)', () => {
    it('should return 401 if no token is provided', async () => {
      const res = await request(app).get('/api/v1/auth/me');

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return user profile when valid Bearer token is provided', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(testUserData.email);
      expect(res.body.data.user.id).toBe(createdUserId);
    });
  });

  describe('POST /api/v1/auth/refresh-token (Refresh Token Rotation)', () => {
    let newRefreshToken = null;

    it('should exchange valid refresh token for fresh access & rotated refresh token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh-token')
        .send({ refreshToken });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.refreshToken).not.toBe(refreshToken);

      newRefreshToken = res.body.data.refreshToken;
      accessToken = res.body.data.accessToken;
    });

    it('should reject reuse of old rotated refresh token (Replay protection)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh-token')
        .send({ refreshToken }); // Old revoked token

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should update refreshToken variable to latest', () => {
      refreshToken = newRefreshToken;
      expect(refreshToken).toBeDefined();
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('should logout and invalidate refresh token in database', async () => {
      const res = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify DB refresh token is null
      const userInDb = await prisma.user.findUnique({ where: { id: createdUserId } });
      expect(userInDb.refreshToken).toBeNull();
    });

    it('should fail when attempting to refresh token after logout', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh-token')
        .send({ refreshToken });

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });
});

