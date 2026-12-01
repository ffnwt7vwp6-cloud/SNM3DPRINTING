export const TermsText = ({ text }) => {
  const blocks = text.split(/\n\s*\n|\n(?=## )/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4" data-testid="terms-text">
      {blocks.map((b, i) => {
        if (b.startsWith("## ")) {
          const [head, ...rest] = b.split("\n");
          return (
            <div key={i} className="pt-6">
              <h2 className="font-display text-xl font-bold tracking-tight">{head.slice(3)}</h2>
              {rest.length > 0 && <p className="mt-3 leading-relaxed text-white/70">{rest.join(" ")}</p>}
            </div>
          );
        }
        return <p key={i} className="leading-relaxed text-white/70">{b}</p>;
      })}
    </div>
  );
};
