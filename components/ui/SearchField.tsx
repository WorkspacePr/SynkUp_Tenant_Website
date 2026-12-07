import { Search } from "lucide-react";
import { cn } from "@/utils";

type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
};

export function SearchField({ value, onChange, placeholder, className }: SearchFieldProps) {
  return <label className={cn("flex h-11 min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-4 text-muted-foreground transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30", className)}>
    <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
    <span className="sr-only">{placeholder}</span>
    <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
  </label>;
}
