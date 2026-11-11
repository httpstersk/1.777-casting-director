"use client"

import { PrevizAssetBody } from "./previz-asset-body"
import { PrevizCameraRig } from "./previz-camera-rig"
import { PrevizMannequin } from "./previz-mannequin"
import { PrevizObjectView } from "./previz-object"
import { PrevizSetPieceShape } from "./previz-set-piece"
import type { PrevizGizmoStatusRef, PrevizViewportProps } from "./previz-types"

interface PrevizSceneProps
  extends Omit<PrevizViewportProps, "handleRef" | "layoutCamera" | "zoomEnabled"> {
  status: PrevizGizmoStatusRef
}

/** The floor, and every object of the world that is not hidden. */
export function PrevizScene({
  floorDepth,
  floorWidth,
  highFidelity,
  objects,
  onDragChange,
  onLiveTransform,
  onSelect,
  onTransform,
  selectedId,
  snap,
  space,
  status,
  tool,
}: PrevizSceneProps) {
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

      {objects
        .filter((object) => !object.isHidden)
        .map((object) => {
          const { source } = object
          return (
            <PrevizObjectView
              floorDepth={floorDepth}
              floorWidth={floorWidth}
              isSelected={selectedId === object.id}
              key={object.id}
              object={object}
              onDragChange={onDragChange}
              onLiveTransform={onLiveTransform}
              onSelect={onSelect}
              onTransform={onTransform}
              snap={snap}
              space={space}
              status={status}
              tool={tool}
            >
              {source.type === "asset" ? (
                <PrevizAssetBody
                  asset={source.asset}
                  height={object.size.y}
                  highFidelity={highFidelity}
                />
              ) : source.type === "extra" ? (
                <PrevizMannequin
                  color={source.extra.color ?? "#8a8f99"}
                  height={source.extra.height}
                  pose={source.extra.pose}
                />
              ) : source.type === "set" ? (
                <PrevizSetPieceShape piece={source.piece} />
              ) : (
                <PrevizCameraRig camera={source.camera} />
              )}
            </PrevizObjectView>
          )
        })}
    </>
  )
}
