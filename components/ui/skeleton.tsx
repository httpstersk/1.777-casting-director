import { cn } from "@/lib/utils"

function Skeleton({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("relative overflow-hidden rounded-inset bg-muted", className)}
      {...props}
    >
      <span aria-hidden="true" className="canvas-shimmer-sweep" />
      {children}
    </div>
  )
}

export { Skeleton }
