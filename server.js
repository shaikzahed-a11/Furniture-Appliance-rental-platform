"use strict";

require("dotenv").config();

const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");

const secret = process.env.SESSION_SECRET;

if (
  !secret ||
  secret.length < 32 ||
  secret.includes("REPLACE_WITH")
) {
  throw new Error(
    "Set a strong SESSION_SECRET (32+ characters) in .env"
  );
}

const app = express();

app.disable("x-powered-by");

if (process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

app.use(
  helmet({
    contentSecurityPolicy: false
  })
);

app.use(
  express.json({
    limit: "16kb"
  })
);

/* DATABASE */

const dataDir = path.join(__dirname, "data");

fs.mkdirSync(dataDir, {
  recursive: true
});

const db = new Database(
  path.join(dataDir, "rentnest.db")
);

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer'
      CHECK(role IN ('customer', 'admin')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

require("./database/schema")(db);

/* SESSION CONFIGURATION */

const production =
  process.env.NODE_ENV === "production";

app.use(
  session({
    name: "rentnest.sid",
    secret,
    resave: false,
    saveUninitialized: false,

    store: new SQLiteStore({
      db: "sessions.sqlite",
      dir: dataDir,
      concurrentDB: true
    }),

    cookie: {
      httpOnly: true,
      secure: production,
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000
    }
  })
);

/* SAME-ORIGIN CHECK */

app.use("/api", (req, res, next) => {
  if (
    !["POST", "PUT", "PATCH", "DELETE"].includes(req.method)
  ) {
    return next();
  }

  const origin = req.get("origin");

  const expected =
    `${req.protocol}://${req.get("host")}`;

  if (!origin || origin !== expected) {
    return res.status(403).json({
      error: "Invalid request origin"
    });
  }

  next();
});

/* AUTHENTICATION RATE LIMIT */

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    error: "Too many attempts. Try again later."
  }
});

/* HELPERS */

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role
});

const validEmail = (email) =>
  typeof email === "string" &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
  email.length <= 254;

const loginSession = (
  req,
  user,
  res,
  status = 200
) => {
  req.session.regenerate((error) => {
    if (error) {
      return res.status(500).json({
        error: "Could not create session"
      });
    }

    req.session.userId = user.id;

    req.session.save((saveError) => {
      if (saveError) {
        return res.status(500).json({
          error: "Could not save session"
        });
      }

      res.status(status).json({
        user: publicUser(user)
      });
    });
  });
};

/* REGISTRATION */

app.post(
  "/api/auth/register",
  authLimiter,
  async (req, res) => {
    try {
      const {
        name,
        email,
        phone,
        password
      } = req.body || {};

      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.length > 100 ||
        !validEmail(email) ||
        typeof phone !== "string" ||
        !/^[0-9+() -]{10,20}$/.test(phone) ||
        typeof password !== "string" ||
        password.length < 12 ||
        Buffer.byteLength(password) > 72
      ) {
        return res.status(400).json({
          error:
            "Use a valid name, email, phone and password (12-72 UTF-8 bytes)."
        });
      }

      const normalizedEmail =
        email.trim().toLowerCase();

      const existing = db.prepare(`
        SELECT id FROM users
        WHERE email = ?
      `).get(normalizedEmail);

      if (existing) {
        return res.status(409).json({
          error: "Email already registered"
        });
      }

      const user = {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: normalizedEmail,
        phone,
        role: "customer"
      };

      const passwordHash = await bcrypt.hash(
        password,
        12
      );

      try {
        db.prepare(`
          INSERT INTO users (
            id, name, email, phone,
            password_hash, role
          )
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          user.id,
          user.name,
          user.email,
          user.phone,
          passwordHash,
          user.role
        );
      } catch (error) {
        if (
          error.code === "SQLITE_CONSTRAINT_UNIQUE"
        ) {
          return res.status(409).json({
            error: "Email already registered"
          });
        }

        throw error;
      }

      loginSession(req, user, res, 201);
    } catch (error) {
      console.error("Registration failed", error);

      res.status(500).json({
        error: "Registration failed"
      });
    }
  }
);

/* LOGIN */

app.post(
  "/api/auth/login",
  authLimiter,
  async (req, res) => {
    try {
      const { email, password } = req.body || {};

      if (
        !validEmail(email) ||
        typeof password !== "string" ||
        Buffer.byteLength(password) > 72
      ) {
        return res.status(401).json({
          error: "Invalid email or password"
        });
      }

      const user = db.prepare(`
        SELECT * FROM users
        WHERE email = ?
      `).get(email.trim().toLowerCase());

      const fallbackHash =
        "$2b$12$uOLqMSDQhIVHJOyrBViZ2O2jjIOfp2GVM77SOsJKrBQAZRmBJcrNe";

      const hash =
        user?.password_hash || fallbackHash;

      const validPassword = await bcrypt.compare(
        password,
        hash
      );

      if (!user || !validPassword) {
        return res.status(401).json({
          error: "Invalid email or password"
        });
      }

      loginSession(req, user, res);
    } catch (error) {
      console.error("Login failed", error);

      res.status(500).json({
        error: "Login failed"
      });
    }
  }
);

/* AUTHORIZATION */

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({
      error: "Please log in"
    });
  }

  const user = db.prepare(`
    SELECT * FROM users
    WHERE id = ?
  `).get(req.session.userId);

  if (!user) {
    return res.status(401).json({
      error: "Session expired"
    });
  }

  req.user = user;
  next();
}

/* CURRENT USER */

app.get(
  "/api/auth/me",
  requireAuth,
  (req, res) => {
    res.json({
      user: publicUser(req.user)
    });
  }
);

/* LOGOUT */

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        error: "Logout failed"
      });
    }

    res.clearCookie("rentnest.sid", {
      path: "/",
      sameSite: "strict",
      secure: production,
      httpOnly: true
    });

    res.json({
      message: "Logged out"
    });
  });
});

/* API ROUTES */

const access = require("./middleware/auth")(db);

app.use(
  "/api/products",
  require("./routes/products")(db, access)
);

app.use(
  "/api/orders",
  require("./routes/orders")(db, access)
);

app.use(
  "/api/rentals",
  require("./routes/rentals")(db, access)
);

app.use(
  "/api/maintenance",
  require("./routes/maintenance")(db, access)
);

app.use(
  "/api/admin",
  require("./routes/admin")(db, access)
);

/* HEALTH CHECK */

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok"
  });
});

/* SERVE FRONTEND */

const frontendPath = path.join(
  __dirname,
  "..",
  "frontend"
);

app.use(
  express.static(frontendPath)
);
app.get("/", (req, res) => {
  res.sendFile(
    path.join(frontendPath, "index.html")
  );
});
app.use((error, req, res, next) => {
  console.error(error);

  res.status(500).json({
    error: "Server error"
  });
});
const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(
    `RentNest running on http://localhost:${PORT}`
  );
});