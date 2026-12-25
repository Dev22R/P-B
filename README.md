# Node.js + Express + Prisma + PostgreSQL (pgAdmin) Backend

Production-ready backend API setup with Express, Prisma ORM, PostgreSQL, and JWT Authentication.

---

## 📁 Project Architecture

```
P-b/
├── prisma/
│   └── schema.prisma        # Prisma schema (PostgreSQL provider, User model)
├── src/
│   ├── config/
│   │   └── db.js            # Prisma client singleton instance
│   ├── controllers/
│   │   ├── auth.controller.js    # Signup, Login, and Me logic
│   │   └── health.controller.js  # Server & Database health status check
│   ├── middlewares/
│   │   ├── auth.middleware.js    # JWT bearer verification middleware
│   │   └── error.middleware.js   # Global error & 404 handler
│   ├── routes/
│   │   ├── auth.routes.js        # Auth routes (/api/auth)
│   │   ├── health.routes.js      # Health routes (/health & /api/health)
│   │   └── index.js              # Central route aggregator
│   └── app.js               # Express application initialization & middleware
├── server.js                # Server entry point & graceful shutdown
├── .env                     # Environment variables (DATABASE_URL, JWT_SECRET, PORT)
├── .env.example             # Template environment file
└── package.json
```

---

## 🛠️ PostgreSQL & pgAdmin 4 Setup

### 1. Database Connection (`.env`)
Update your `DATABASE_URL` in [`.env`](file:///c:/P-b/.env) with your PostgreSQL password:
```env
PORT=5000
NODE_ENV=development

# Format: postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/postgres?schema=public"

JWT_SECRET="super_secret_jwt_key_development_only_change_in_production_123456"
JWT_EXPIRES_IN="7d"
```

### 2. Push Schema to PostgreSQL (Create `users` table)
Run the following command to create the `users` table in your PostgreSQL database:
```bash
npm run prisma:push
```

### 3. Viewing the Table in pgAdmin 4
1. Open **pgAdmin 4** (installed at `C:\Program Files\PostgreSQL\18\pgAdmin 4\runtime\pgAdmin4.exe`).
2. Expand **Servers** -> **PostgreSQL 18** -> **Databases** -> **postgres** (or your database).
3. Expand **Schemas** -> **public** -> **Tables**.
4. You will see the **`users`** table. Right click on `users` -> **View/Edit Data** -> **All Rows** to view saved users.
5. (Optional) You can also open **Prisma Studio** GUI directly in browser by running:
   ```bash
   npm run prisma:studio
   ```

---

## 🚀 Available Scripts

- **`npm run dev`**: Start the backend server with auto-reload (`node --watch server.js`).
- **`npm start`**: Run production server (`node server.js`).
- **`npm run prisma:push`**: Sync Prisma schema directly with PostgreSQL database.
- **`npm run prisma:generate`**: Generate the latest Prisma Client.
- **`npm run prisma:studio`**: Open web-based GUI to view and edit database tables.

---

## 📡 API Endpoints & Testing

### 1. Root / Welcome Endpoint
- **URL**: `GET http://localhost:5000/`

---

### 2. Health Check API
Checks both the server status and PostgreSQL database connection.
- **URL**: `GET http://localhost:5000/health` or `GET http://localhost:5000/api/health`
- **Response (when DB connected)**:
  ```json
  {
    "success": true,
    "data": {
      "status": "healthy",
      "timestamp": "2026-10-21T10:00:00.000Z",
      "uptime": 12.34,
      "services": {
        "server": "online",
        "database": {
          "status": "connected",
          "provider": "PostgreSQL"
        }
      }
    }
  }
  ```

---

### 3. Signup API
Registers a new user and hashes their password with `bcryptjs`.
- **URL**: `POST http://localhost:5000/api/auth/signup`
- **Headers**: `Content-Type: application/json`
- **Body**:
  ```json
  {
    "name": "Devendra Mukati",
    "email": "devendra@example.com",
    "password": "Password123"
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "message": "User registered successfully.",
    "data": {
      "user": {
        "id": 1,
        "name": "Devendra Mukati",
        "email": "devendra@example.com",
        "role": "user",
        "createdAt": "...",
        "updatedAt": "..."
      },
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6..."
    }
  }
  ```

---

### 4. Login API
Authenticates user credentials and generates JWT token.
- **URL**: `POST http://localhost:5000/api/auth/login`
- **Headers**: `Content-Type: application/json`
- **Body**:
  ```json
  {
    "email": "devendra@example.com",
    "password": "Password123"
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "message": "Login successful.",
    "data": {
      "user": {
        "id": 1,
        "name": "Devendra Mukati",
        "email": "devendra@example.com",
        "role": "user"
      },
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6..."
    }
  }
  ```

---

### 5. Profile API (Protected with JWT)
Works automatically via **`httpOnly` Cookie** in browsers, OR via **Bearer Token** in headers:
- **URL**: `GET http://localhost:5000/api/auth/me`
- **Headers (Optional if Cookie is present)**: 
  - `Authorization: Bearer <YOUR_JWT_TOKEN>`
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "8c84a1ec-51df-40e5-84db-d0503935100a",
        "name": "Devendra Mukati",
        "email": "devendra@example.com",
        "role": "user",
        "createdAt": "...",
        "updatedAt": "..."
      }
    }
  }
  ```

---

### 6. Logout API
Clears the `httpOnly` JWT cookie from the client's browser.
- **URL**: `POST http://localhost:5000/api/auth/logout`
- **Response**:
  ```json
  {
    "success": true,
    "message": "Logged out successfully. Cookie cleared."
  }
  ```
