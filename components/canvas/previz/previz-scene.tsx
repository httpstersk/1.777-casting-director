"use client"

import { resolvePlacement } from "@/lib/previz/layout"

import { PrevizAssetBody, PrevizItem } from "./previz-item"
import { PrevizMannequin } from "./previz-mannequin"
import { PrevizSetPieceView } from "./previz-set-piece"
import type { PrevizViewportProps } from "./previz-types"

/** The floor, set pieces, and every character and prop. */
export function PrevizScene({
  assets,
  edits,
  highFidelity,
  layout,
  onDragChange,
  onMoveItem,
  onSelect,
  selectedId,
}: Omit<PrevizViewportProps, "handleRef" | "zoomEnabled">) {
  const { floorDepth, floorWidth } = layout
  const gridSize = Math.max(floorWidth, floorDepth)

  return (
    <>
      <color args={["#2b2b31"]} attach="background" />
      <ambientLight intensity={1.2} />
      <hemisphereLight args={["#ffffff", "#555560", 1.1]} />
      <directionalLight intensity={2.2} position={[6, 10, 8]} />

      <mesh position={[0, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[floorWidth, floorDepth]} />
        <meshStandardMaterial color="#44444c" roughness={1} />
      </mesh>
      <gridHelper
        args={[gridSize, Math.round(gridSize), "#6b6b75", "#55555e"]}
        position={[0, 0.001, 0]}
        userData={{ hideInSnapshot: true }}
      />

      {layout.setPieces.map((piece) => (
        <PrevizSetPieceView key={piece.id} piece={piece} />
      ))}

      {assets.map((asset) => {
        const placement = layout.placements.find(
          (item) => item.assetId === asset.id
        )
        if (!placement) return null
        return (
          <PrevizItem
            floorDepth={floorDepth}
            floorWidth={floorWidth}
            id={asset.id}
            isSelected={selectedId === asset.id}
            key={asset.id}
            label={asset.label}
            onDragChange={onDragChange}
            onMove={onMoveItem}
            onSelect={onSelect}
            transform={resolvePlacement(placement, edits[asset.id])}
          >
            <PrevizAssetBody
              asset={asset}
              highFidelity={highFidelity}
              height={resolvePlacement(placement, edits[asset.id]).height}
            />
          </PrevizItem>
        )
      })}

      {(layout.extras ?? []).map((extra) => {
        const transform = resolvePlacement(extra, edits[extra.id])
        return (
          <PrevizItem
            floorDepth={floorDepth}
            floorWidth={floorWidth}
            id={extra.id}
            isSelected={selectedId === extra.id}
            key={extra.id}
            label={extra.label}
            onDragChange={onDragChange}
            onMove={onMoveItem}
            onSelect={onSelect}
            transform={transform}
          >
            <PrevizMannequin
              color={extra.color ?? "#8a8f99"}
              height={transform.height}
              pose={extra.pose}
            />
          </PrevizItem>
        )
      })}
    </>
  )
}
