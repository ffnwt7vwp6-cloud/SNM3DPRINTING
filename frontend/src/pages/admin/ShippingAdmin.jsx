import { useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, money } from "../../lib/api";

const pad = (n) => String(n).padStart(4, "0");
const toText = (ranges) => ranges.map(([a, b]) => (a === b ? pad(a) : `${pad(a)}-${pad(b)}`)).join(", ");
const toRanges = (text) =>
  text.split(/[,;\n]/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const [a, b] = p.split("-").map((x) => x.trim());
    if (!/^\d{1,4}$/.test(a) || (b !== undefined && !/^\d{1,4}$/.test(b))) throw new Error(`"${p}" is not a postcode or range`);
    return [Number(a), Number(b ?? a)];
  });
const fromConfig = (c) => ({ fallback_rate: c.fallback_rate, zones: c.zones.map((z) => ({ ...z, text: toText(z.ranges) })) });
const inputCls = "h-10 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm outline-none focus:border-[#00F0FF]/60";

const ZoneRow = ({ zone, i, update, remove }) => (
  <div className="grid gap-3 border-b border-white/[0.06] bg-[#10131B] p-4 last:border-0 md:grid-cols-12" data-testid={`shipping-zone-row-${i}`}>
    <div className="md:col-span-3">
      <input value={zone.name} onChange={(e) => update({ name: e.target.value })} className={`${inputCls} w-full font-semibold`} data-testid={`shipping-zone-name-${i}`} />
      <input value={zone.auspost_zones || ""} onChange={(e) => update({ auspost_zones: e.target.value })} placeholder="Australia Post zones e.g. N1, V1"
        className="mt-2 h-8 w-full rounded-lg border border-white/10 bg-transparent px-3 font-mono text-[11px] text-white/60 outline-none focus:border-[#00F0FF]/60" data-testid={`shipping-zone-auspost-${i}`} />
    </div>
    <textarea value={zone.text} onChange={(e) => update({ text: e.target.value })} rows={3} placeholder="Postcodes / ranges, e.g. 2000-2263, 2890"
      className="rounded-xl border border-white/10 bg-white/[0.03] p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#00F0FF]/60 md:col-span-6" data-testid={`shipping-zone-ranges-${i}`} />
    <div className="flex items-start gap-2 md:col-span-3">
      <label className="flex-1"><span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">Rate A$</span>
        <input type="number" min="0" step="0.05" value={zone.rate} onChange={(e) => update({ rate: e.target.value })} className={`${inputCls} mt-1 w-full`} data-testid={`shipping-zone-rate-${i}`} /></label>
      <button onClick={remove} className="icon-btn mt-5 hover:!text-[#FF3366]" aria-label="Remove zone" data-testid={`shipping-zone-remove-${i}`}><Trash2 className="h-4 w-4" /></button>
    </div>
  </div>
);

export const ShippingAdmin = () => {
  const [cfg, setCfg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState("");
  const [result, setResult] = useState(null);
  useEffect(() => { api.get("/admin/shipping").then(({ data }) => setCfg(fromConfig(data))); }, []);

  const updateZone = (i, patch) => setCfg({ ...cfg, zones: cfg.zones.map((z, j) => (j === i ? { ...z, ...patch } : z)) });

  const save = async () => {
    setBusy(true);
    try {
      const zones = cfg.zones.map((z) => {
        try {
          return { name: z.name, auspost_zones: z.auspost_zones || "", rate: parseFloat(z.rate) || 0, ranges: toRanges(z.text) };
        } catch (e) {
          throw new Error(`${z.name}: ${e.message}`);
        }
      });
      const { data } = await api.put("/admin/shipping", { fallback_rate: parseFloat(cfg.fallback_rate) || 0, zones });
      setCfg(fromConfig(data));
      toast.success("Shipping rates saved");
    } catch (e) {
      toast.error(e.response ? formatApiError(e) : e.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const { data } = await api.get("/admin/shipping/defaults");
    setCfg(fromConfig(data));
    toast("Australia Post defaults loaded - press Save to apply");
  };

  const lookup = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.get("/shipping/quote", { params: { postcode: test, subtotal: 0 } });
      setResult(`${data.postcode}: ${data.zone} · ${money(data.rate)}`);
    } catch (err) {
      setResult(formatApiError(err));
    }
  };

  const overlaps = (() => {
    const out = [];
    const parsed = cfg?.zones.map((z) => { try { return toRanges(z.text); } catch { return []; } }) || [];
    parsed.forEach((ra, i) => parsed.slice(i + 1).forEach((rb, k) => {
      const j = i + 1 + k;
      ra.forEach(([a1, b1]) => rb.forEach(([a2, b2]) => {
        if (a1 <= b2 && a2 <= b1) out.push(`${cfg.zones[i].name} and ${cfg.zones[j].name} share ${pad(Math.max(a1, a2))}${Math.max(a1, a2) !== Math.min(b1, b2) ? `-${pad(Math.min(b1, b2))}` : ""}`);
      }));
    }));
    return out;
  })();

  if (!cfg) return <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#00F0FF]" />;
  return (
    <div data-testid="admin-shipping">
      <p className="max-w-3xl text-sm text-white/50">
        Zones follow Australia Post's parcel zones. The first zone that contains the customer's postcode sets the rate. Rates are placeholders - change them to match your Australia Post account.
        Orders over A$80 still ship free.
      </p>
      <div className="mt-6 overflow-hidden rounded-2xl border border-white/[0.06]">
        {cfg.zones.map((z, i) => (
          <ZoneRow key={i} zone={z} i={i} update={(p) => updateZone(i, p)} remove={() => setCfg({ ...cfg, zones: cfg.zones.filter((_, j) => j !== i) })} />
        ))}
      </div>
      {overlaps.length > 0 && (
        <p className="mt-3 rounded-lg border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-2 text-xs text-[#FFB800]" data-testid="shipping-overlap-warning">
          Overlapping postcodes - the zone higher in the list wins: {overlaps.slice(0, 5).join("; ")}{overlaps.length > 5 ? ` (+${overlaps.length - 5} more)` : ""}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button onClick={() => setCfg({ ...cfg, zones: [...cfg.zones, { name: "New zone", auspost_zones: "", rate: 10, text: "" }] })} className="btn-ghost !h-10" data-testid="shipping-add-zone"><Plus className="h-4 w-4" /> Add zone</button>
        <label className="flex items-center gap-2 text-sm text-white/60">Any other postcode A$
          <input type="number" min="0" step="0.05" value={cfg.fallback_rate} onChange={(e) => setCfg({ ...cfg, fallback_rate: e.target.value })} className={`${inputCls} w-24`} data-testid="shipping-fallback-rate" /></label>
        <button onClick={reset} className="btn-ghost !h-10" data-testid="shipping-reset-defaults"><RotateCcw className="h-4 w-4" /> Australia Post defaults</button>
        <button onClick={save} disabled={busy} className="btn-primary !h-10 sm:ml-auto" data-testid="shipping-save">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save rates</button>
      </div>
      <form onSubmit={lookup} className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] p-4">
        <Search className="h-4 w-4 text-white/40" />
        <input value={test} onChange={(e) => setTest(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Test a postcode" className={`${inputCls} w-36 font-mono`} data-testid="shipping-test-input" />
        <button className="btn-ghost !h-10" data-testid="shipping-test-button">Check</button>
        {result && <span className="font-mono text-xs text-[#00F0FF]" data-testid="shipping-test-result">{result}</span>}
        <span className="text-[11px] text-white/30">Checks saved rates.</span>
      </form>
    </div>
  );
};
