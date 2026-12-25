const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/db');
const { redis } = require('../src/config/redis');

describe('Health & Root API Endpoints', () => {
  afterAll(async () => {
    await prisma.$disconnect();
    await redis.quit();
  });

  it('GET / - should return welcome message and available endpoints', async () => {
    const res = await request(app).get('/');

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.endpoints).toBeDefined();
    expect(res.body.endpoints.version).toBe('v1');
    expect(res.body.endpoints.baseUrl).toBe('/api/v1');
  });

  it('GET /api/v1/health - should return healthy server and DB status', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('healthy');
    expect(res.body.data.services.database.status).toBe('connected');
    expect(res.body.data.timestamp).toBeDefined();
  });

  it('GET /api/health - should maintain backward compatibility', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('healthy');
  });

  it('GET /api/v1/non-existent-route - should return 404 Not Found', async () => {
    const res = await request(app).get('/api/v1/non-existent-route');

    expect(res.statusCode).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route not found');
  });
});
