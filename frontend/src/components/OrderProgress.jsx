import { Check, CreditCard, Printer, Truck, PackageCheck } from "lucide-react";

const STEPS = [
  { key: "paid", label: "Paid", icon: CreditCard },
  { key: "printing", label: "Printing", icon: Printer },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "delivered", label: "Delivered", icon: PackageCheck },
];

export const OrderProgress = ({ order }) => {
  const current = STEPS.findIndex((s) => s.key === order.status);
  if (current < 0) return null;
  const history = order.status_history || {};
  return (
    <div className="mt-6" data-testid={`order-progress-${order.id}`}>
      <div className="relative flex justify-between">
        <div className="absolute left-[12.5%] right-[12.5%] top-4 h-0.5 bg-white/10" />
        <div className="absolute left-[12.5%] top-4 h-0.5 bg-[#00F0FF] transition-[width] duration-700" style={{ width: `${(current / (STEPS.length - 1)) * 75}%` }} />
        {STEPS.map((s, i) => {
          const done = i <= current;
          const Icon = i < current ? Check : s.icon;
          return (
            <div key={s.key} className="relative z-10 flex w-1/4 flex-col items-center text-center" data-testid={`order-step-${order.id}-${s.key}`} data-done={done}>
              <span className={`grid h-8 w-8 place-items-center rounded-full border-2 ${done ? "border-[#00F0FF] bg-[#00F0FF] text-black" : "border-white/15 bg-[#10131B] text-white/30"} ${i === current ? "shadow-[0_0_16px_rgba(0,240,255,0.6)]" : ""}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className={`mt-2 font-mono text-[10px] uppercase tracking-[0.15em] ${done ? "text-white" : "text-white/30"}`}>{s.label}</span>
              {history[s.key] && <span className="font-mono text-[10px] text-white/40">{new Date(history[s.key]).toLocaleDateString()}</span>}
            </div>
          );
        })}
      </div>
      {order.tracking_number && (
        <p className="mt-5 rounded-xl bg-white/[0.04] px-4 py-3 text-sm" data-testid={`order-tracking-${order.id}`}>
          <Truck className="mr-2 inline h-4 w-4 text-[#00F0FF]" />Tracking: <span className="font-mono">{order.carrier ? `${order.carrier} · ` : ""}{order.tracking_number}</span>
        </p>
      )}
    </div>
  );
};
