import { describe, expect, it } from "vitest";
import { ADMIN_TOOL_MAP, runAuthorizedAdminTool } from "@/ai/admin/tools";
import type { AuthenticatedUser } from "@/lib/auth";

function makeAdmin(roles: string[], permissions: string[]): AuthenticatedUser {
  return {
    id: 99,
    uuid: "00000000-0000-0000-0000-000000000099",
    fullName: "Test Role Admin",
    email: "role@meh.pk",
    phone: null,
    userType: "admin",
    roles,
    permissions,
  };
}

describe("Admin AI RBAC, Tool Validation & Separation", () => {
  it("blocks unauthorized roles from executing restricted AI tools", async () => {
    const inventoryManager = makeAdmin(
      ["inventory_manager"],
      ["products.read", "products.write", "inventory.read", "inventory.write", "ai.use"]
    );

    const deleteRes = await runAuthorizedAdminTool({
      toolName: "delete_product",
      rawArgs: { productId: 1 },
      admin: inventoryManager,
      conversationId: null,
    });
    expect(deleteRes.status).toBe("error");
    expect((deleteRes.result as any).error).toContain("Authorization denied");

    const analyticsRes = await runAuthorizedAdminTool({
      toolName: "get_business_analytics",
      rawArgs: {},
      admin: inventoryManager,
      conversationId: null,
    });
    expect(analyticsRes.status).toBe("error");
    expect((analyticsRes.result as any).error).toContain("finance.read");

    const themeRes = await runAuthorizedAdminTool({
      toolName: "update_theme",
      rawArgs: { themeMode: "dark" },
      admin: inventoryManager,
      conversationId: null,
    });
    expect(themeRes.status).toBe("error");
    expect((themeRes.result as any).error).toContain("customize.write");
  });

  it("rejects malformed or unsafe arguments via Zod before touching DB", async () => {
    const superAdmin = makeAdmin(["super_admin"], []);

    const negativeStock = await runAuthorizedAdminTool({
      toolName: "adjust_inventory",
      rawArgs: { variantId: 1, mode: "add", quantity: -5 },
      admin: superAdmin,
      conversationId: null,
    });
    expect(negativeStock.status).toBe("error");
    expect((negativeStock.result as any).error).toBe("Invalid tool arguments");

    const invalidColor = await runAuthorizedAdminTool({
      toolName: "update_theme",
      rawArgs: { primaryColor: "javascript:alert(1)" },
      admin: superAdmin,
      conversationId: null,
    });
    expect(invalidColor.status).toBe("error");
    expect((invalidColor.result as any).error).toBe("Invalid tool arguments");
  });

  it("requires confirmation for destructive delete_product even for super_admin without ai.destructive", async () => {
    const adminNoDestructive = makeAdmin(["store_manager"], ["products.delete", "ai.use"]);
    const res = await runAuthorizedAdminTool({
      toolName: "delete_product",
      rawArgs: { productId: 1, productName: "Test Tee" },
      admin: adminNoDestructive,
      conversationId: null,
    });
    expect(res.status).toBe("error");
    expect((res.result as any).error).toContain("ai.destructive");
  });

  it("declares strict permissions for every Admin AI tool", () => {
    expect(ADMIN_TOOL_MAP.size).toBeGreaterThanOrEqual(15);
    for (const [name, def] of ADMIN_TOOL_MAP.entries()) {
      expect(def.requiredPermission).toBeTruthy();
      expect(def.declaration.name).toBe(name);
    }
  });
});
