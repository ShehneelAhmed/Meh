import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryOne } from "@/db/pool";
import { requireCustomer } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/security";

const PasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireCustomer();
    const body = PasswordSchema.parse(await req.json());
    const row = await queryOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
      [user.id]
    );
    if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
      throw new AppError("Current password is incorrect", 400, "INVALID_PASSWORD");
    }
    const newHash = await hashPassword(body.newPassword);
    await executeSql("UPDATE users SET password_hash = ? WHERE id = ?", [newHash, user.id]);
    return NextResponse.json({ updated: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
