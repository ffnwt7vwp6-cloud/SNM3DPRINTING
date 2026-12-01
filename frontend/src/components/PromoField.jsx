import { useEffect, useRef, useState } from "react";
import { Loader2, Tag, X } from "lucide-react";
import { api, formatApiError, money } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export const PromoField = ({ subtotal, promo, setPromo }) => {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const checked = useRef(subtotal);

  // Recheck the applied code whenever the cart total changes
  useEffect(() => {
    if (!promo || checked.current === subtotal) return;
    const t = setTimeout(async () => {
      checked.current = subtotal;
      try {
        const { data } = await api.post("/promo/validate", { code: promo.code, subtotal });
        setPromo(data);
      } catch (err) {
        setPromo(null);
        setError(`${promo.code} removed: ${formatApiError(err)}`);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [subtotal, promo, setPromo]);

  const apply = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    if (!user) return setError("Sign in to use a discount code");
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/promo/validate", { code, subtotal });
      checked.current = subtotal;
      setPromo(data);
      setCode("");
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  if (promo)
    return (
      <div className="flex items-center justify-between rounded-xl border border-[#00F0FF]/30 bg-[#00F0FF]/5 px-3 py-2 text-xs" data-testid="promo-applied">
        <span className="flex items-center gap-2"><Tag className="h-3.5 w-3.5 text-[#00F0FF]" /><span className="font-mono">{promo.code}</span>
          <span className="text-white/50">{promo.kind === "percent" ? `${promo.value}% off` : `${money(promo.value)} off`}</span></span>
        <button onClick={() => setPromo(null)} aria-label="Remove code" data-testid="promo-remove-button"><X className="h-3.5 w-3.5" /></button>
      </div>
    );

  return (
    <form onSubmit={apply}>
      <div className="flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Discount code" maxLength={30}
          className="h-10 flex-1 rounded-full border border-white/10 bg-white/[0.03] px-4 font-mono text-xs uppercase outline-none focus:border-[#00F0FF]/60" data-testid="promo-code-input" />
        <button disabled={busy} className="btn-ghost !h-10 !px-4 text-xs" data-testid="promo-apply-button">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Apply"}</button>
      </div>
      {error && <p className="mt-1.5 text-xs text-[#FF3366]" data-testid="promo-error">{error}</p>}
    </form>
  );
};
