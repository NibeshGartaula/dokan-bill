import { formatNumber } from '../lib/format';

export interface BarDatum {
  label: string;
  value: number;
}

interface SimpleBarChartProps {
  data: BarDatum[];
  devanagari?: boolean;
}

export function SimpleBarChart({ data, devanagari = false }: SimpleBarChartProps) {
  if (data.length === 0) return null;

  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const chartHeight = 140;
  const barWidth = Math.max(24, Math.min(44, Math.floor(280 / data.length)));
  const gap = 10;
  const totalWidth = Math.max(300, data.length * (barWidth + gap) + gap);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${totalWidth} ${chartHeight + 44}`}
        className="h-auto w-full min-w-[280px]"
        role="img"
      >
        {data.map((d, i) => {
          const barH = Math.max(2, Math.round((d.value / maxVal) * chartHeight));
          const x = gap + i * (barWidth + gap);
          const y = chartHeight - barH + 16;
          return (
            <g key={`${d.label}-${i}`}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={6}
                fill="#0f766e"
              />
              {d.value > 0 && (
                <text
                  x={x + barWidth / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#334155"
                  fontWeight="600"
                >
                  {formatNumber(Math.round(d.value), { devanagari })}
                </text>
              )}
              <text
                x={x + barWidth / 2}
                y={chartHeight + 34}
                textAnchor="middle"
                fontSize="10"
                fill="#64748b"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
