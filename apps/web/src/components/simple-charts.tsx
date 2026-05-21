"use client";

export function LineChart({
  data,
  labelKey,
  valueKey,
  title,
  height = 160,
}: {
  data: { [key: string]: string | number }[];
  labelKey: string;
  valueKey: string;
  title: string;
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-8 text-center">No data for this period</p>
    );
  }

  const values = data.map((d) => Number(d[valueKey]));
  const max = Math.max(...values, 1);
  const width = 600;
  const pad = 24;
  const innerH = height - pad * 2;
  const step = data.length > 1 ? (width - pad * 2) / (data.length - 1) : 0;

  const points = data
    .map((d, i) => {
      const x = pad + i * step;
      const y = pad + innerH - (Number(d[valueKey]) / max) * innerH;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-full">
        <polyline
          fill="none"
          stroke="#0c87e9"
          strokeWidth="2"
          points={points}
        />
        {data.map((d, i) => {
          const x = pad + i * step;
          const y = pad + innerH - (Number(d[valueKey]) / max) * innerH;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="4" fill="#0c87e9" />
              <text
                x={x}
                y={height - 4}
                textAnchor="middle"
                className="fill-slate-500 text-[10px]"
              >
                {String(d[labelKey]).slice(5, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function BarChart({
  data,
  labelKey,
  valueKey,
  title,
}: {
  data: { [key: string]: string | number }[];
  labelKey: string;
  valueKey: string;
  title: string;
}) {
  const max = Math.max(...data.map((d) => Number(d[valueKey])), 1);
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      <div className="flex items-end gap-1 h-32">
        {data.map((d, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="w-full rounded-t bg-brand-500 min-h-[2px]"
              style={{
                height: `${(Number(d[valueKey]) / max) * 100}%`,
              }}
            />
            <span className="text-[10px] text-slate-500">{d[labelKey]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
