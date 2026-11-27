import { cn } from "@/lib/utils";

export function ProgressBar({ label, percentage, warning = false }: Readonly<{
  label: string;
  percentage: number;
  warning?: boolean;
}>) {
  const width = Math.min(Math.max(percentage, 0), 100);
  const tone = warning && percentage >= 100 ? "bg-red-600"
    : warning && percentage >= 80 ? "bg-amber-500"
    : "bg-emerald-600";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(width)}
      aria-valuetext={`${Math.round(percentage)}%`}
      className="h-3 overflow-hidden rounded-full bg-zinc-100"
    >
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${width}%` }} />
    </div>
  );
}
