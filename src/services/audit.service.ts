import { executeSql, queryRows } from "@/db/pool";

export async function recordAdminAudit(params: {
  adminUserId: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  await executeSql(
    `INSERT INTO admin_activity_logs (admin_user_id, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      params.adminUserId,
      params.action,
      params.entityType,
      params.entityId != null ? String(params.entityId) : null,
      params.details ? JSON.stringify(params.details) : null,
      params.ipAddress ?? null,
    ]
  );
}

export async function listAdminAuditLogs(limit = 50) {
  return queryRows(
    `SELECT a.*, u.full_name AS admin_name, u.email AS admin_email
     FROM admin_activity_logs a
     LEFT JOIN users u ON u.id = a.admin_user_id
     ORDER BY a.created_at DESC
     LIMIT ?`,
    [limit]
  );
}
