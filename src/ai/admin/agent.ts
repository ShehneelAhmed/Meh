
import OpenAI from "openai";


import { executeSql, queryOne, queryRows } from "@/db/pool";
import { AuthenticatedUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeJsonParse } from "@/lib/format";

import {
  ADMIN_TOOL_DEFS,
  runAuthorizedAdminTool,
} from "@/ai/admin/tools";

const ADMIN_SYSTEM_PROMPT = `You are the Principal AI Business Operations Agent for meh., a Pakistani fashion e-commerce platform.

You operate strictly through your declared backend tools to read and mutate the MySQL database.

STRICT RULES:
1. NEVER claim an operation succeeded unless the tool returned verified confirmation from MySQL.
2. NEVER invent product names, SKUs, variant IDs, order numbers, revenue figures, or stock quantities.
3. Always search/lookup first when the admin mentions a product, category, or order by name so you get exact IDs.
4. If a tool returns { ambiguous: true, candidates }, STOP and ask the admin to clarify which exact variant/product they want to modify.
5. If a tool returns { requiresConfirmation: true, previewSummary, actionLogId }, clearly summarize the pending action and instruct the admin to click "Confirm & Execute" in the confirmation card.
6. Currency is PKR (Rs.). Distinguish Gross Revenue, Net Revenue, COGS, Gross Profit, and Expenses accurately.
7. Keep responses concise, structured, and executive-grade.
`;

// Convert Gemini-style schema types into JSON Schema types.
function normalizeSchema(schema: any): any {
  if (!schema || typeof schema !== "object") {
    return schema;
  }

  const result: any = { ...schema };

  if (typeof result.type === "string") {
    result.type = result.type.toLowerCase();
  }

  if (result.properties) {
    const properties: Record<string, any> = {};

    for (const [key, value] of Object.entries(result.properties)) {
      properties[key] = normalizeSchema(value);
    }

    result.properties = properties;
  }

  if (result.items) {
    result.items = normalizeSchema(result.items);
  }

  if (result.anyOf) {
    result.anyOf = result.anyOf.map(normalizeSchema);
  }

  if (result.oneOf) {
    result.oneOf = result.oneOf.map(normalizeSchema);
  }

  return result;
}

// Convert existing ADMIN_TOOL_DEFS into OpenAI-compatible tools.
const tools = ADMIN_TOOL_DEFS.map((tool) => {
  const declaration = tool.declaration as any;

  return {
    type: "function" as const,
    function: {
      name: declaration.name,
      description: declaration.description || "",
      parameters: normalizeSchema(
        declaration.parameters ||
        declaration.parametersJsonSchema || {
          type: "OBJECT",
          properties: {},
        }
      ),
    },
  };
});

const ai = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: env.openRouterApiKey,
});

export async function runAdminAiTurn(params: {
  admin: AuthenticatedUser;
  message: string;
  conversationId?: number | null;
}) {
  if (!env.openRouterApiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is not configured. Add it to your .env file."
    );
  }

  if (!env.openRouterModel) {
    throw new Error(
      "OPENROUTER_MODEL is not configured in environment variables."
    );
  }

  let conversationId = params.conversationId ?? null;

  if (!conversationId) {
    const res = await executeSql(
      "INSERT INTO ai_conversations (agent_type, user_id, title) VALUES ('admin', ?, ?)",
      [params.admin.id, params.message.slice(0, 80)]
    );

    conversationId = res.insertId;
  }

  await executeSql(
    "INSERT INTO ai_messages (conversation_id, role, content) VALUES (?, 'user', ?)",
    [conversationId, params.message]
  );

  const historyRows = await queryRows<{
    role: string;
    content: string;
  }>(
    `SELECT role, content
     FROM ai_messages
     WHERE conversation_id = ?
       AND role IN ('user', 'assistant')
     ORDER BY id DESC
     LIMIT 12`,
    [conversationId]
  );

  const workingMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: ADMIN_SYSTEM_PROMPT,
    },

    ...historyRows.reverse().map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
  ];

  const executedTools: Array<{
    toolName: string;
    args: unknown;
    status: string;
    actionLogId?: number;
    previewSummary?: string;
    result: unknown;
  }> = [];

  let finalText = "";

  // Maximum 6 tool-calling rounds per admin command.
  for (let step = 0; step < 6; step++) {
    const response = await ai.chat.completions.create({
      model: env.openRouterModel,
      messages: workingMessages,
      tools,
      tool_choice: "auto",
      temperature: 0.2,
    });

    const assistantMessage = response.choices[0]?.message;

    if (!assistantMessage) {
      throw new Error("OpenRouter returned an empty response.");
    }

    const functionCalls = assistantMessage.tool_calls;

    // No function calls: AI has generated its final response.
    if (!functionCalls || functionCalls.length === 0) {
      finalText =
        typeof assistantMessage.content === "string"
          ? assistantMessage.content
          : "Completed.";

      break;
    }
    // Preserve the assistant tool-call message.
    workingMessages.push(assistantMessage);
for (const call of functionCalls) {
  if (call.type !== "function") {
    continue;
  }

  const toolName = call.function.name;

  let args: any;

  try {
    args = JSON.parse(call.function.arguments || "{}");
  } catch {
    const errorResult = {
      success: false,
      message: "Invalid JSON arguments returned by AI.",
    };

    executedTools.push({
      toolName,
      args: call.function.arguments,
      status: "error",
      result: errorResult,
    });

    workingMessages.push({
      role: "tool",
      tool_call_id: call.id,
      content: JSON.stringify(errorResult),
    });

    continue;
  }

  const execRes = await runAuthorizedAdminTool({
    toolName,
    rawArgs: args,
    admin: params.admin,
    conversationId,
  });

  executedTools.push({
    toolName,
    args,
    status: execRes.status,

    actionLogId:
      "actionLogId" in execRes
        ? execRes.actionLogId
        : undefined,

    previewSummary:
      "previewSummary" in execRes
        ? execRes.previewSummary
        : undefined,

    result: execRes.result,
  });

  workingMessages.push({
    role: "tool",
    tool_call_id: call.id,
    content: JSON.stringify(execRes.result ?? null),
  });
}

  }

  if (!finalText) {
    finalText =
      "Action processed. Please review the tool execution summary below.";
  }

  // Save final AI response and execution history.
  await executeSql(
    `INSERT INTO ai_messages
      (conversation_id, role, content, tool_calls_json, tool_results_json)
     VALUES (?, 'assistant', ?, ?, ?)`,
    [
      conversationId,
      finalText,

      JSON.stringify(
        executedTools.map((t) => ({
          name: t.toolName,
          args: t.args,
        }))
      ),

      JSON.stringify(executedTools),
    ]
  );

  await executeSql(
    "UPDATE ai_conversations SET updated_at = NOW() WHERE id = ?",
    [conversationId]
  );

  return {
    conversationId,
    reply: finalText,
    toolExecutions: executedTools,
  };
}

export async function listAdminAiHistory(adminUserId: number) {
  const conversations = await queryRows<any>(
    `SELECT id, title, created_at, updated_at
     FROM ai_conversations
     WHERE agent_type = 'admin' AND user_id = ?
     ORDER BY updated_at DESC
     LIMIT 20`,
    [adminUserId]
  );

  const actionLogs = await queryRows<any>(
    `SELECT * FROM ai_action_logs
     WHERE admin_user_id = ?
     ORDER BY created_at DESC
     LIMIT 30`,
    [adminUserId]
  );

  return {
    conversations,

    actionLogs: actionLogs.map((l) => ({
      ...l,
      arguments_json: safeJsonParse(l.arguments_json, {}),
      result_json: safeJsonParse(l.result_json, null),
    })),
  };
}

export async function getAdminAiConversation(
  conversationId: number,
  adminUserId: number
) {
  const conv = await queryOne<any>(
    `SELECT *
     FROM ai_conversations
     WHERE id = ?
       AND agent_type = 'admin'
       AND user_id = ?
     LIMIT 1`,
    [conversationId, adminUserId]
  );

  if (!conv) return null;

  const messages = await queryRows<any>(
    `SELECT *
     FROM ai_messages
     WHERE conversation_id = ?
     ORDER BY id ASC`,
    [conversationId]
  );

  return {
    ...conv,

    messages: messages.map((m) => ({
      ...m,
      tool_calls_json: safeJsonParse(m.tool_calls_json, []),
      tool_results_json: safeJsonParse(m.tool_results_json, []),
    })),
  };
}
