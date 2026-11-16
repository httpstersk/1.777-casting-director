"use client"

import { useAtomValue } from "jotai"

import { Button } from "@/components/ui/button"
import {
  CameraIcon,
  DeleteIcon,
  DuplicateIcon,
  HideIcon,
  ResetIcon,
  ShowIcon,
} from "@/lib/icons"
import type { PrevizTransform } from "@/lib/pipeline/types"
import { previzLiveTransformAtom } from "@/lib/previz/editor-atoms"
import type { PrevizObject } from "@/lib/previz/objects"
import { MAX_SCALE, MIN_SCALE } from "@/lib/previz/transform"
import { isSafeMediaSrc } from "@/lib/utils/dom"

import { PrevizNumberField } from "./previz-number-field"

const AXES = ["x", "y", "z"] as const

interface PrevizInspectorProps {
  /** The blocking-frame thumbnail, shown when the camera is selected. */
  blockingFrameUrl?: string
  object: PrevizObject
  onDelete: () => void
  onDropToFloor: () => void
  onDuplicate: () => void
  onFovChange: (fov: number) => void
  onHiddenChange: (hidden: boolean) => void
  onLookThrough: () => void
  onPatch: (patch: Partial<PrevizTransform>) => void
  onReset: () => void
  /** Field of view of the blocking camera, for the camera's own field. */
  fov: number
}

function Section({
  children,
  title,
}: {
  children: React.ReactNode
  title: string
}) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="px-1 text-xs text-hud-foreground/55">{title}</h3>
      <div className="flex gap-1">{children}</div>
    </section>
  )
}

/** Exact numbers for the selected object, and the actions that apply to it. */
export function PrevizInspector({
  blockingFrameUrl,
  fov,
  object,
  onDelete,
  onDropToFloor,
  onDuplicate,
  onFovChange,
  onHiddenChange,
  onLookThrough,
  onPatch,
  onReset,
}: PrevizInspectorProps) {
  const live = useAtomValue(previzLiveTransformAtom)
  const transform =
    live?.id === object.id ? live.transform : object.transform
  const { position, rotation, scale } = transform
  const isCamera = object.kind === "camera"
  const isSet = object.kind === "set"

  function patchAxis(
    group: "position" | "rotation",
    axis: (typeof AXES)[number],
    value: number
  ) {
    onPatch({ [group]: { ...transform[group], [axis]: value } })
  }

  function patchSize(axis: (typeof AXES)[number], value: number) {
    const factor = value / object.size[axis]
    onPatch({
      scale:
        object.scaleMode === "uniform"
          ? { x: factor, y: factor, z: factor }
          : { ...scale, [axis]: factor },
    })
  }

  const sizeLabels = { x: "W", y: "H", z: "D" } as const
  const sizeLimits = (axis: (typeof AXES)[number]) => ({
    max: object.size[axis] * MAX_SCALE,
    min: object.size[axis] * MIN_SCALE,
  })
  const rotationAxes: readonly (typeof AXES)[number][] = isCamera
    ? ["x", "y"]
    : AXES

  return (
    <aside
      aria-label={`${object.label} transform`}
      className="nowheel absolute top-14 right-2.5 bottom-10 z-10 flex w-60 flex-col gap-2.5 overflow-y-auto rounded-group bg-hud p-3 text-xs text-hud-foreground"
    >
      <header className="flex items-center gap-1.5 px-1">
        <h2 className="min-w-0 flex-1 truncate font-medium">{object.label}</h2>
        {object.isEdited && (
          <span className="shrink-0 text-hud-foreground/55">Edited</span>
        )}
      </header>

      <Section title="Position (m)">
        {AXES.map((axis) => (
          <PrevizNumberField
            aria-label={`Position ${axis.toUpperCase()}`}
            key={axis}
            label={axis.toUpperCase()}
            max={100}
            min={isCamera || axis !== "y" ? -100 : 0}
            onCommit={(value) => patchAxis("position", axis, value)}
            step={0.1}
            value={position[axis]}
          />
        ))}
      </Section>

      <Section title={isCamera ? "Aim (°)" : "Rotation (°)"}>
        {rotationAxes.map((axis) => (
          <PrevizNumberField
            aria-label={
              isCamera
                ? axis === "x"
                  ? "Pitch"
                  : "Yaw"
                : `Rotation ${axis.toUpperCase()}`
            }
            key={axis}
            label={isCamera ? (axis === "x" ? "P" : "Y") : axis.toUpperCase()}
            max={180}
            min={-180}
            onCommit={(value) => patchAxis("rotation", axis, value)}
            step={1}
            value={rotation[axis]}
          />
        ))}
      </Section>

      {isCamera ? (
        <Section title="Lens">
          <PrevizNumberField
            aria-label="Field of view"
            label="FOV"
            max={100}
            min={10}
            onCommit={onFovChange}
            step={1}
            value={fov}
          />
        </Section>
      ) : object.scaleMode === "uniform" ? (
        <Section title="Size (m)">
          <PrevizNumberField
            aria-label={object.kind === "prop" ? "Size" : "Height"}
            label={object.kind === "prop" ? "Size" : "Height"}
            {...sizeLimits("y")}
            onCommit={(value) => patchSize("y", value)}
            step={0.05}
            value={object.size.y * scale.y}
          />
        </Section>
      ) : (
        <Section title="Size (m)">
          {AXES.map((axis) => (
            <PrevizNumberField
              aria-label={`Size ${sizeLabels[axis]}`}
              key={axis}
              label={sizeLabels[axis]}
              {...sizeLimits(axis)}
              onCommit={(value) => patchSize(axis, value)}
              step={0.05}
              value={object.size[axis] * scale[axis]}
            />
          ))}
        </Section>
      )}

      {isCamera && blockingFrameUrl && isSafeMediaSrc(blockingFrameUrl) && (
        <figure className="flex flex-col gap-1">
          <figcaption className="px-1 text-hud-foreground/55">
            Blocking frame
          </figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="The blocking frame sent to Bursts"
            className="aspect-video w-full rounded-field object-cover"
            src={blockingFrameUrl}
          />
        </figure>
      )}

      <footer className="mt-auto flex flex-wrap gap-1">
        {isCamera && (
          <Button onClick={onLookThrough} size="sm" variant="hud">
            <CameraIcon aria-hidden="true" />
            Look through
          </Button>
        )}
        <Button
          disabled={!object.isEdited}
          onClick={onReset}
          size="sm"
          variant="hud"
        >
          <ResetIcon aria-hidden="true" />
          Reset
        </Button>
        {!isCamera && (
          <Button
            disabled={position.y === 0}
            onClick={onDropToFloor}
            size="sm"
            variant="hud"
          >
            Drop to floor
          </Button>
        )}
        {isSet && (
          <>
            <Button onClick={onDuplicate} size="sm" variant="hud">
              <DuplicateIcon aria-hidden="true" />
              Duplicate
            </Button>
            <Button
              onClick={() => onHiddenChange(!object.isHidden)}
              size="sm"
              variant="hud"
            >
              {object.isHidden ? (
                <ShowIcon aria-hidden="true" />
              ) : (
                <HideIcon aria-hidden="true" />
              )}
              {object.isHidden ? "Show" : "Hide"}
            </Button>
            <Button onClick={onDelete} size="sm" variant="hud">
              <DeleteIcon aria-hidden="true" />
              Delete
            </Button>
          </>
        )}
      </footer>
    </aside>
  )
}
