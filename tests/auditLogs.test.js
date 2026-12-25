const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const prisma = require('../src/config/db');
const { redis } = require('../src/config/redis');

describe('Audit Logs API Suite (/api/v1/audit-logs)', () => {
  const timestamp = Date.now();
  let adminUser = null;
  let regularUser = null;
  let adminToken = null;
  let userToken = null;
  let sampleAuditLogId = null;

  beforeAll(async () => {
    adminUser = await prisma.user.create({
      data: {
        name: 'Admin Jest Tester',
        email: `admin_jest_${timestamp}@example.com`,
        role: 'admin'
      }
    });

    regularUser = await prisma.user.create({
      data: {
        name: 'Regular Jest Tester',
        email: `regular_jest_${timestamp}@example.com`,
        role: 'user'
      }
    });

    const jwtSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_access_key';
    adminToken = jwt.sign(
      { userId: adminUser.id, email: adminUser.email, role: adminUser.role },
      jwtSecret,
      { expiresIn: '1h' }
    );
    userToken = jwt.sign(
      { userId: regularUser.id, email: regularUser.email, role: regularUser.role },
      jwtSecret,
      { expiresIn: '1h' }
    );

    // Create a sample audit log entry
    const log = await prisma.auditLog.create({
      data: {
        userId: adminUser.id,
        action: 'CREATE_BOOK',
        entity: 'Book',
        metadata: { title: 'Test Audit Book' },
        ipAddress: '127.0.0.1'
      }
    });
    sampleAuditLogId = log.id;
  });

  afterAll(async () => {
    if (adminUser) {
      await prisma.auditLog.deleteMany({ where: { userId: adminUser.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: adminUser.id } }).catch(() => {});
    }
    if (regularUser) {
      await prisma.user.delete({ where: { id: regularUser.id } }).catch(() => {});
    }
    await prisma.$disconnect();
    await redis.quit();
  });

  describe('RBAC Authorization', () => {
    it('should return 401 if unauthenticated', async () => {
      const res = await request(app).get('/api/v1/audit-logs');

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 403 Forbidden when accessed by a regular user', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Insufficient permissions');
    });
  });

  describe('GET /api/v1/audit-logs (Admin Access)', () => {
    it('should return paginated audit logs for admin', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.pagination).toBeDefined();
    });
  });

  describe('GET /api/v1/audit-logs/:id', () => {
    it('should return 404 for a non-existent audit log ID', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should return audit log details enriched with user info', async () => {
      const res = await request(app)
        .get(`/api/v1/audit-logs/${sampleAuditLogId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(sampleAuditLogId);
      expect(res.body.data.user).toBeDefined();
      expect(res.body.data.user.email).toBe(adminUser.email);
      expect(res.body.data.action).toBe('CREATE_BOOK');
    });
  });
});

