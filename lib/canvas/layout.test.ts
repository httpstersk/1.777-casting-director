import { describe, expect, test } from "bun:test"

import { buildCanvasGraph } from "./build-graph"
import {
  computeVideoSheetsGroupHeight,
  getCanvasFitPadding,
  STEP_GROUP_SPECS,
  VIDEO_SHEET_TILE_HEIGHT,
} from "./layout"

describe("getCanvasFitPadding", () => {
  test("returns asymmetric pixel padding clearing top header and bottom dock", () => {
    const stepPadding = getCanvasFitPadding({
      mode: "step",
      viewportHeight: 900,
      viewportWidth: 1440,
    })
    const overviewPadding = getCanvasFitPadding({
      mode: "overview",
      viewportHeight: 900,
      viewportWidth: 1440,
    })

    expect(stepPadding).toEqual({
      bottom: 104,
      left: 40,
      right: 40,
      top: 92,
    })
    expect(overviewPadding).toEqual({
      bottom: 100,
      left: 28,
      right: 28,
      top: 88,
    })
  })

  test("adds desktop sidebar clearance on open edges", () => {
    const padding = getCanvasFitPadding({
      leftSidebarOpen: true,
      mode: "step",
      rightSidebarOpen: true,
      viewportHeight: 900,
      viewportWidth: 1440,
    })

    expect(padding).toEqual({
      bottom: 104,
      left: 384,
      right: 384,
      top: 92,
    })
  })

  test("clamps padding proportionally on narrow viewports so usable area stays positive", () => {
    const narrow = getCanvasFitPadding({
      leftSidebarOpen: true,
      mode: "step",
      rightSidebarOpen: true,
      viewportHeight: 360,
      viewportWidth: 700,
    })

    expect(narrow.left + narrow.right).toBeLessThanOrEqual(700 - 240)
    expect(narrow.top + narrow.bottom).toBeLessThanOrEqual(360 - 180)
    expect(narrow.left).toBe(narrow.right)

    const tiny = getCanvasFitPadding({
      leftSidebarOpen: true,
      mode: "overview",
      viewportHeight: 200,
      viewportWidth: 320,
    })
    expect(tiny.left + tiny.right).toBeLessThanOrEqual(160)
    expect(tiny.top + tiny.bottom).toBeLessThanOrEqual(100)
  })
})

describe("buildCanvasGraph", () => {
  test("assigns explicit frame-0 width/height and shared style reference on every node", () => {
    const { nodes } = buildCanvasGraph({
      directorTakes: [{ id: "take-2", slots: [1, 2], takeNumber: 2 }],
      extraCharacters: [{ id: "extra-1", slot: 11 }],
      isDirectCast: false,
      propSheetIds: ["prop-1"],
      selectBurstIds: ["A", "B", "C"],
      selectedVariantNumbers: [1, 3],
      uploadedCharacterSheets: [{ id: "sheet-1", slot: 21 }],
    })

    expect(nodes.length).toBeGreaterThan(25)

    const sharedStyle = nodes[0]?.style
    expect(sharedStyle).toEqual({ pointerEvents: "all" })

    for (const node of nodes) {
      expect(typeof node.width).toBe("number")
      expect(typeof node.height).toBe("number")
      expect(node.width!).toBeGreaterThan(0)
      expect(node.height!).toBeGreaterThan(0)
      expect(node.style).toBe(sharedStyle)
    }
  })

  test("includes 11 ordered step groups with Step 04 Video Sheets and per-character edges", () => {
    expect(STEP_GROUP_SPECS).toHaveLength(11)
    expect(STEP_GROUP_SPECS.map((spec) => [spec.code, spec.stepId])).toEqual([
      ["01", "reference"],
      ["02", "casting"],
      ["03", "sheets"],
      ["04", "videoSheets"],
      ["05", "scene"],
      ["06", "props"],
      ["07", "previz"],
      ["08", "bursts"],
      ["09", "selects"],
      ["10", "shotList"],
      ["11", "director"],
    ])
    expect(computeVideoSheetsGroupHeight(0)).toBe(
      computeVideoSheetsGroupHeight(1)
    )
    expect(computeVideoSheetsGroupHeight(2)).toBeGreaterThan(
      computeVideoSheetsGroupHeight(1) + VIDEO_SHEET_TILE_HEIGHT
    )

    const populated = buildCanvasGraph({
      directorTakes: [],
      extraCharacters: [{ id: "extra-1", slot: 11 }],
      isDirectCast: false,
      propSheetIds: [],
      selectBurstIds: ["E"],
      selectedVariantNumbers: [1],
      uploadedCharacterSheets: [],
    })
    const videoSheetTileIds = populated.nodes
      .filter((node) => node.type === "videoSheetTile")
      .map((node) => node.id)
    expect(videoSheetTileIds).toEqual([
      "node-video-sheet-1",
      "node-video-sheet-11",
    ])
    expect(
      populated.edges.some(
        (edge) =>
          edge.id === "edge-sheet-1-to-video-sheet" &&
          edge.source === "node-sheet-1" &&
          edge.target === "node-video-sheet-1"
      )
    ).toBe(true)
    expect(
      populated.edges.some(
        (edge) =>
          edge.id === "edge-video-sheets-to-scene" &&
          edge.source === "group-video-sheets" &&
          edge.target === "group-scene"
      )
    ).toBe(true)

    const empty = buildCanvasGraph({
      directorTakes: [],
      extraCharacters: [],
      isDirectCast: false,
      propSheetIds: [],
      selectBurstIds: ["E"],
      selectedVariantNumbers: [],
      uploadedCharacterSheets: [],
    })
    expect(
      empty.nodes.some(
        (node) =>
          node.id === "node-video-sheet-empty" &&
          node.type === "videoSheetEmpty"
      )
    ).toBe(true)
    expect(
      empty.edges.some(
        (edge) =>
          edge.id === "edge-sheets-to-video-sheets" &&
          edge.source === "group-sheets" &&
          edge.target === "group-video-sheets"
      )
    ).toBe(true)
  })
})
