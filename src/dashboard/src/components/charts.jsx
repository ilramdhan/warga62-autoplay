// Grafik (Recharts lewat komponen chart shadcn). Aturan dataviz: garis 2px, satu sumbu, grid samar, warna seri
// mengikuti entitas (mode/akun), legenda untuk ≥2 seri, tooltip dengan crosshair, tabel tersedia di halaman.
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

export function NoData({ title, children }) {
  return (
    <Empty className="min-h-[200px] border border-dashed">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {children ? <EmptyDescription>{children}</EmptyDescription> : null}
      </EmptyHeader>
    </Empty>
  );
}

/**
 * Grafik garis serbaguna.
 * @param {{ data: object[], x: string, series: Array<{key:string, label:string, color:string}>,
 *   yFormat?: (v:number)=>string, xFormat?: (v:any)=>string, domain?: any[], reversed?: boolean, height?: number,
 *   ariaLabel: string }} p
 */
export function LineSeries({
  data,
  x,
  series,
  yFormat,
  xFormat,
  domain,
  ticks,
  reversed,
  height = 240,
  ariaLabel,
  step,
}) {
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }]));
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height }} role="img" aria-label={ariaLabel}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 4 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={x} tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={xFormat} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={52}
          tickMargin={4}
          domain={domain}
          ticks={ticks}
          reversed={reversed}
          tickFormatter={yFormat}
          allowDecimals={false}
        />
        <ChartTooltip
          cursor={{ strokeWidth: 1 }}
          content={
            <ChartTooltipContent
              indicator="line"
              labelFormatter={(v) => (xFormat ? xFormat(v) : v)}
              formatter={(value, name) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{config[name]?.label ?? name}</span>
                  <span className="font-medium text-foreground num">{yFormat ? yFormat(value) : value}</span>
                </div>
              )}
            />
          }
        />
        {series.length > 1 ? <ChartLegend content={<ChartLegendContent />} /> : null}
        {series.map((s) => (
          <Line
            key={s.key}
            dataKey={s.key}
            type={step ? 'stepAfter' : 'linear'}
            strokeDasharray={s.dash}
            stroke={`var(--color-${s.key})`}
            strokeWidth={2}
            dot={data.length < 12 ? { r: 3, strokeWidth: 0, fill: `var(--color-${s.key})` } : false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
            connectNulls
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
