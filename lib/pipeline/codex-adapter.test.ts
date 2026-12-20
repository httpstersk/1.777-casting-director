import { describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { tool } from "ai"
import { z } from "zod"

import {
  runCodexDirectorChat,
  runCodexToolAgent,
  runCodexVisionText,
  stageImagesAndTextForCodex,
} from "./codex-adapter"
import { CodexAppServerClient } from "./codex-app-server"

const ONE_PIXEL_PNG_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

function writeAdapterMockServer(scenario: string): {
  cleanup: () => void
  scriptPath: string
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cd-mock-adapter-"))
  const scriptPath = path.join(dir, "mock-adapter-server.mjs")
  const source = `
import fs from "node:fs";
import readline from "node:readline";
const scenario = ${JSON.stringify(scenario)};
const rl = readline.createInterface({ input: process.stdin });
const send = (obj) => process.stdout.write(JSON.stringify(obj) + "\\n");

let threadCounter = 0;
let turnCounter = 0;
let threadStartParams = null;
const pending = new Map();

function askClient(id, method, params) {
  return new Promise((resolve) => {
    pending.set(id, resolve);
    send({ id, method, params });
  });
}

rl.on("line", async (line) => {
  const msg = JSON.parse(line);
  if (msg.id !== undefined && msg.method === undefined) {
    const r = pending.get(msg.id);
    if (r) {
      pending.delete(msg.id);
      r(msg);
    }
    return;
  }

  const { id, method, params } = msg;
  if (method === "initialize") {
    send({ id, result: { userAgent: "mock/0.174.0", codexHome: "/tmp", platformFamily: "unix", platformOs: "macos" } });
    return;
  }
  if (method === "initialized") return;
  if (method === "account/read") {
    send({ id, result: { account: { type: "chatgpt", planType: "plus", email: null, workspaceName: null }, requiresOpenaiAuth: true, userId: "u1", workspaceRouting: null } });
    return;
  }
  if (method === "thread/start") {
    threadCounter += 1;
    threadStartParams = params;
    send({ id, result: { model: "gpt-6.2-sol", thread: { id: "thr_" + threadCounter } } });
    return;
  }
  if (method === "turn/interrupt") {
    send({ id, result: {} });
    send({
      method: "turn/completed",
      params: { threadId: params.threadId, turn: { id: params.turnId, status: "interrupted", error: null, items: [] } },
    });
    return;
  }
  if (method === "turn/start") {
    turnCounter += 1;
    const threadId = params.threadId;
    const turnId = "turn_" + turnCounter;
    send({ id, result: { turn: { id: turnId, status: "inProgress", error: null, items: [] } } });

    if (scenario === "tool_retry_and_early_interrupt") {
      const toolNames = (threadStartParams?.dynamicTools ?? []).map((t) => t.name);
      const imageItem = params.input.find((item) => item.type === "localImage");
      const imageExists = Boolean(imageItem && fs.existsSync(imageItem.path));

      // 1. Call skill tool first.
      const skillRes = await askClient("c1", "item/tool/call", {
        threadId,
        turnId,
        callId: "c1",
        tool: "skill",
        arguments: { skillName: "demo-skill" },
      });

      // 2. Call target tool with INVALID arguments to exercise Zod retry.
      const invalidRes = await askClient("c2", "item/tool/call", {
        threadId,
        turnId,
        callId: "c2",
        tool: "submitReport",
        arguments: { summary: "" },
      });

      // 3. Call target tool with VALID arguments; client should interrupt right after.
      await askClient("c3", "item/tool/call", {
        threadId,
        turnId,
        callId: "c3",
        tool: "submitReport",
        arguments: {
          summary: JSON.stringify({
            imageExists,
            invalidRejected: invalidRes.result.success === false,
            skillLoaded: skillRes.result.contentItems[0].text,
            toolNames,
          }),
        },
      });
      return;
    }

    if (scenario === "director_chat") {
      const textItem = params.input.find((item) => item.type === "text");
      send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "a1", delta: "Checking your cut." } });
      send({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "a1", text: "Checking your cut." } } });

      const propRes = await askClient("p1", "item/tool/call", {
        threadId,
        turnId,
        callId: "p1",
        tool: "proposeRevision",
        arguments: {
          summary: "Tightened V1 pacing based on transcript",
          sawHistory: textItem?.text?.includes("CONVERSATION SO FAR") ?? false,
        },
      });

      const closing = propRes.result.success ? "Ready to render." : "Could not propose.";
      send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "a2", delta: closing } });
      send({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "a2", text: closing } } });
      send({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed", error: null, items: [] } } });
      return;
    }

    if (scenario === "tool_validation_failure_without_retry") {
      const devInstructions = threadStartParams?.developerInstructions ?? "";
      const invalidRes = await askClient("c1", "item/tool/call", {
        threadId,
        turnId,
        callId: "c1",
        tool: "submitReport",
        arguments: { summary: "" },
      });
      const reply = "Failed: " + (invalidRes.result.contentItems?.[0]?.text ?? "") + " | dev=" + devInstructions;
      send({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "a1", text: reply } } });
      send({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed", error: null, items: [] } } });
      return;
    }

    if (scenario === "vision_text") {
      const localImages = params.input.filter((item) => item.type === "localImage");
      const allExist = localImages.every((item) => fs.existsSync(item.path));
      const reply = "charcoal wool coat (" + localImages.length + " img, exists=" + allExist + ")";
      send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "v1", delta: reply } });
      send({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "v1", text: reply } } });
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

describe("codex-adapter", () => {
  test("stageImagesAndTextForCodex materializes localImage files and cleans them up", async () => {
    const staged = await stageImagesAndTextForCodex([
      { data: ONE_PIXEL_PNG_DATA_URI, mediaType: "image", type: "image" },
      { text: "Frame 01", type: "text" },
      {
        data: "https://fal.media/example.png",
        mediaType: "image",
        type: "image",
      },
    ])

    expect(staged.input).toHaveLength(3)
    expect(staged.input[0]?.type).toBe("localImage")
    expect(staged.input[1]).toEqual({
      text: "Frame 01",
      text_elements: [],
      type: "text",
    })
    expect(staged.input[2]).toEqual({
      type: "image",
      url: "https://fal.media/example.png",
    })

    const stagedPath =
      staged.input[0]?.type === "localImage" ? staged.input[0].path : ""
    expect(fs.existsSync(stagedPath)).toBe(true)

    await staged.cleanup()
    expect(fs.existsSync(stagedPath)).toBe(false)
    expect(fs.existsSync(path.dirname(stagedPath))).toBe(false)
  })

  test("runCodexToolAgent skips bash/readFile/writeFile, validates Zod retry, and stops on target tool", async () => {
    const mock = writeAdapterMockServer("tool_retry_and_early_interrupt")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      const result = await runCodexToolAgent<{ summary: string }>({
        agentLabel: "Test Analyst",
        client,
        instructions: "System prompt",
        messages: [
          {
            content: [
              {
                data: ONE_PIXEL_PNG_DATA_URI,
                mediaType: "image",
                type: "file",
              },
              { text: "Analyze Image 1", type: "text" },
            ],
            role: "user",
          },
        ],
        toolName: "submitReport",
        tools: {
          bash: tool({
            description: "Virtual bash",
            execute: async () => "unused",
            inputSchema: z.object({ command: z.string() }),
          }),
          readFile: tool({
            description: "Virtual readFile",
            execute: async () => "unused",
            inputSchema: z.object({ path: z.string() }),
          }),
          skill: tool({
            description: "Load skill",
            execute: async ({ skillName }) => `loaded:${skillName}`,
            inputSchema: z.object({ skillName: z.string() }),
          }),
          submitReport: tool({
            description: "Submit report",
            execute: async ({ summary }) => ({ summary }),
            inputSchema: z.object({ summary: z.string().min(3) }),
          }),
          writeFile: tool({
            description: "Virtual writeFile",
            execute: async () => "unused",
            inputSchema: z.object({ content: z.string(), path: z.string() }),
          }),
        },
      })

      const parsed = JSON.parse(result.summary) as {
        imageExists: boolean
        invalidRejected: boolean
        skillLoaded: string
        toolNames: string[]
      }
      expect(parsed.imageExists).toBe(true)
      expect(parsed.invalidRejected).toBe(true)
      expect(parsed.skillLoaded).toBe("loaded:demo-skill")
      expect(parsed.toolNames).toEqual(["skill", "submitReport"])
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("runCodexDirectorChat flattens multi-turn history, streams deltas, and separates paragraphs across tool calls", async () => {
    const mock = writeAdapterMockServer("director_chat")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    const deltas: string[] = []
    let proposalCount = 0
    let sawHistoryInTool = false

    try {
      const progress = await runCodexDirectorChat({
        client,
        instructions: "Director chat system prompt",
        messages: [
          {
            content: [
              {
                data: ONE_PIXEL_PNG_DATA_URI,
                mediaType: "image",
                type: "file",
              },
              { text: "Look at Take 1", type: "text" },
            ],
            role: "user",
          },
          { content: "I see Take 1.", role: "assistant" },
          { content: "Tighten V1 pacing.", role: "user" },
        ],
        onProposalToolSuccess: () => {
          proposalCount += 1
        },
        onTextDelta: (delta) => deltas.push(delta),
        proposalToolName: "proposeRevision",
        tools: {
          proposeRevision: tool({
            description: "Propose a revision",
            execute: async ({ sawHistory, summary }) => {
              sawHistoryInTool = sawHistory
              return `proposed: ${summary}`
            },
            inputSchema: z.object({
              sawHistory: z.boolean(),
              summary: z.string().min(1),
            }),
          }),
        },
      })

      expect(progress).toEqual({ hasProposal: true, hasText: true })
      expect(proposalCount).toBe(1)
      expect(sawHistoryInTool).toBe(true)
      expect(deltas).toEqual(["Checking your cut.", "\n\nReady to render."])
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("runCodexVisionText stages wardrobe images and returns plain text", async () => {
    const mock = writeAdapterMockServer("vision_text")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    try {
      const text = await runCodexVisionText({
        client,
        imageDataUris: [ONE_PIXEL_PNG_DATA_URI, ONE_PIXEL_PNG_DATA_URI],
        prompt: "Describe the outfit.",
        system: "Wardrobe analyst.",
      })
      expect(text).toBe("charcoal wool coat (2 img, exists=true)")
    } finally {
      client.shutdown()
      mock.cleanup()
    }
  })

  test("runCodexToolAgent reports last tool validation error when turn ends without succeeding", async () => {
    const mock = writeAdapterMockServer("tool_validation_failure_without_retry")
    const client = new CodexAppServerClient({
      binaryPath: process.execPath,
      spawnArgs: [mock.scriptPath],
    })

    const originalConsoleError = console.error
    const logged: unknown[][] = []
    console.error = (...args: unknown[]) => {
      logged.push(args)
    }

    try {
      await expect(
        runCodexToolAgent<{ summary: string }>({
          agentLabel: "Burst Shooting Director",
          client,
          instructions: "System prompt",
          messages: [{ content: "Generate burst E", role: "user" }],
          toolName: "submitReport",
          tools: {
            submitReport: tool({
              description: "Submit report",
              execute: async ({ summary }) => ({ summary }),
              inputSchema: z.object({ summary: z.string().min(3) }),
            }),
          },
        })
      ).rejects.toThrow(
        /Burst Shooting Director agent completed without invoking submitReport \(Invalid tool arguments: summary:/
      )
      expect(logged.length).toBe(1)
    } finally {
      console.error = originalConsoleError
      client.shutdown()
      mock.cleanup()
    }
  })
})
