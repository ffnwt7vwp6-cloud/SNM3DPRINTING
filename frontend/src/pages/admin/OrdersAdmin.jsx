import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, formatApiError, money } from "../../lib/api";
import { StatusBadge } from "../../components/StatusBadge";
import { TrackingEditor } from "./TrackingEditor";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";

const STATUSES = ["paid", "printing", "shipped", "delivered", "cancelled", "refunded", "pending_payment", "expired", "failed"];
const label = (s) => s.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase());

export const OrdersAdmin = ({ onChange }) => {
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("all");

  const load = useCallback(() => api.get("/admin/orders", { params: { status: filter } }).then(({ data }) => setOrders(data)), [filter]);
  useEffect(() => { load(); }, [load]);

  const update = async (id, status) => {
    try {
      await api.patch(`/admin/orders/${id}`, { status });
      toast.success(`Order marked ${label(status)}`);
      load();
      onChange();
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  return (
    <div data-testid="admin-orders">
      <div className="flex items-center justify-between">
        <p className="text-white/50">{orders.length} orders</p>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-48 rounded-full border-white/10 bg-white/[0.03]" data-testid="orders-status-filter"><SelectValue /></SelectTrigger>
          <SelectContent className="border-white/10 bg-[#10131B] text-white">
            <SelectItem value="all">All orders</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s}>{label(s)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="mt-6 space-y-3">
        {orders.length === 0 && <p className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-10 text-center text-white/50" data-testid="admin-no-orders">{filter === "all" ? "No orders yet." : "No orders with this status."}</p>}
        {orders.map((o) => (
          <div key={o.id} className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-5" data-testid={`admin-order-row-${o.id}`}>
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-mono text-xs text-white/50">#{o.id.slice(0, 8).toUpperCase()}</span>
              <span className="text-sm">{o.name} <span className="text-white/40">· {o.email}</span></span>
              <span className="font-mono text-xs text-white/40">{new Date(o.created_at).toLocaleString()}</span>
              <span className="ml-auto font-mono">{money(o.amount_paid || o.total)}</span>
              <StatusBadge status={o.status} />
              <Select value={o.status} onValueChange={(v) => update(o.id, v)}>
                <SelectTrigger className="h-9 w-36 rounded-full border-white/10 bg-white/[0.03] text-xs" data-testid={`admin-order-status-${o.id}`}><SelectValue /></SelectTrigger>
                <SelectContent className="border-white/10 bg-[#10131B] text-white">
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{label(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <ul className="mt-3 space-y-1 text-sm text-white/70">
              {o.items.map((i, idx) => <li key={idx}>{i.quantity} × {i.name}{i.color && ` — ${i.color}`}{i.note && <span className="text-[#FFB800]"> — "{i.note}"</span>}</li>)}
            </ul>
            {o.discount > 0 && <p className="mt-2 font-mono text-xs text-[#00F0FF]">Code {o.promo_code}: −{money(o.discount)}</p>}
            {["paid", "printing", "shipped", "delivered"].includes(o.status) && <TrackingEditor order={o} onSaved={load} />}
            {o.shipping_postcode && <p className="mt-2 font-mono text-xs text-white/50" data-testid={`admin-order-shipping-${o.id}`}>Shipping quoted for {o.shipping_postcode} · {o.shipping_zone} · {o.shipping ? money(o.shipping) : "free"}</p>}
            {o.shipping_mismatch && (
              <p className="mt-2 rounded-lg border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-2 text-xs text-[#FFB800]" data-testid={`admin-order-mismatch-${o.id}`}>
                Postcode mismatch: shipping was charged for {o.shipping_mismatch.quoted_postcode} ({money(o.shipping_mismatch.quoted_rate)}), but the delivery address is {o.shipping_mismatch.actual_postcode}
                {o.shipping_mismatch.actual_rate != null ? ` (${o.shipping_mismatch.actual_zone}, ${money(o.shipping_mismatch.actual_rate)})` : ""}. Check before sending.
              </p>
            )}
            {o.shipping_address && (
              <p className="mt-3 font-mono text-xs text-white/40">Ship to: {[o.shipping_address.line1, o.shipping_address.line2, o.shipping_address.city, o.shipping_address.state, o.shipping_address.postal_code, o.shipping_address.country].filter(Boolean).join(", ")}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
