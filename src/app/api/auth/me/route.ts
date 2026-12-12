import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { getCurrentCustomer, requireCustomer } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const user = await getCurrentCustomer();
    if (!user) return NextResponse.json({ user: null });
    const addresses = await queryRows(
      "SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC",
      [user.id]
    );
    return NextResponse.json({ user, addresses });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ProfileSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().min(7).max(30).optional().nullable(),
});

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireCustomer();
    const body = ProfileSchema.parse(await req.json());
    await executeSql("UPDATE users SET full_name = ?, phone = ? WHERE id = ?", [
      body.fullName.trim(),
      body.phone?.trim() || null,
      user.id,
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
