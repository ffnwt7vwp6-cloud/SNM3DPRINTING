import { useEffect, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { api, formatApiError, money } from "../lib/api";

const KEY = "snm3d_postcode";

export const useShippingQuote = (subtotal) => {
  const [postcode, setPostcode] = useState(() => localStorage.getItem(KEY) || "");
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setQuote((q) => (q && q.postcode === postcode ? q : null));
    if (!/^\d{4}$/.test(postcode)) { setError(""); setBusy(false); return; }
    localStorage.setItem(KEY, postcode);
    setBusy(true);
    let live = true;
    const t = setTimeout(() => {
      api.get("/shipping/quote", { params: { postcode, subtotal } })
        .then(({ data }) => { if (live) { setQuote(data); setError(""); } })
        .catch((e) => { if (live) { setQuote(null); setError(formatApiError(e)); } })
        .finally(() => { if (live) setBusy(false); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [postcode, subtotal]);

  return { postcode, setPostcode, quote, error, busy };
};

export const PostcodeField = ({ ship, free }) => (
  <div data-testid="postcode-field">
    <div className="flex items-center gap-2">
      <MapPin className="h-4 w-4 shrink-0 text-white/40" />
      <input value={ship.postcode} onChange={(e) => ship.setPostcode(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric"
        placeholder="Postcode" aria-label="Delivery postcode"
        className="h-10 w-28 rounded-full border border-white/10 bg-white/[0.03] px-4 font-mono text-xs outline-none focus:border-[#00F0FF]/60" data-testid="postcode-input" />
      <span className="min-w-0 flex-1 truncate text-xs text-white/50" data-testid="shipping-zone">
        {ship.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : ship.quote ? `${ship.quote.zone} · ${free ? "free" : money(ship.quote.rate)}` : free ? "Free shipping - postcode optional" : "Enter postcode for shipping"}
      </span>
    </div>
    {ship.error && <p className="mt-1.5 text-xs text-[#FF3366]" data-testid="postcode-error">{ship.error}</p>}
  </div>
);
