import { describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { CodexAppServerClient, CodexProviderError } from "./codex-app-server"

/**
 * Creates a self-contained Node/Bun JS script that speaks the `codex app-server`
 * JSON-RPC JSONL wire protocol over stdio according to `scenario`.
 */
function writeMockCodexServer(scenario: string): {
  cleanup: () => void
  scriptPath: string
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cd-mock-codex-"))
  const scriptPath = path.join(dir, "mock-server.mjs")
  const source = `
import readline from "node:readline";
const scenario = ${JSON.stringify(scenario)};
const rl = readline.createInterface({ input: process.stdin });
const send = (obj) => process.stdout.write(JSON.stringify(obj) + "\\n");

let threadCounter = 0;
let turnCounter = 0;
let lastThreadStartParams = null;
const pendingServerReqs = new Map();

function askClient(id, method, params) {
  return new Promise((resolve) => {
    pendingServerReqs.set(id, resolve);
    send({ id, method, params });
  });
}

rl.on("line", async (line) => {
  const msg = JSON.parse(line);
  if (msg.id !== undefined && msg.method === undefined) {
    const resolver = pendingServerReqs.get(msg.id);
    if (resolver) {
      pendingServerReqs.delete(msg.id);
      resolver(msg);
    }
    return;
  }

  const { id, method, params } = msg;
  if (method === "initialize") {
    if (scenario === "legacy_exit") {
      process.stderr.write("error: unexpected argument app-server\\n");
      process.exit(2);
    }
    send({ id, result: { userAgent: "mock-codex/0.174.0", codexHome: "/tmp", platformFamily: "unix", platformOs: "macos" } });
    return;
  }
  if (method === "initialized") return;

  if (method === "account/read") {
    if (scenario === "signed_out") {
      send({ id, result: { account: null, requiresOpenaiAuth: true, userId: null, workspaceRouting: null } });
      return;
    }
    send({ id, result: { account: { type: "chatgpt", email: "user@example.com", planType: "plus", workspaceName: null }, requiresOpenaiAuth: true, userId: "u1", workspaceRouting: null } });
    return;
  }

  if (method === "model/list") {
    send({ id, result: { data: [{ id: "gpt-6.2-sol", model: "gpt-6.2-sol", isDefault: true }], nextCursor: null } });
    return;
  }

  if (method === "thread/start") {
    threadCounter += 1;
    lastThreadStartParams = params;
    send({ id, result: { model: params.model || "gpt-6.2-sol", thread: { id: "thr_" + threadCounter } } });
    return;
  }

  if (method === "turn/interrupt") {
    send({ id, result: {} });
    send({
      method: "turn/completed",
      params: {
        threadId: params.threadId,
        turn: { id: params.turnId, status: "interrupted", error: null, items: [] },
      },
    });
    return;
  }

  if (method === "turn/start") {
    turnCounter += 1;
    const threadId = params.threadId;
    const turnId = "turn_" + turnCounter;
    send({ id, result: { turn: { id: turnId, status: "inProgress", error: null, items: [] } } });

    if (scenario === "usage_limit") {
      send({
        method: "turn/completed",
        params: {
          threadId,
          turn: {
            id: turnId,
            status: "failed",
            error: { message: "You hit your usage limit", codexErrorInfo: "usageLimitExceeded", additionalDetails: null },
            items: [],
          },
        },
      });
      return;
    }

    if (scenario === "approval_decline") {
      const approvalRes = await askClient("srv_1", "item/commandExecution/requestApproval", {
        threadId,
        turnId,
        itemId: "cmd_1",
        command: "rm -rf /",
      });
      const delta = "decision=" + JSON.stringify(approvalRes.result?.decision);
      send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "m1", delta } });
      send({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "m1", text: delta } } });
      send({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed", error: null, items: [] } } });
      return;
    }

    if (scenario === "abortable") {
      // Wait for turn/interrupt from the client.
      return;
    }

    if (scenario === "dynamic_tool_and_stream") {
      const toolNames = (lastThreadStartParams?.dynamicTools ?? []).map((t) => t.name);
      const res = await askClient("srv_call_1", "item/tool/call", {
        threadId,
        turnId,
        callId: "call_1",
        tool: "echoTool",
        arguments: { seenTools: toolNames, inputCount: params.input.length },
      });
      const text = "tool=" + res.result.contentItems[0].text;
      send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "m1", delta: "tool=" } });
      send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "m1", delta: res.result.contentItems[0].text } });
      send({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "m1", text } } });
      send({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed", error: null, items: [] } } });
      return;
    }
  }
});
`
  fs.writeFileSync(scriptPath, source, "utf8")
  return {
    cleanup: () => fs.rmSync(dir, { force: true, recursive: true }),
    scriptPath,
  }
}

describe("CodexAppServerClient", () => {
  test("checkHealth reports available with planType and defaultModel when signed in", async () => {
    const mock = writeMockCodexServer("dynamic_tool_and_stream")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      const health = await client.checkHealth({ forceRefresh: true })
      expect(health).toEqual({
        available: true,
        defaultModel: "gpt-6.2-sol",
        planType: "Plus",
      })
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("checkHealth and runTurn fail fast when Codex is signed out", async () => {
    const mock = writeMockCodexServer("signed_out")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      const health = await client.checkHealth({ forceRefresh: true })
      expect(health.available).toBe(false)
      expect(health.reason).toContain("codex login")

      let caught: unknown = null
      try {
        await client.runTurn({
          input: [{ text: "hello", text_elements: [], type: "text" }],
        })
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(CodexProviderError)
      expect((caught as CodexProviderError).code).toBe("auth_required")
      expect((caught as CodexProviderError).httpStatus).toBe(503)
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("fails fast with binary_missing when executable does not exist", async () => {
    const client = new CodexAppServerClient({
      binaryPath: "/nonexistent/path/to/codex-missing-binary",
    })

    try {
      const health = await client.checkHealth({ forceRefresh: true })
      expect(health.available).toBe(false)
      expect(health.reason).toContain("Codex CLI not found")

      let caught: unknown = null
      try {
        await client.runTurn({
          input: [{ text: "hello", text_elements: [], type: "text" }],
        })
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(CodexProviderError)
      expect((caught as CodexProviderError).code).toBe("binary_missing")
      expect((caught as CodexProviderError).httpStatus).toBe(503)
    } finally {
      client.shutdown()
    }
  })

  test("fails fast with unsupported_cli when binary exits on app-server handshake", async () => {
    const mock = writeMockCodexServer("legacy_exit")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      const health = await client.checkHealth({ forceRefresh: true })
      expect(health.available).toBe(false)
      expect(health.reason).toContain("app-server")
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("maps usageLimitExceeded turn failure to HTTP 429 CodexProviderError", async () => {
    const mock = writeMockCodexServer("usage_limit")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      let caught: unknown = null
      try {
        await client.runTurn({
          input: [{ text: "hello", text_elements: [], type: "text" }],
        })
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(CodexProviderError)
      expect((caught as CodexProviderError).code).toBe("usage_limit")
      expect((caught as CodexProviderError).httpStatus).toBe(429)
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("automatically declines unexpected host execution approval requests", async () => {
    const mock = writeMockCodexServer("approval_decline")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      const result = await client.runTurn({
        input: [{ text: "test approval", text_elements: [], type: "text" }],
      })
      expect(result.finalText).toBe('decision="decline"')
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("executes dynamicTools and streams item/agentMessage/delta chunks", async () => {
    const mock = writeMockCodexServer("dynamic_tool_and_stream")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    const deltas: string[] = []
    try {
      const result = await client.runTurn({
        dynamicTools: [
          {
            description: "Echo test",
            inputSchema: { properties: {}, type: "object" },
            name: "echoTool",
            type: "function",
          },
        ],
        input: [{ text: "run echo", text_elements: [], type: "text" }],
        onDelta: (delta) => deltas.push(delta),
        onDynamicToolCall: async (params) => ({
          contentItems: [
            { text: JSON.stringify(params.arguments), type: "inputText" },
          ],
          success: true,
        }),
      })

      expect(deltas.join("")).toBe(
        'tool={"seenTools":["echoTool"],"inputCount":1}'
      )
      expect(result.finalText).toBe(
        'tool={"seenTools":["echoTool"],"inputCount":1}'
      )
      expect(result.interrupted).toBe(false)
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("propagates AbortSignal via turn/interrupt and rejects with AbortError", async () => {
    const mock = writeMockCodexServer("abortable")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    const controller = new AbortController()
    try {
      const pending = client.runTurn({
        abortSignal: controller.signal,
        input: [{ text: "wait", text_elements: [], type: "text" }],
      })

      setTimeout(() => controller.abort(), 50)

      let caught: unknown = null
      try {
        await pending
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(Error)
      expect((caught as Error).name).toBe("AbortError")
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })
})
