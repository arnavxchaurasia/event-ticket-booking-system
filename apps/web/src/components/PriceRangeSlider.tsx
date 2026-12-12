interface PriceRangeSliderProps {
  minPriceDollars: string;
  maxPriceDollars: string;
  onChange: (nextMin: string, nextMax: string) => void;
  ceiling?: number;
}

export function PriceRangeSlider({
  minPriceDollars,
  maxPriceDollars,
  onChange,
  ceiling = 500,
}: PriceRangeSliderProps) {
  const parsedMin = Number(minPriceDollars);
  const parsedMax = Number(maxPriceDollars);

  const minVal =
    minPriceDollars.trim() && Number.isFinite(parsedMin)
      ? Math.max(0, Math.min(ceiling, parsedMin))
      : 0;
  const maxVal =
    maxPriceDollars.trim() && Number.isFinite(parsedMax)
      ? Math.max(0, Math.min(ceiling, parsedMax))
      : ceiling;

  const leftPct = Math.min(100, Math.max(0, (minVal / ceiling) * 100));
  const rightPct = Math.min(100, Math.max(leftPct, (maxVal / ceiling) * 100));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-text-dim">Price range</span>
        <span className="font-mono text-text font-semibold">
          ${minVal} – ${maxVal >= ceiling && !maxPriceDollars.trim() ? `${ceiling}+` : maxVal}
        </span>
      </div>

      <div className="relative h-7 flex items-center">
        <div className="w-full h-1.5 rounded-full bg-surface-2 border border-line/60 overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-all duration-150 motion-reduce:transition-none"
            style={{
              marginLeft: `${leftPct}%`,
              width: `${Math.max(0, rightPct - leftPct)}%`,
            }}
          />
        </div>

        <input
          type="range"
          aria-label="Min price slider"
          min={0}
          max={ceiling}
          step={5}
          value={minVal}
          onChange={(e) => {
            const nextMin = Math.min(Number(e.target.value), maxVal);
            onChange(nextMin === 0 ? '' : String(nextMin), maxPriceDollars);
          }}
          className="range-slider absolute inset-0 w-full pointer-events-none"
        />
        <input
          type="range"
          aria-label="Max price slider"
          min={0}
          max={ceiling}
          step={5}
          value={maxVal}
          onChange={(e) => {
            const nextMax = Math.max(Number(e.target.value), minVal);
            onChange(minPriceDollars, nextMax >= ceiling ? '' : String(nextMax));
          }}
          className="range-slider absolute inset-0 w-full pointer-events-none"
        />
      </div>
    </div>
  );
}
