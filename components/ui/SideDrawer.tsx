"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils";

export function SideDrawer({ title, description, onClose, children, darkMode, busy = false }: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  darkMode?: boolean;
  busy?: boolean;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (!panelRef.current?.contains(document.activeElement)) return;
      if (event.key === "Escape") { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== "Tab") return;
      const controls = [...(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])') ?? [])];
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previouslyFocused?.focus(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" onMouseDown={onClose}>
      <aside ref={panelRef} role="dialog" aria-modal="true" aria-label={title} aria-busy={busy} className={cn(
        "scrollbar-dashboard ml-auto h-full w-full max-w-[760px] overflow-y-auto border-l shadow-2xl",
        darkMode ? "border-slate-700 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-950",
      )} onMouseDown={(event) => event.stopPropagation()}>
        <div className={cn(
          "sticky top-0 z-30 flex items-center justify-between border-b px-5 py-4 backdrop-blur-xl sm:px-6",
          darkMode ? "border-slate-800 bg-slate-900/95" : "border-slate-200 bg-white/95",
        )}>
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{title}</div>
            {description ? <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</div> : null}
          </div>
          <Button ref={closeRef} variant="ghost" size="icon" onClick={onClose} aria-label={`Close ${title}`}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        {children}
      </aside>
    </div>
  );
}
