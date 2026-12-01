import { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, money } from "../../lib/api";
import { Switch } from "../../components/ui/switch";

const empty = { code: "", kind: "percent", value: "", min_subtotal: "", max_uses: "", first_order_only: false, expires_at: "" };
const inputCls = "h-10 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm outline-none focus:border-[#00F0FF]/60";

const PromoForm = ({ onCreated }) => {
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/admin/promos", {
        code: f.code, kind: f.kind, value: parseFloat(f.value), min_subtotal: parseFloat(f.min_subtotal) || 0,
        max_uses: parseInt(f.max_uses, 10) || null, first_order_only: f.first_order_only, expires_at: f.expires_at || null,
      });
      toast.success(`Code ${f.code.toUpperCase()} created`);
      setF(empty);
      onCreated();
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-white/[0.06] bg-[#10131B] p-5 md:grid-cols-4 lg:grid-cols-8" data-testid="promo-form">
      <input required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="CODE e.g. FIRSTPRINT" className={`${inputCls} font-mono lg:col-span-2`} data-testid="promo-form-code" />
      <select value={f.kind} onChange={set("kind")} className={inputCls} data-testid="promo-form-kind">
        <option value="percent">% off</option><option value="fixed">A$ off</option>
      </select>
      <input required type="number" min="0.01" step="0.01" value={f.value} onChange={set("value")} placeholder={f.kind === "percent" ? "e.g. 15" : "e.g. 10"} className={inputCls} data-testid="promo-form-value" />
      <input type="number" min="0" step="0.01" value={f.min_subtotal} onChange={set("min_subtotal")} placeholder="Min spend" className={inputCls} data-testid="promo-form-min" />
      <input type="number" min="1" value={f.max_uses} onChange={set("max_uses")} placeholder="Max uses" className={inputCls} data-testid="promo-form-max-uses" />
      <input type="date" value={f.expires_at} onChange={set("expires_at")} className={`${inputCls} [color-scheme:dark]`} title="Expires (optional)" data-testid="promo-form-expires" />
      <div className="flex items-center justify-between gap-3 md:col-span-4 lg:col-span-8">
        <label className="flex items-center gap-3 text-sm"><Switch checked={f.first_order_only} onCheckedChange={(v) => setF({ ...f, first_order_only: v })} data-testid="promo-form-first-order" /> First order only</label>
        <button disabled={busy} className="btn-primary !h-10" data-testid="promo-form-submit">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create code</button>
      </div>
    </form>
  );
};

export const PromosAdmin = () => {
  const [promos, setPromos] = useState([]);
  const load = useCallback(() => api.get("/admin/promos").then(({ data }) => setPromos(data)), []);
  useEffect(() => { load(); }, [load]);

  const toggle = (p, active) => api.patch(`/admin/promos/${p.id}`, { active }).then(load).catch((e) => toast.error(formatApiError(e)));
  const remove = (p) => api.delete(`/admin/promos/${p.id}`).then(() => { toast.success("Code deleted"); load(); }).catch((e) => toast.error(formatApiError(e)));

  return (
    <div data-testid="admin-promos">
      <PromoForm onCreated={load} />
      <div className="mt-6 overflow-hidden rounded-2xl border border-white/[0.06]">
        {promos.length === 0 && <p className="bg-[#10131B] p-10 text-center text-white/50" data-testid="admin-no-promos">No discount codes yet.</p>}
        {promos.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-4 border-b border-white/[0.06] bg-[#10131B] p-4 last:border-0" data-testid={`admin-promo-row-${p.code}`}>
            <span className="font-mono font-bold text-[#00F0FF]">{p.code}</span>
            <span className="text-sm">{p.kind === "percent" ? `${p.value}% off` : `${money(p.value)} off`}</span>
            <span className="font-mono text-xs text-white/40">
              {p.min_subtotal > 0 && `min ${money(p.min_subtotal)} · `}{p.first_order_only && "first order · "}used {p.uses}{p.max_uses ? `/${p.max_uses}` : ""}{(p.claimed || 0) > p.uses && ` (+${p.claimed - p.uses} in open checkouts)`}{p.expires_at && ` · until ${p.expires_at}`}
            </span>
            <label className={`ml-auto flex w-24 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.15em] ${p.active ? "text-[#00F0FF]" : "text-white/40"}`}>
              <Switch checked={p.active} onCheckedChange={(v) => toggle(p, v)} data-testid={`admin-promo-active-${p.code}`} />
              <span data-testid={`admin-promo-state-${p.code}`}>{p.active ? "On" : "Off"}</span>
            </label>
            <button onClick={() => remove(p)} className="icon-btn hover:!text-[#FF3366]" aria-label="Delete code" data-testid={`admin-promo-delete-${p.code}`}><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
};
