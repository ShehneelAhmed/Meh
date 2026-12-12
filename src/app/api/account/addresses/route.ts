import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { requireCustomer } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireCustomer();
    const addresses = await queryRows(
      "SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC",
      [user.id]
    );
    return NextResponse.json({ addresses });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const AddressSchema = z.object({
  label: z.string().min(1).max(60).default("Home"),
  fullName: z.string().min(2).max(150),
  phone: z.string().min(7).max(30),
  city: z.string().min(2).max(100),
  province: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  addressLine1: z.string().min(5).max(255),
  addressLine2: z.string().max(255).optional(),
  isDefault: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireCustomer();
    const body = AddressSchema.parse(await req.json());
    if (body.isDefault) {
      await executeSql("UPDATE addresses SET is_default = 0 WHERE user_id = ?", [user.id]);
    }
    await executeSql(
      `INSERT INTO addresses (user_id, label, full_name, phone, city, province, postal_code, address_line1, address_line2, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        body.label,
        body.fullName,
        body.phone,
        body.city,
        body.province || null,
        body.postalCode || null,
        body.addressLine1,
        body.addressLine2 || null,
        body.isDefault ? 1 : 0,
      ]
    );
    const addresses = await queryRows(
      "SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC",
      [user.id]
    );
    return NextResponse.json({ addresses }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireCustomer();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (id) {
      await executeSql("DELETE FROM addresses WHERE id = ? AND user_id = ?", [id, user.id]);
    }
    const addresses = await queryRows(
      "SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC",
      [user.id]
    );
    return NextResponse.json({ addresses });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
