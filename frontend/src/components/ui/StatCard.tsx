import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  subtext,
  icon,
  accent = "slate",
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: ReactNode;
  accent?: "slate" | "teal" | "emerald" | "blue" | "red";
}) {
  const iconStyle: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600",
    teal: "bg-teal-50 text-teal-700",
    emerald: "bg-emerald-50 text-emerald-700",
    blue: "bg-blue-50 text-blue-600",
    red: "bg-red-50 text-red-600",
  };

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-slate-500 whitespace-nowrap">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
          {subtext && <p className="mt-1 text-[11px] text-slate-500 whitespace-nowrap">{subtext}</p>}
        </div>
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconStyle[accent]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}
