"use client";

import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

interface AspectRatioPickerProps<T extends string> {
  label?: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

function getBoxDimensions(ratio: string): { width: number; height: number } {
  switch (ratio) {
    case "16:9":
      return { width: 22, height: 12 };
    case "9:16":
      return { width: 12, height: 20 };
    case "4:3":
      return { width: 18, height: 14 };
    case "3:2":
      return { width: 20, height: 13 };
    case "4:5":
      return { width: 14, height: 18 };
    case "2:3":
      return { width: 13, height: 20 };
    case "1:1":
    default:
      return { width: 16, height: 16 };
  }
}

export function AspectRatioPicker<T extends string>({
  label = "Aspect Ratio",
  options,
  value,
  onChange,
  disabled,
}: AspectRatioPickerProps<T>) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div
        className={cn(
          "grid gap-2",
          options.length <= 3
            ? "grid-cols-3"
            : options.length === 4
              ? "grid-cols-4"
              : "grid-cols-4"
        )}
      >
        {options.map((ratio) => {
          const active = value === ratio;
          const dims = getBoxDimensions(ratio);
          return (
            <button
              key={ratio}
              type="button"
              disabled={disabled}
              onClick={() => onChange(ratio)}
              className={cn(
                "flex flex-col items-center justify-center gap-1.5 rounded-xl border py-2.5 px-2 text-xs font-medium transition-all cursor-pointer disabled:opacity-50",
                active
                  ? "border-primary bg-primary/12 text-primary dark:text-violet-200 shadow-sm shadow-primary/10"
                  : "border-border bg-background/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
              )}
            >
              {ratio === "auto" ? (
                <span className="inline-flex h-5 items-center justify-center text-[10px] font-mono uppercase tracking-wider">
                  AUTO
                </span>
              ) : (
                <span
                  className={cn(
                    "rounded-[3px] border-2 transition-colors",
                    active ? "border-primary bg-primary/20" : "border-muted-foreground/50"
                  )}
                  style={{ width: dims.width, height: dims.height }}
                />
              )}
              <span className="font-mono text-[11px]">{ratio}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
