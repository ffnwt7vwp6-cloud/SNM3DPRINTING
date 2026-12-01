import { useState } from "react";
import { Truck } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "../../lib/api";

export const TrackingEditor = ({ order, onSaved }) => {
  const [carrier, setCarrier] = useState(order.carrier || "");
  const [number, setNumber] = useState(order.tracking_number || "");
  const dirty = carrier !== (order.carrier || "") || number !== (order.tracking_number || "");

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/admin/orders/${order.id}`, { carrier, tracking_number: number });
      toast.success("Tracking saved");
      onSaved();
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  return (
    <form onSubmit={save} className="mt-3 flex flex-wrap items-center gap-2">
      <Truck className="h-4 w-4 text-white/40" />
      <input value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Carrier (e.g. Australia Post)" maxLength={60}
        className="h-8 w-48 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs outline-none focus:border-[#00F0FF]/60" data-testid={`admin-order-carrier-${order.id}`} />
      <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Tracking number" maxLength={80}
        className="h-8 w-48 rounded-lg border border-white/10 bg-white/[0.03] px-3 font-mono text-xs outline-none focus:border-[#00F0FF]/60" data-testid={`admin-order-tracking-${order.id}`} />
      {dirty && <button className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-[#00F0FF]" data-testid={`admin-order-tracking-save-${order.id}`}>Save</button>}
      <span className="text-[11px] text-white/30">Add before marking Shipped so it's in the email.</span>
    </form>
  );
};
