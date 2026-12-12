import crypto from "node:crypto";
import { cookies } from "next/headers";
import { executeSql, queryOne, queryRows } from "@/db/pool";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import {
  generateRandomToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "@/lib/security";

export const CUSTOMER_SESSION_COOKIE = "meh_customer_session";
export const ADMIN_SESSION_COOKIE = "meh_admin_session";
export const CART_TOKEN_COOKIE = "meh_cart_token";
export const WISHLIST_TOKEN_COOKIE = "meh_wishlist_token";

export interface AuthenticatedUser {
  id: number;
  uuid: string;
  fullName: string;
  email: string;
  phone: string | null;
  userType: "customer" | "admin";
  roles: string[];
  permissions: string[];
}

export async function createSession(params: {
  userId: number;
  scope: "customer" | "admin";
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const ttlHours =
    params.scope === "admin" ? env.adminSessionTtlHours : env.sessionTtlHours;
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);

  await executeSql(
    `INSERT INTO sessions (token_hash, user_id, session_scope, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      tokenHash,
      params.userId,
      params.scope,
      params.ipAddress ?? null,
      (params.userAgent ?? "").slice(0, 250) || null,
      expiresAt,
    ]
  );

  return { rawToken, expiresAt };
}

export async function setSessionCookie(
  scope: "customer" | "admin",
  rawToken: string,
  expiresAt: Date
): Promise<void> {
  const cookieStore = await cookies();
  const name = scope === "admin" ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  cookieStore.set(name, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(scope: "customer" | "admin"): Promise<void> {
  const cookieStore = await cookies();
  const name = scope === "admin" ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const raw = cookieStore.get(name)?.value;
  if (raw) {
    await executeSql(
      "UPDATE sessions SET revoked_at = NOW() WHERE token_hash = ?",
      [hashToken(raw)]
    );
  }
  cookieStore.delete(name);
}

export async function getUserBySessionToken(
  rawToken: string | undefined,
  scope: "customer" | "admin"
): Promise<AuthenticatedUser | null> {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);

  const row = await queryOne<{
    id: number;
    uuid: string;
    full_name: string;
    email: string;
    phone: string | null;
    user_type: "customer" | "admin";
    is_active: number;
    deleted_at: Date | null;
  }>(
    `SELECT u.id, u.uuid, u.full_name, u.email, u.phone, u.user_type, u.is_active, u.deleted_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.session_scope = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
     LIMIT 1`,
    [tokenHash, scope]
  );

  if (!row || !row.is_active || row.deleted_at) return null;
  if (scope === "admin" && row.user_type !== "admin") return null;

  let roles: string[] = [];
  let permissions: string[] = [];

  if (row.user_type === "admin") {
    const roleRows = await queryRows<{ slug: string }>(
      `SELECT r.slug
       FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = ?`,
      [row.id]
    );
    roles = roleRows.map((r) => r.slug);

    if (roles.includes("super_admin")) {
      const allPerms = await queryRows<{ code: string }>("SELECT code FROM permissions");
      permissions = allPerms.map((p) => p.code);
    } else {
      const permRows = await queryRows<{ code: string }>(
        `SELECT DISTINCT p.code
         FROM user_roles ur
         INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
         INNER JOIN permissions p ON p.id = rp.permission_id
         WHERE ur.user_id = ?`,
        [row.id]
      );
      permissions = permRows.map((p) => p.code);
    }
  }

  return {
    id: row.id,
    uuid: row.uuid,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    userType: row.user_type,
    roles,
    permissions,
  };
}

export async function getCurrentCustomer(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  return getUserBySessionToken(token, "customer");
}

export async function getCurrentAdmin(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return getUserBySessionToken(token, "admin");
}

export async function requireCustomer(): Promise<AuthenticatedUser> {
  const user = await getCurrentCustomer();
  if (!user) {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }
  return user;
}

export function hasPermission(user: AuthenticatedUser, permission: string): boolean {
  if (user.userType !== "admin") return false;
  if (user.roles.includes("super_admin")) return true;
  return user.permissions.includes(permission);
}

export async function requireAdmin(requiredPermission?: string): Promise<AuthenticatedUser> {
  const admin = await getCurrentAdmin();
  if (!admin) {
    throw new AppError("Administrator authentication required", 401, "ADMIN_UNAUTHORIZED");
  }
  if (requiredPermission && !hasPermission(admin, requiredPermission)) {
    throw new AppError(
      `Missing permission: ${requiredPermission}`,
      403,
      "FORBIDDEN"
    );
  }
  return admin;
}

export async function registerCustomer(input: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<AuthenticatedUser> {
  const email = input.email.trim().toLowerCase();
  const existing = await queryOne<{ id: number }>(
    "SELECT id FROM users WHERE email = ? LIMIT 1",
    [email]
  );
  if (existing) {
    throw new AppError("An account with this email already exists", 409, "EMAIL_EXISTS");
  }

  const passwordHash = await hashPassword(input.password);
  const uuid = crypto.randomUUID();
  const res = await executeSql(
    `INSERT INTO users (uuid, full_name, email, phone, password_hash, user_type, is_active)
     VALUES (?, ?, ?, ?, ?, 'customer', 1)`,
    [uuid, input.fullName.trim(), email, input.phone?.trim() || null, passwordHash]
  );

  return {
    id: res.insertId,
    uuid,
    fullName: input.fullName.trim(),
    email,
    phone: input.phone?.trim() || null,
    userType: "customer",
    roles: [],
    permissions: [],
  };
}

export async function authenticateUser(params: {
  email: string;
  password: string;
  scope: "customer" | "admin";
}): Promise<AuthenticatedUser> {
  const email = params.email.trim().toLowerCase();
  const row = await queryOne<{
    id: number;
    uuid: string;
    full_name: string;
    email: string;
    phone: string | null;
    password_hash: string;
    user_type: "customer" | "admin";
    is_active: number;
    deleted_at: Date | null;
  }>(
    `SELECT id, uuid, full_name, email, phone, password_hash, user_type, is_active, deleted_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email]
  );

  if (!row || !row.is_active || row.deleted_at) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  if (params.scope === "admin" && row.user_type !== "admin") {
    throw new AppError("Invalid administrator credentials", 401, "INVALID_CREDENTIALS");
  }

  const valid = await verifyPassword(params.password, row.password_hash);
  if (!valid) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  await executeSql("UPDATE users SET last_login_at = NOW() WHERE id = ?", [row.id]);

  let roles: string[] = [];
  let permissions: string[] = [];

  if (row.user_type === "admin") {
    const roleRows = await queryRows<{ slug: string }>(
      `SELECT r.slug
       FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = ?`,
      [row.id]
    );
    roles = roleRows.map((r) => r.slug);
    if (roles.includes("super_admin")) {
      const allPerms = await queryRows<{ code: string }>("SELECT code FROM permissions");
      permissions = allPerms.map((p) => p.code);
    } else {
      const permRows = await queryRows<{ code: string }>(
        `SELECT DISTINCT p.code
         FROM user_roles ur
         INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
         INNER JOIN permissions p ON p.id = rp.permission_id
         WHERE ur.user_id = ?`,
        [row.id]
      );
      permissions = permRows.map((p) => p.code);
    }
  }

  return {
    id: row.id,
    uuid: row.uuid,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    userType: row.user_type,
    roles,
    permissions,
  };
}
