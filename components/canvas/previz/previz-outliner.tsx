"use client"

import { Button } from "@/components/ui/button"
import { HideIcon, ShowIcon } from "@/lib/icons"
import type { PrevizObject, PrevizObjectKind } from "@/lib/previz/objects"
import { cn } from "@/lib/utils"

const GROUPS: readonly { kinds: readonly PrevizObjectKind[]; title: string }[] = [
  { kinds: ["character"], title: "Cast" },
  { kinds: ["prop"], title: "Props" },
  { kinds: ["extra"], title: "Extras" },
  { kinds: ["set"], title: "Set" },
  { kinds: ["camera"], title: "Camera" },
]

interface PrevizOutlinerProps {
  objects: readonly PrevizObject[]
  onHiddenChange: (id: string, hidden: boolean) => void
  onSelect: (id: string) => void
  selectedId: string | null
}

/** Every object of the world as a list, so any of them can be picked, including ones the view hides. */
export function PrevizOutliner({
  objects,
  onHiddenChange,
  onSelect,
  selectedId,
}: PrevizOutlinerProps) {
  return (
    <nav
      aria-label="Objects"
      className="flex w-52 shrink-0 flex-col gap-3 overflow-y-auto rounded-tile bg-secondary p-2"
    >
      {GROUPS.map((group) => {
        const items = objects.filter((object) => group.kinds.includes(object.kind))
        if (items.length === 0) return null
        return (
          <section className="flex flex-col gap-0.5" key={group.title}>
            <h3 className="px-2 pb-1 text-xs text-muted-foreground">
              {group.title}
            </h3>
            {items.map((object) => (
              <div className="flex items-center gap-0.5" key={object.id}>
                <button
                  aria-pressed={selectedId === object.id}
                  className={cn(
                    "h-7 min-w-0 flex-1 truncate rounded-full px-2.5 text-left text-xs transition-colors focus-ring hover:bg-accent",
                    selectedId === object.id && "bg-accent font-medium",
                    object.isHidden && "text-muted-foreground line-through"
                  )}
                  onClick={() => onSelect(object.id)}
                  type="button"
                >
                  {object.label}
                </button>
                {object.kind === "set" && (
                  <Button
                    aria-label={`${object.isHidden ? "Show" : "Hide"} ${object.label}`}
                    onClick={() => onHiddenChange(object.id, !object.isHidden)}
                    size="icon-sm"
                    variant="ghost"
                  >
                    {object.isHidden ? (
                      <ShowIcon aria-hidden="true" />
                    ) : (
                      <HideIcon aria-hidden="true" />
                    )}
                  </Button>
                )}
              </div>
            ))}
          </section>
        )
      })}
    </nav>
  )
}
