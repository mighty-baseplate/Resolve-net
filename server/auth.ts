import { randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import connectPg from "connect-pg-simple";
import type { Express, RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import session from "express-session";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { loginSchema, registerSchema, type PublicUser, type User as SelectUser } from "@shared/schema";
import { pool } from "./db";
import { storage } from "./storage";

declare global {
  namespace Express {
    interface User extends PublicUser {}
  }
}

const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scryptAsync(password, salt, 64);
  return `${hash.toString("hex")}.${salt}`;
}

async function passwordMatches(supplied: string, stored: string) {
  const [hash, salt] = stored.split(".");
  return timingSafeEqual(Buffer.from(hash, "hex"), await scryptAsync(supplied, salt, 64));
}

// The password hash stays on the server.
function toPublicUser({ id, username, role }: SelectUser): PublicUser {
  return { id, username, role };
}

function isInvited(code: string | undefined) {
  const expected = process.env.AUTHORITY_INVITE_CODE;
  if (!expected || !code) return false;
  const [a, b] = [Buffer.from(code), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
}

function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  console.warn("SESSION_SECRET is not set. Everyone is signed out when the server restarts.");
  return randomBytes(32).toString("hex");
}

export const requireLogin: RequestHandler = (req, res, next) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ message: "Please log in first" });
    return;
  }
  next();
};

export function setupAuth(app: Express) {
  const PostgresSessionStore = connectPg(session);

  app.set("trust proxy", 1);
  app.use(
    session({
      store: new PostgresSessionStore({ pool, createTableIfMissing: true }),
      secret: sessionSecret(),
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: "auto", // on over HTTPS, off for http://localhost
        maxAge: 24 * 60 * 60 * 1000,
      },
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        if (!user || !(await passwordMatches(password, user.password))) return done(null, false);
        return done(null, toPublicUser(user));
      } catch (err) {
        return done(err);
      }
    }),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      done(null, user ? toPublicUser(user) : false);
    } catch (err) {
      done(err);
    }
  });

  const slowDown = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.LOGIN_LIMIT ?? 20),
    message: { message: "Too many attempts. Try again in 15 minutes." },
  });

  app.post("/api/register", slowDown, async (req, res, next) => {
    const { username, password, role, inviteCode } = registerSchema.parse(req.body);
    if (role === "authority" && !isInvited(inviteCode)) {
      res.status(403).json({ message: "That invite code is not valid" });
      return;
    }

    const user = await storage.createUser({ username, password: await hashPassword(password), role });
    if (!user) {
      res.status(409).json({ message: "Username already exists" });
      return;
    }
    req.login(toPublicUser(user), (err) => (err ? next(err) : res.status(201).json(req.user)));
  });

  app.post("/api/login", slowDown, (req, res, next) => {
    req.body = loginSchema.parse(req.body);
    passport.authenticate("local", (err: unknown, user: Express.User | false) => {
      if (err) return next(err);
      if (!user) return res.status(401).json({ message: "Wrong username or password" });
      req.login(user, (loginErr) => (loginErr ? next(loginErr) : res.json(user)));
    })(req, res, next);
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => (err ? next(err) : res.sendStatus(200)));
  });

  app.get("/api/user", requireLogin, (req, res) => {
    res.json(req.user);
  });
}
