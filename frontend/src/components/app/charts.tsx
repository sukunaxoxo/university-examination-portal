/**
 * Lightweight chart components (bars, trends, donuts) used by analytics pages.
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Point } from "@/types/api";
import { EmptyState } from "./feedback";

const axis = { stroke: "var(--slate)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = { contentStyle: { background: "white", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, boxShadow: "var(--shadow-panel)" }, labelStyle: { color: "var(--ink)", fontWeight: 600 } };
const PALETTE = ["var(--cobalt)", "var(--coral)", "oklch(0.78 0.16 117)", "var(--ink)", "oklch(0.7 0.08 268)", "var(--warning)"];

function NoData() { return <EmptyState title="No data yet" description="This chart fills in once results are published for the selected range." className="py-8" />; }

export function TrendChart({ data, unit = "%", name = "Score", color = "var(--role)", height = 240 }: { data: Point[]; unit?: string; name?: string; color?: string; height?: number }) {
  if (!data.length) return <NoData />;
  return (
    <div style={{ height }} role="img" aria-label={`${name} trend: ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs><linearGradient id={`g-${name}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.22} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="label" {...axis} />
          <YAxis {...axis} domain={unit === "%" ? [0, 100] : ["auto", "auto"]} />
          <Tooltip {...tooltipStyle} formatter={(v: number) => [`${v}${unit}`, name]} />
          <Area type="monotone" dataKey="value" name={name} stroke={color} strokeWidth={2.2} fill={`url(#g-${name})`} dot={{ r: 3, fill: color }} animationDuration={700} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarsChart({ data, unit = "%", name = "Average", horizontal = false, color = "var(--role)", height = 240 }: { data: Point[]; unit?: string; name?: string; horizontal?: boolean; color?: string; height?: number }) {
  if (!data.length) return <NoData />;
  return (
    <div style={{ height: horizontal ? Math.max(160, data.length * 38) : height }} role="img" aria-label={`${name}: ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 16, left: horizontal ? 8 : -16, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" horizontal={!horizontal} vertical={horizontal} />
          {horizontal ? <><XAxis type="number" {...axis} domain={unit === "%" ? [0, 100] : [0, "auto"]} /><YAxis type="category" dataKey="label" {...axis} width={130} /></> : <><XAxis dataKey="label" {...axis} interval={0} /><YAxis {...axis} /></>}
          <Tooltip {...tooltipStyle} cursor={{ fill: "var(--role-soft)" }} formatter={(v: number) => [`${v}${unit}`, name]} />
          <Bar dataKey="value" name={name} fill={color} radius={horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0]} maxBarSize={36} animationDuration={700} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LinesChart({ data, series, height = 260 }: { data: Record<string, string | number>[]; series: { key: string; name: string }[]; height?: number }) {
  if (!data.length) return <NoData />;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="label" {...axis} /><YAxis {...axis} domain={[0, 100]} />
          <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} />
          {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={{ r: 3 }} animationDuration={700} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({ data, height = 220 }: { data: Point[]; height?: number }) {
  if (!data.length || data.every((d) => d.value === 0)) return <NoData />;
  return (
    <div style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${d.value}`).join(", ")}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="label" innerRadius="55%" outerRadius="85%" paddingAngle={2} animationDuration={700}>
            {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="white" />)}
          </Pie>
          <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} iconType="square" />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
