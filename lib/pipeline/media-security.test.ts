import { describe, expect, test } from "bun:test"

import { detectAudioContainer } from "./media-security"

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))
const pad = (bytes: number[]) =>
  new Uint8Array([...bytes, 0, 0, 0, 0, 0, 0, 0, 0])

describe("detectAudioContainer", () => {
  test("recognises WAV", () => {
    expect(
      detectAudioContainer(
        pad([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE")])
      )
    ).toBe("wav")
  })

  test("recognises M4A", () => {
    expect(
      detectAudioContainer(pad([0, 0, 0, 0x20, ...ascii("ftypM4A ")]))
    ).toBe("m4a")
  })

  test("recognises MP3 with an ID3 tag or a bare frame", () => {
    expect(detectAudioContainer(pad(ascii("ID3")))).toBe("mp3")
    expect(detectAudioContainer(pad([0xff, 0xfb, 0x90]))).toBe("mp3")
  })

  test("rejects images, WebP, and empty input", () => {
    expect(detectAudioContainer(pad([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
    expect(
      detectAudioContainer(
        pad([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")])
      )
    ).toBeNull()
    expect(detectAudioContainer(new Uint8Array())).toBeNull()
  })
})
