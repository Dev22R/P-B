const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const prisma = require('../src/config/db');
const { redis } = require('../src/config/redis');

describe('Books API Suite (/api/v1/books)', () => {
  const timestamp = Date.now();
  let testUser = null;
  let userToken = null;
  let createdBookId = null;

  beforeAll(async () => {
    testUser = await prisma.user.create({
      data: {
        name: 'Books Jest Tester',
        email: `book_tester_${timestamp}@example.com`,
        role: 'user'
      }
    });

    const jwtSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_access_key';
    userToken = jwt.sign(
      { userId: testUser.id, email: testUser.email, role: testUser.role },
      jwtSecret,
      { expiresIn: '1h' }
    );
  });

  afterAll(async () => {
    if (createdBookId) {
      await prisma.auditLog.deleteMany({ where: { entityId: createdBookId } }).catch(() => {});
      await prisma.book.delete({ where: { id: createdBookId } }).catch(() => {});
    }
    if (testUser) {
      await prisma.auditLog.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {});
    }
    await prisma.$disconnect();
    await redis.quit();
  });

  describe('POST /api/v1/books (Create Book)', () => {
    it('should return 401 if unauthenticated', async () => {
      const res = await request(app)
        .post('/api/v1/books')
        .send({ name: 'Unauthorized Book', price: 100 });

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 400 if book name is missing', async () => {
      const res = await request(app)
        .post('/api/v1/books')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ price: 100 });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Book name is required');
    });

    it('should return 400 if book price is negative or invalid', async () => {
      const res = await request(app)
        .post('/api/v1/books')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Invalid Price Book', price: -50 });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('valid book price');
    });

    it('should successfully create a book and attach creator info', async () => {
      const res = await request(app)
        .post('/api/v1/books')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          name: `Jest Book ${timestamp}`,
          price: 399
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.name).toBe(`Jest Book ${timestamp}`);
      expect(res.body.data.price).toBe(399);
      expect(res.body.data.user.email).toBe(testUser.email);

      createdBookId = res.body.data.id;
    });
  });

  describe('GET /api/v1/books (Get All Books & Redis Cache)', () => {
    it('should retrieve list of books with pagination', async () => {
      const res = await request(app).get('/api/v1/books?page=1&limit=5');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.total).toBeGreaterThanOrEqual(1);
    });

    it('should serve cached books from Redis on repeated request', async () => {
      const start = Date.now();
      const res = await request(app).get('/api/v1/books?page=1&limit=5');
      const duration = Date.now() - start;

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(duration).toBeLessThan(100); // Super fast cache hit
    });
  });

  describe('GET /api/v1/books/:id (Get Book By ID)', () => {
    it('should return 404 for a non-existent book ID', async () => {
      const res = await request(app).get('/api/v1/books/00000000-0000-0000-0000-000000000000');

      expect(res.statusCode).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should retrieve existing book details by ID', async () => {
      const res = await request(app).get(`/api/v1/books/${createdBookId}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(createdBookId);
      expect(res.body.data.name).toBe(`Jest Book ${timestamp}`);
    });
  });

  describe('PATCH /api/v1/books/:id (Update Book)', () => {
    it('should successfully update book price', async () => {
      const res = await request(app)
        .patch(`/api/v1/books/${createdBookId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ price: 499 });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.price).toBe(499);
    });

    it('should return 400 if no update fields are passed', async () => {
      const res = await request(app)
        .patch(`/api/v1/books/${createdBookId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({});

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('DELETE /api/v1/books/:id (Delete Book)', () => {
    it('should delete book and return 200', async () => {
      const res = await request(app)
        .delete(`/api/v1/books/${createdBookId}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should return 404 when querying the deleted book', async () => {
      const res = await request(app).get(`/api/v1/books/${createdBookId}`);

      expect(res.statusCode).toBe(404);
      expect(res.body.success).toBe(false);

      createdBookId = null; // already deleted
    });
  });
});

