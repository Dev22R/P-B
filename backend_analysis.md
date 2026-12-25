# 📦 Backend Project Analysis — `c:\P-b`

## 🏗️ Project Overview

| Property | Value |
|---|---|
| **Name** | `p-b` (Book Rental Backend) |
| **Runtime** | Node.js (CommonJS) |
| **Framework** | Express.js v5 |
| **Primary DB** | PostgreSQL (via Prisma ORM) |
| **Secondary DB** | MongoDB (via Mongoose — imported but usage TBD) |
| **Push Notifications** | Firebase Admin SDK |
| **Auth** | JWT + bcryptjs + httpOnly Cookies |
| **Background Jobs** | node-cron |
| **Port** | `5000` (default) |

---

## 📁 Project Structure

```
c:\P-b\
├── server.js               # Entry point — starts server, connects DB, starts cron
├── package.json
├── .env / .env.example
├── postman_collection.json # Ready-to-use Postman collection
├── prisma/
│   └── schema.prisma       # PostgreSQL DB schema
└── src/
    ├── app.js              # Express app setup (middlewares, routes, error handlers)
    ├── config/
    │   ├── db.js           # Prisma client singleton
    │   ├── firebase.js     # Firebase Admin initialization
    │   └── serviceAccountKey.json
    ├── routes/
    │   ├── index.js        # Root API router
    │   ├── auth.routes.js  # Auth routes
    │   └── health.routes.js
    ├── controllers/
    │   ├── auth.controller.js
    │   └── health.controller.js
    ├── middlewares/
    │   ├── auth.middleware.js    # JWT auth (cookie + Bearer header)
    │   ├── error.middleware.js   # Global error + 404 handler
    │   └── logger.middleware.js  # Request logger
    ├── modules/
    │   ├── books/
    │   │   ├── books.routes.js
    │   │   ├── books.controller.js
    │   │   ├── books.middleware.js   # Validation
    │   │   ├── books.service.js      # Business logic
    │   │   └── index.js
    │   ├── purchases/
    │   │   ├── purchases.routes.js
    │   │   ├── purchases.controller.js
    │   │   ├── purchases.middleware.js
    │   │   ├── purchases.service.js
    │   │   └── index.js
    │   └── notifications/
    │       ├── notifications.routes.js
    │       ├── notifications.controller.js
    │       ├── notifications.service.js
    │       └── index.js
    ├── jobs/
    │   └── rentalReminder.job.js   # Cron job (every 5 min)
    └── utils/
        ├── apiResponse.js   # Standardized response class
        └── apiError.js      # Custom error class
```

---

## 🗄️ Database Schema (Prisma + PostgreSQL)

### Models

```mermaid
erDiagram
    User {
        String id PK
        String name
        String email UK
        String password
        String role
        String fcmToken
        DateTime createdAt
        DateTime updatedAt
    }
    Book {
        String id PK
        String name
        Float price
        String userId FK
        DateTime createdAt
        DateTime updatedAt
    }
    Purchase {
        String id PK
        String userId FK
        String bookId FK
        Int days
        Float pricePerDay
        Float totalAmount
        DateTime startsAt
        DateTime expiresAt
        DateTime createdAt
    }
    Notification {
        String id PK
        String userId FK
        String title
        String message
        String type
        String referenceId
        Boolean isRead
        DateTime createdAt
    }

    User ||--o{ Book : "creates"
    User ||--o{ Purchase : "makes"
    User ||--o{ Notification : "receives"
    Book ||--o{ Purchase : "has"
```

### Notification Types
- `PURCHASE_SUCCESS` — book successfully purchased/rented
- `RENTAL_24H` — 24 hours before expiry
- `RENTAL_6H` — 6 hours before expiry
- `RENTAL_2H` — 2 hours before expiry
- `RENTAL_EXPIRED` — rental expired

---

## 🛣️ API Endpoints

### 🔐 Auth (`/api/auth`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | ❌ | Register new user |
| `POST` | `/api/auth/login` | ❌ | Login, sets httpOnly cookie |
| `POST` | `/api/auth/logout` | ❌ | Clear auth cookie |
| `GET` | `/api/auth/me` | ✅ | Get current user profile |
| `PATCH` | `/api/auth/fcm-token` | ✅ | Update FCM device token |

### 📚 Books (`/api/books`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/books` | ✅ Required | Create a book |
| `GET` | `/api/books` | ❌ Public | Get all books |
| `GET` | `/api/books/:id` | 🔶 Optional | Get book by ID |
| `PATCH` | `/api/books/:id` | ✅ Required | Update book |
| `DELETE` | `/api/books/:id` | ✅ Required | Delete book |

### 🛒 Purchases (`/api/purchases`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/purchases` | ✅ Required | Buy/rent a book |
| `GET` | `/api/purchases/my` | ✅ Required | My purchase history |
| `GET` | `/api/purchases/book/:bookId` | ✅ Required | Purchases for a book |

### 🔔 Notifications (`/api/notifications`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/notifications` | ✅ Required | Get my notifications |
| `POST` | `/api/notifications/test-push` | ✅ Required | Send test FCM push |
| `PATCH` | `/api/notifications/read-all` | ✅ Required | Mark all as read |
| `PATCH` | `/api/notifications/:id/read` | ✅ Required | Mark one as read |

### ❤️ Health

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` or `/api/health` | ❌ | Server health check |
| `GET` | `/` | ❌ | API info + all endpoints |

---

## 🔒 Authentication System

- **Strategy**: Dual — httpOnly **Cookie** (primary) + `Authorization: Bearer <token>` (fallback)
- **Token**: JWT signed with `JWT_SECRET`, expires in `JWT_EXPIRES_IN` (default: `7d`)
- **Password**: bcryptjs with 10 salt rounds
- **Middlewares**:
  - `authenticate` — enforces authentication (401 if missing/invalid)
  - `optionalAuth` — attaches user if token present, silently continues if not

---

## ⚙️ Architecture Pattern

```
Request → Middleware Chain → Route → Controller → Service → Prisma → PostgreSQL
```

- **Routes** — define HTTP method + path + middleware chain
- **Controllers** — thin layer; calls service, sends response
- **Services** — all business logic and DB queries
- **Middlewares** — validation, auth, logging, error handling
- **Utils** — `ApiResponse` class and `ApiError` class for consistent responses

---

## ⏱️ Background Job — Rental Reminder

**File**: [`rentalReminder.job.js`](file:///c:/P-b/src/jobs/rentalReminder.job.js)

- Runs every **5 minutes** via `node-cron`
- Checks all active/recently-expired purchases
- Sends in-app notifications at: **24h → 6h → 2h → expired** milestones
- Uses `@@unique([referenceId, type])` on Notification model to **prevent duplicate alerts**

---

## 📦 Key Dependencies

| Package | Purpose |
|---|---|
| `express@5` | HTTP server framework |
| `@prisma/client` + `prisma` | PostgreSQL ORM |
| `mongoose` | MongoDB (imported, secondary use) |
| `jsonwebtoken` | JWT generation & verification |
| `bcryptjs` | Password hashing |
| `cookie-parser` | httpOnly cookie parsing |
| `cors` | Cross-origin requests |
| `firebase-admin` | FCM push notifications |
| `node-cron` | Background scheduled jobs |
| `dotenv` | Environment variable management |

---

## 📜 NPM Scripts

| Script | Command | Purpose |
|---|---|---|
| `start` | `node server.js` | Production start |
| `dev` | `node --watch server.js` | Dev with auto-restart |
| `prisma:generate` | `prisma generate` | Generate Prisma client |
| `prisma:push` | `prisma db push` | Push schema to DB |
| `prisma:migrate` | `prisma migrate dev` | Run migrations |
| `prisma:studio` | `prisma studio` | DB GUI |

---

## ⚠️ Notable Observations

> [!WARNING]
> `serviceAccountKey.json` is inside `src/config/` — this is a sensitive Firebase private key. It should be excluded from git via `.gitignore` and ideally loaded from environment variables in production.

> [!NOTE]
> `mongoose` is listed as a dependency but Prisma + PostgreSQL is the primary database. Mongoose/MongoDB may be used for a secondary purpose (logs, analytics) or is a leftover dependency.

> [!TIP]
> The `node --watch` flag is used for dev mode (Node.js built-in file watcher) — no `nodemon` needed.

> [!NOTE]
> Graceful shutdown is implemented — `SIGINT` and `SIGTERM` signals properly close the DB connection before exit.
