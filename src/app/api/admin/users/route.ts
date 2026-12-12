import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryOne, queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { hashPassword } from "@/lib/security";
import { listAdminAuditLogs, recordAdminAudit } from "@/services/audit.service";

export async function GET() {
  try {
    await requireAdmin("users.manage");
    const [admins, roles, permissions, auditLogs] = await Promise.all([
      queryRows(
        `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
                GROUP_CONCAT(r.name SEPARATOR ', ') AS role_names,
                GROUP_CONCAT(r.slug SEPARATOR ',') AS role_slugs
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.user_type = 'admin' AND u.deleted_at IS NULL
         GROUP BY u.id
         ORDER BY u.id ASC`
      ),
      queryRows(
        `SELECT r.*, COUNT(rp.permission_id) AS permission_count
         FROM roles r
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         GROUP BY r.id
         ORDER BY r.id ASC`
      ),
      queryRows("SELECT * FROM permissions ORDER BY module ASC, code ASC"),
      listAdminAuditLogs(40),
    ]);
    return NextResponse.json({ admins, roles, permissions, auditLogs });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const CreateAdminSchema = z.object({
  fullName: z.string().min(2).max(150),
  email: z.string().email(),
  password: z.string().min(8),
  roleSlug: z.string().min(2),
});

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAdmin("users.manage");
    const body = CreateAdminSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    const exists = await queryOne<{ id: number }>("SELECT id FROM users WHERE email = ? LIMIT 1", [
      email,
    ]);
    if (exists) throw new AppError("Email already registered", 409, "EMAIL_EXISTS");

    const role = await queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = ? LIMIT 1", [
      body.roleSlug,
    ]);
    if (!role) throw new AppError("Invalid role", 400, "INVALID_ROLE");

    const passwordHash = await hashPassword(body.password);
    const res = await executeSql(
      `INSERT INTO users (uuid, full_name, email, password_hash, user_type, is_active, email_verified_at)
       VALUES (?, ?, ?, ?, 'admin', 1, NOW())`,
      [crypto.randomUUID(), body.fullName.trim(), email, passwordHash]
    );
    await executeSql(
      "INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)",
      [res.insertId, role.id, actor.id]
    );

    await recordAdminAudit({
      adminUserId: actor.id,
      action: "admin_user.create",
      entityType: "users",
      entityId: res.insertId,
      details: { email, roleSlug: body.roleSlug },
    });

    return NextResponse.json({ id: res.insertId }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ToggleAdminSchema = z.object({
  userId: z.number().int().positive(),
  isActive: z.boolean().optional(),
  roleSlug: z.string().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireAdmin("users.manage");
    const body = ToggleAdminSchema.parse(await req.json());
    if (body.userId === actor.id && body.isActive === false) {
      throw new AppError("You cannot deactivate your own active admin account", 400, "SELF_LOCKOUT");
    }
    if (body.isActive !== undefined) {
      await executeSql("UPDATE users SET is_active = ? WHERE id = ? AND user_type = 'admin'", [
        body.isActive ? 1 : 0,
        body.userId,
      ]);
    }
    if (body.roleSlug) {
      const role = await queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = ? LIMIT 1", [
        body.roleSlug,
      ]);
      if (!role) throw new AppError("Invalid role", 400, "INVALID_ROLE");
      await executeSql("DELETE FROM user_roles WHERE user_id = ?", [body.userId]);
      await executeSql(
        "INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)",
        [body.userId, role.id, actor.id]
      );
    }
    await recordAdminAudit({
      adminUserId: actor.id,
      action: "admin_user.update",
      entityType: "users",
      entityId: body.userId,
      details: body,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
