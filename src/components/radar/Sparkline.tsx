/** Tiny inline trend line (pure SVG, no data libraries). */
export function Sparkline({ series, className }: { series: number[]; className?: string }) {
  const w = 120;
  const h = 32;
  if (series.length < 2) return null;
  const max = Math.max(...series);
  const min = Math.min(...series);
  const span = max - min || 1;
  const pts = series.map((v, i) => `${((i / (series.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className ?? "h-8 w-28"} role="img" aria-label={`Trend: ${series.join(", ")}`}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
