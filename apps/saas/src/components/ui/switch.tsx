import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "#/lib/utils";

export const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-panel-2 p-0.5 shadow-xs transition-[background-color,border-color] duration-200 focus-visible:ring-2 focus-visible:ring-coral-500/35 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-ink-1 data-[state=checked]:bg-ink-1",
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        "pointer-events-none block h-4.5 w-4.5 rounded-full bg-panel shadow-xs transition-[transform,background-color] duration-200 motion-reduce:transition-none data-[state=checked]:translate-x-5 data-[state=checked]:bg-page data-[state=unchecked]:translate-x-0",
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = SwitchPrimitive.Root.displayName;
