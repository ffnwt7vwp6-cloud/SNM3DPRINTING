import { Star } from "lucide-react";

export const Stars = ({ value = 0, size = "h-4 w-4", onPick, testid }) => (
  <span className="inline-flex gap-0.5" data-testid={testid}>
    {[1, 2, 3, 4, 5].map((n) => {
      const icon = <Star className={`${size} ${n <= Math.round(value) ? "fill-[#FFB800] text-[#FFB800]" : "text-white/20"}`} />;
      return onPick ? (
        <button key={n} type="button" onClick={() => onPick(n)} aria-label={`${n} stars`} data-testid={`${testid}-${n}`}
          className="transition-transform hover:scale-110">{icon}</button>
      ) : <span key={n}>{icon}</span>;
    })}
  </span>
);
