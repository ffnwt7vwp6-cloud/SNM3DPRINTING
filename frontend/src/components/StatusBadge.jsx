const COLORS = {
  paid: "#00F0FF", printing: "#FFB800", shipped: "#B44CFF", delivered: "#10B981",
  pending_payment: "#94A3B8", pending: "#FFB800", quoted: "#00F0FF", declined: "#64748B", cancelled: "#FF3366", refunded: "#FF3366", expired: "#64748B", failed: "#FF3366",
};

export const StatusBadge = ({ status }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em]"
    style={{ color: COLORS[status] || "#fff", borderColor: `${COLORS[status] || "#fff"}55` }} data-testid={`status-badge-${status}`}>
    <span className="h-1.5 w-1.5 rounded-full" style={{ background: COLORS[status] }} />
    {status.replace("_", " ")}
  </span>
);
