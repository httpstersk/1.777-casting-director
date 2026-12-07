import { describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { getFalApiKey } from "./fal-client"
import {
  clearSavedFalApiKey,
  FalApiKeyMissingError,
  getFalKeyStatus,
  isFalApiKeyMissingError,
  maskFalApiKey,
  normalizeFalApiKey,
  resolveFalApiKey,
  saveFalApiKey,
} from "./fal-credentials"
import { clearFalKeyRequestSchema, saveFalKeyRequestSchema } from "./schemas"

async function withTempCredentialsEnv(
  run: (credentialsPath: string) => Promise<void> | void
): Promise<void> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cd-fal-creds-"))
  const credentialsPath = path.join(tempDir, "nested", "credentials.json")
  const savedEnv = {
    CASTING_DIRECTOR_CREDENTIALS_PATH:
      process.env.CASTING_DIRECTOR_CREDENTIALS_PATH,
    FAL_API_KEY: process.env.FAL_API_KEY,
    FAL_KEY: process.env.FAL_KEY,
  }

  process.env.CASTING_DIRECTOR_CREDENTIALS_PATH = credentialsPath
  delete process.env.FAL_API_KEY
  delete process.env.FAL_KEY

  try {
    await run(credentialsPath)
  } finally {
    if (savedEnv.CASTING_DIRECTOR_CREDENTIALS_PATH === undefined) {
      delete process.env.CASTING_DIRECTOR_CREDENTIALS_PATH
    } else {
      process.env.CASTING_DIRECTOR_CREDENTIALS_PATH =
        savedEnv.CASTING_DIRECTOR_CREDENTIALS_PATH
    }

    if (savedEnv.FAL_API_KEY === undefined) {
      delete process.env.FAL_API_KEY
    } else {
      process.env.FAL_API_KEY = savedEnv.FAL_API_KEY
    }

    if (savedEnv.FAL_KEY === undefined) {
      delete process.env.FAL_KEY
    } else {
      process.env.FAL_KEY = savedEnv.FAL_KEY
    }

    fs.rmSync(tempDir, { force: true, recursive: true })
  }
}

describe("fal-credentials", () => {
  test("reports unavailable and throws FalApiKeyMissingError when neither UI nor env key is set", async () => {
    await withTempCredentialsEnv(() => {
      expect(resolveFalApiKey()).toBeUndefined()
      expect(getFalKeyStatus()).toEqual({
        available: false,
        hasEnvKey: false,
        hasUiKey: false,
        source: "none",
      })

      let caught: unknown
      try {
        getFalApiKey()
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(FalApiKeyMissingError)
      expect(isFalApiKeyMissingError(caught)).toBe(true)
    })
  })

  test("falls back from FAL_API_KEY to FAL_KEY when no UI key is saved", async () => {
    await withTempCredentialsEnv(() => {
      process.env.FAL_KEY = "legacy-key:abcd1234"
      expect(resolveFalApiKey()).toBe("legacy-key:abcd1234")
      expect(getFalKeyStatus()).toEqual({
        available: true,
        hasEnvKey: true,
        hasUiKey: false,
        maskedKey: "••••1234",
        source: "env",
      })

      process.env.FAL_API_KEY = "primary-key:efgh5678"
      expect(resolveFalApiKey()).toBe("primary-key:efgh5678")
      expect(getFalKeyStatus().maskedKey).toBe("••••5678")
    })
  })

  test("saves UI key with 0600 permissions, overrides env, and reverts cleanly on clear", async () => {
    await withTempCredentialsEnv(async (credentialsPath) => {
      process.env.FAL_API_KEY = "env-key:aaaa1111"

      const savedStatus = await saveFalApiKey("  ui-key:bbbb2222  ")
      expect(savedStatus).toEqual({
        available: true,
        hasEnvKey: true,
        hasUiKey: true,
        maskedKey: "••••2222",
        source: "ui",
      })
      expect(getFalApiKey()).toBe("ui-key:bbbb2222")

      if (process.platform !== "win32") {
        const fileMode = fs.statSync(credentialsPath).mode & 0o777
        const dirMode = fs.statSync(path.dirname(credentialsPath)).mode & 0o777
        expect(fileMode).toBe(0o600)
        expect(dirMode).toBe(0o700)
      }

      const clearedStatus = await clearSavedFalApiKey()
      expect(clearedStatus).toEqual({
        available: true,
        hasEnvKey: true,
        hasUiKey: false,
        maskedKey: "••••1111",
        source: "env",
      })
      expect(getFalApiKey()).toBe("env-key:aaaa1111")
      expect(fs.existsSync(credentialsPath)).toBe(false)
    })
  })

  test("preserves unrelated keys in credentials.json when saving and clearing falApiKey", async () => {
    await withTempCredentialsEnv(async (credentialsPath) => {
      fs.mkdirSync(path.dirname(credentialsPath), { recursive: true })
      fs.writeFileSync(
        credentialsPath,
        JSON.stringify({ otherSetting: "keep-me" }),
        "utf8"
      )

      await saveFalApiKey("ui-key:cccc3333")
      await clearSavedFalApiKey()

      expect(fs.existsSync(credentialsPath)).toBe(true)
      const remaining = JSON.parse(fs.readFileSync(credentialsPath, "utf8"))
      expect(remaining).toEqual({ otherSetting: "keep-me" })
    })
  })

  test("recovers cleanly from malformed credentials.json", async () => {
    await withTempCredentialsEnv((credentialsPath) => {
      fs.mkdirSync(path.dirname(credentialsPath), { recursive: true })
      fs.writeFileSync(credentialsPath, "{ not-valid-json", "utf8")

      expect(resolveFalApiKey()).toBeUndefined()
      expect(getFalKeyStatus().available).toBe(false)
    })
  })

  test("normalizes, masks, and validates API keys via schemas", () => {
    expect(maskFalApiKey("short")).toBe("••••")
    expect(maskFalApiKey("12345678")).toBe("••••5678")
    expect(normalizeFalApiKey("  key:secret  ")).toBe("key:secret")
    expect(normalizeFalApiKey("key with space")).toBeUndefined()
    expect(normalizeFalApiKey("key\nnewline")).toBeUndefined()
    expect(normalizeFalApiKey("   ")).toBeUndefined()

    expect(
      saveFalKeyRequestSchema.safeParse({ apiKey: "  id:secret123  " }).success
    ).toBe(true)
    expect(saveFalKeyRequestSchema.safeParse({ apiKey: "   " }).success).toBe(
      false
    )
    expect(
      saveFalKeyRequestSchema.safeParse({ apiKey: "bad key" }).success
    ).toBe(false)
    expect(clearFalKeyRequestSchema.safeParse({}).success).toBe(true)
    expect(clearFalKeyRequestSchema.safeParse({ extra: true }).success).toBe(
      false
    )
  })
})
