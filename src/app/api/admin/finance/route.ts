import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";
import { getBusinessAnalytics } from "@/services/analytics.service";
import { recordAdminAudit } from "@/services/audit.service";
import { listPaymentTransactions } from "@/services/payment.service";

export async function GET() {
  try {
    await requireAdmin("finance.read");
    const [analytics, expenses, refunds, transactions] = await Promise.all([
      getBusinessAnalytics(30),
      queryRows("SELECT * FROM expenses ORDER BY expense_date DESC, id DESC LIMIT 100"),
      queryRows(
        `SELECT rf.*, o.order_number, o.customer_name
         FROM refunds rf
         INNER JOIN orders o ON o.id = rf.order_id
         ORDER BY rf.created_at DESC
         LIMIT 50`
      ),
      listPaymentTransactions(50),
    ]);
    return NextResponse.json({ ...analytics, expenses, refunds, transactions });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ExpenseSchema = z.object({
  category: z.enum(["inventory", "shipping", "marketing", "operations", "packaging", "other"]),
  title: z.string().min(2).max(180),
  amount: z.number().positive(),
  expenseDate: z.string(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("finance.write");
    const body = ExpenseSchema.parse(await req.json());
    const res = await executeSql(
      `INSERT INTO expenses (category, title, amount, expense_date, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [body.category, body.title, body.amount, body.expenseDate, body.notes ?? null, admin.id]
    );
    await recordAdminAudit({
      adminUserId: admin.id,
      action: "expense.create",
      entityType: "expenses",
      entityId: res.insertId,
      details: body,
    });
    return NextResponse.json({ id: res.insertId }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
