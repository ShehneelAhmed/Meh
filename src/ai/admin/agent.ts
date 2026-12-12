
import { GoogleGenAI } from "@google/genai";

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

const tools = [
  {
    functionDeclarations: ADMIN_TOOL_DEFS.map(
      (tool) => tool.declaration
    ),
  },
];

export async function runAdminAiTurn(params: {
  admin: AuthenticatedUser;
  message: string;
  conversationId?: number | null;
}) {
  if (!env.geminiApiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to your environment variables."
    );
  }

  if (!env.geminiModel) {
    throw new Error(
      "GEMINI_MODEL is not configured in environment variables."
    );
  }

  const ai = new GoogleGenAI({
    apiKey: env.geminiApiKey,
  });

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

  const workingContents: any[] = historyRows
    .reverse()
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

  const executedTools: Array<{
    toolName: string;
    args: unknown;
    status: string;
    actionLogId?: number;
    previewSummary?: string;
    result: unknown;
  }> = [];

  let finalText = "";

  // Maximum 6 Gemini tool-calling rounds per admin command.
  for (let step = 0; step < 6; step++) {
    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: workingContents,
      config: {
        systemInstruction: ADMIN_SYSTEM_PROMPT,
        tools,
        temperature: 0.2,
      },
    });

    const functionCalls = response.functionCalls ?? [];

    // No function calls: Gemini has generated its final response.
    if (functionCalls.length === 0) {
      finalText =
        response.text?.trim() || "Completed.";

      break;
    }

    // Preserve Gemini's model response containing function calls.
    const modelContent = response.candidates?.[0]?.content;

    if (modelContent) {
      workingContents.push(modelContent);
    }

    for (const call of functionCalls) {
      const toolName = call.name;

      if (!toolName) {
        continue;
      }

      const args =
        (call.args ?? {}) as Record<string, any>;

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

      // Send the backend tool result back to Gemini.
      workingContents.push({
        role: "user",
        parts: [
          {
            functionResponse: {
              name: toolName,
              response: {
                result: execRes.result ?? null,
              },
            },
          },
        ],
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
        executedTools.map((tool) => ({
          name: tool.toolName,
          args: tool.args,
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

    actionLogs: actionLogs.map((log) => ({
      ...log,
      arguments_json: safeJsonParse(log.arguments_json, {}),
      result_json: safeJsonParse(log.result_json, null),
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

    messages: messages.map((message) => ({
      ...message,
      tool_calls_json: safeJsonParse(
        message.tool_calls_json,
        []
      ),
      tool_results_json: safeJsonParse(
        message.tool_results_json,
        []
      ),
    })),
  };
}
