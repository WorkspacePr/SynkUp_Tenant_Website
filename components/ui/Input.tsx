import * as React from "react";

import { cn } from "@/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  suffix?: React.ReactNode;
  controlSize?: "default" | "dashboard";
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, suffix, controlSize = "default", ...props }, ref) => (
    <div
      className={cn(
        "flex items-center border bg-card px-4 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30",
        controlSize === "dashboard" ? "h-11 rounded-xl" : "h-13 rounded-[1.15rem] shadow-[0_12px_26px_-24px_rgba(15,23,42,0.7)]",
        error ? "border-destructive" : "border-border",
      )}
    >
      <input
        ref={ref}
        className={cn(
          "h-full w-full border-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground",
          className,
        )}
        aria-invalid={error || props["aria-invalid"] || undefined}
        {...props}
      />
      {suffix ? (
        <span className="ml-3 shrink-0 pointer-events-auto inline-flex items-center">
          {suffix}
        </span>
      ) : null}
    </div>
  ),
);

Input.displayName = "Input";
