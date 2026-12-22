import { describe, expect, test } from "bun:test"

import { buildCanvasGraph } from "./build-graph"
import {
  BURST_FEATURE_TILE_HEIGHT,
  BURST_FEATURE_TILE_WIDTH,
  BURST_TILE_HEIGHT,
  BURST_TILE_WIDTH,
  computeShotListGroupHeight,
  computeStepGroupHeight,
  computeVideoSheetsGroupHeight,
  FRAME_TILE_HEIGHT,
  getCanvasFitPadding,
  SCENE_INPUT_HEIGHT,
  SELECT_ROW_HEIGHT,
  SHOT_LIST_WIDTH,
  STEP_GROUP_SPECS,
  VIDEO_SHEET_TILE_HEIGHT,
} from "./layout"
import type { PipelineCounts } from "./pipeline-counts"
import { resolveEdgeUnlocked, resolveStepUnlocked } from "./step-status"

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

  test("includes 11 ordered step groups with Step 02 Props next to Reference and per-character edges", () => {
    expect(STEP_GROUP_SPECS).toHaveLength(11)
    expect(STEP_GROUP_SPECS.map((spec) => [spec.code, spec.stepId])).toEqual([
      ["01", "reference"],
      ["02", "props"],
      ["03", "casting"],
      ["04", "sheets"],
      ["05", "videoSheets"],
      ["06", "scene"],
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
    expect(
      computeStepGroupHeight("sheets", {
        selectedCount: 2,
        uploadedSheetCount: 1,
      })
    ).toBeGreaterThan(computeStepGroupHeight("sheets"))
    expect(computeStepGroupHeight("props", { propCount: 2 })).toBeGreaterThan(
      computeStepGroupHeight("props")
    )

    const populated = buildCanvasGraph({
      directorTakes: [],
      extraCharacters: [{ id: "extra-1", slot: 11 }],
      isDirectCast: false,
      propSheetIds: ["prop-1"],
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
          edge.id === "edge-reference-to-props" &&
          edge.source === "group-reference" &&
          edge.target === "group-props"
      )
    ).toBe(true)
    expect(
      populated.edges.some(
        (edge) =>
          edge.id === "edge-props-to-casting" &&
          edge.source === "group-props" &&
          edge.target === "group-casting"
      )
    ).toBe(true)
    expect(
      populated.edges.some(
        (edge) =>
          edge.id === "edge-scene-to-previz" &&
          edge.source === "group-scene" &&
          edge.target === "group-previz"
      )
    ).toBe(true)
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

    // Structural sharing: toggling a variant keeps static nodes/edges and unchanged groups ===.
    expect(populated.nodes.find((n) => n.id === "node-selfie-input")).toBe(
      empty.nodes.find((n) => n.id === "node-selfie-input")
    )
    expect(populated.nodes.find((n) => n.id === "group-casting")).toBe(
      empty.nodes.find((n) => n.id === "group-casting")
    )
    expect(populated.edges.find((e) => e.id === "edge-scene-to-previz")).toBe(
      empty.edges.find((e) => e.id === "edge-scene-to-previz")
    )
  })

  test("includes Burst G (Scene Digest) tile and selects row while keeping SELECT_ROW_HEIGHT anchored to the 6-row baseline", () => {
    const { nodes } = buildCanvasGraph({
      directorTakes: [],
      extraCharacters: [],
      isDirectCast: false,
      propSheetIds: [],
      selectBurstIds: ["E", "G"],
      selectedVariantNumbers: [1],
      uploadedCharacterSheets: [],
    })

    const burstG = nodes.find((node) => node.id === "node-burst-G")
    expect(burstG).toBeDefined()
    expect(burstG?.type).toBe("burstTile")

    const selectRowG = nodes.find((node) => node.id === "node-select-row-G")
    expect(selectRowG).toBeDefined()
    expect(selectRowG?.type).toBe("selectRow")
    expect(burstG?.width).toBe(BURST_FEATURE_TILE_WIDTH)
    expect(burstG?.height).toBe(BURST_FEATURE_TILE_HEIGHT)

    const burstA = nodes.find((node) => node.id === "node-burst-A")
    const burstF = nodes.find((node) => node.id === "node-burst-F")
    expect(burstA?.width).toBe(BURST_TILE_WIDTH)
    expect(burstF?.position.y).toBeGreaterThan(burstA?.position.y ?? 0)
    expect(burstG?.position.y).toBeGreaterThan(
      (burstF?.position.y ?? 0) + BURST_TILE_HEIGHT
    )
    expect(
      nodes.filter((node) => node.type === "sectionLabel").map((n) => n.id)
    ).toEqual(["node-burst-label-camera", "node-burst-label-digest"])
    expect(computeStepGroupHeight("bursts")).toBeGreaterThanOrEqual(
      (burstG?.position.y ?? 0) + BURST_FEATURE_TILE_HEIGHT
    )
    expect(SELECT_ROW_HEIGHT).toBeGreaterThan(180)
    expect(FRAME_TILE_HEIGHT).toBeGreaterThan(160)
  })

  test("reserves room in Step 06 Scene for Mood Board Style blend, Director notes, Scene Digest toggle, and brief textarea", () => {
    const fixedControlsHeight = 225 + 36 + 36 + 178 + 36 + 50
    expect(SCENE_INPUT_HEIGHT - fixedControlsHeight).toBeGreaterThanOrEqual(120)
    expect(computeStepGroupHeight("scene")).toBeGreaterThan(SCENE_INPUT_HEIGHT)
  })

  test("sizes Step 10 Storyboard to a 3-module grid and expands height cleanly from 1 row to 2 rows", () => {
    expect(SHOT_LIST_WIDTH).toBe(BURST_FEATURE_TILE_WIDTH)
    expect(computeShotListGroupHeight(2)).toBeGreaterThan(
      computeShotListGroupHeight(1)
    )

    const oneRow = buildCanvasGraph({
      directorTakes: [],
      extraCharacters: [],
      isDirectCast: false,
      propSheetIds: [],
      selectBurstIds: ["E"],
      selectedVariantNumbers: [1],
      shotRowCount: 1,
      uploadedCharacterSheets: [],
    })
    const twoRows = buildCanvasGraph({
      directorTakes: [],
      extraCharacters: [],
      isDirectCast: false,
      propSheetIds: [],
      selectBurstIds: ["E"],
      selectedVariantNumbers: [1],
      shotRowCount: 2,
      uploadedCharacterSheets: [],
    })

    const groupOne = oneRow.nodes.find((node) => node.id === "group-shotlist")
    const groupTwo = twoRows.nodes.find((node) => node.id === "group-shotlist")
    const editorOne = oneRow.nodes.find((node) => node.id === "node-shot-list")
    const editorTwo = twoRows.nodes.find((node) => node.id === "node-shot-list")

    expect(groupTwo?.height).toBeGreaterThan(groupOne?.height ?? 0)
    expect(editorTwo?.height).toBeGreaterThan(editorOne?.height ?? 0)
    expect(editorOne?.width).toBe(SHOT_LIST_WIDTH)
    // Structural sharing: unrelated step groups stay referentially identical.
    expect(oneRow.nodes.find((node) => node.id === "group-director")).toBe(
      twoRows.nodes.find((node) => node.id === "group-director")
    )
  })
})

function emptyPipelineCounts(
  overrides: Partial<PipelineCounts> = {}
): PipelineCounts {
  return {
    analysingSelectsCount: 0,
    burstRun: null,
    burstsIsBusy: false,
    castingIsBusy: false,
    castingRun: null,
    directorFramesCount: 0,
    directorIsBusy: false,
    directorRun: null,
    enabledBurstsCount: 1,
    extraCharactersCount: 0,
    isDirectCast: false,
    isStoryboardDisabled: false,
    mainSelectedCount: 0,
    missingVoiceCount: 0,
    pendingSheetsCount: 0,
    plannedBurstsCount: 0,
    previzHighFidelity: false,
    previzIsBusy: false,
    previzMeshes: { ready: 0, total: 0 },
    previzState: null,
    propCounts: { included: 0, total: 0 },
    readyBurstsCount: 0,
    readyDirectorVideosCount: 0,
    readySheetsCount: 0,
    readyVariantsCount: 0,
    readyVideoSheetsCount: 0,
    sceneStillImage: null,
    selectedCount: 0,
    selectedFramesCount: 0,
    selectSets: [],
    selectsIsBusy: false,
    selfieImage: null,
    sheetsIsBusy: false,
    shotCount: 0,
    shotListIsBusy: false,
    uploadedSheetsCount: 0,
    videoSheetGeneratingCount: 0,
    videoSheetMissingCount: 0,
    videoSheetsIsBusy: false,
    voicedCastCount: 0,
    ...overrides,
  }
}

describe("Step 02 Props unlock state", () => {
  test("unlocks Props and Reference->Props->Casting edges once a reference portrait exists", () => {
    const idle = emptyPipelineCounts()
    expect(resolveStepUnlocked("props", idle)).toBe(false)
    expect(resolveEdgeUnlocked("props", idle, "reference")).toBe(false)
    expect(resolveEdgeUnlocked("casting", idle, "props")).toBe(false)

    const withSelfie = emptyPipelineCounts({
      selfieImage: "/generated/t1/01-uploads/selfie.jpg",
    })
    expect(resolveStepUnlocked("props", withSelfie)).toBe(true)
    expect(resolveEdgeUnlocked("props", withSelfie, "reference")).toBe(true)
    expect(resolveEdgeUnlocked("casting", withSelfie, "props")).toBe(true)

    const withPropOnly = emptyPipelineCounts({
      propCounts: { included: 1, total: 1 },
    })
    expect(resolveStepUnlocked("props", withPropOnly)).toBe(true)
    expect(resolveEdgeUnlocked("props", withPropOnly, "reference")).toBe(false)
  })
})
