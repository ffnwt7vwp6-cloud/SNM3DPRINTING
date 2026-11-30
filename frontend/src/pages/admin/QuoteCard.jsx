import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, BACKEND_URL, formatApiError, money } from "../../lib/api";
import { StatusBadge } from "../../components/StatusBadge";

export const QuoteCard = ({ quote: q, onSaved }) => {
  const [price, setPrice] = useState(q.quote_price || "");
  const [message, setMessage] = useState(q.admin_message || "");
  const [busy, setBusy] = useState(false);

  const reply = async (status) => {
    setBusy(true);
    try {
      await api.patch(`/admin/quotes/${q.id}`, { status, quote_price: status === "quoted" ? parseFloat(price) : null, admin_message: message });
      toast.success(status === "quoted" ? "Quote sent to customer" : "Request declined");
      onSaved();
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-5" data-testid={`admin-quote-row-${q.id}`}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="font-mono text-xs text-white/50">#{q.id.slice(0, 8).toUpperCase()}</span>
        <span className="text-sm">{q.name} <span className="text-white/40">· {q.email}</span></span>
        <span className="font-mono text-xs text-white/40">{new Date(q.created_at).toLocaleString()}</span>
        <span className="ml-auto"><StatusBadge status={q.status} /></span>
      </div>
      <p className="mt-3 text-sm text-white/80">{q.description}</p>
      <p className="mt-2 font-mono text-xs text-white/40">Qty {q.quantity}{q.color && ` · Colour: ${q.color}`}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {q.files.map((f, i) => (
          <a key={f.url} href={`${BACKEND_URL}${f.url}`} className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-[#00F0FF] hover:text-[#00F0FF]" data-testid={`admin-quote-file-${q.id}-${i}`}>
            <Download className="h-3.5 w-3.5" /> {f.filename}
          </a>
        ))}
      </div>
      {q.status === "paid" ? (
        <p className="mt-4 text-sm text-[#00F0FF]">Paid {money(q.quote_price)}. See the Orders tab.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.06] pt-4 md:flex-row md:items-start">
          <input type="number" min="0.5" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price (A$)"
            className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm outline-none focus:border-[#00F0FF]/60 md:w-36" data-testid={`admin-quote-price-${q.id}`} />
          <textarea rows={1} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message to customer (optional)" maxLength={2000}
            className="min-h-10 flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm outline-none focus:border-[#00F0FF]/60" data-testid={`admin-quote-message-${q.id}`} />
          <button onClick={() => reply("quoted")} disabled={busy || !price} className="btn-primary !h-10" data-testid={`admin-quote-send-${q.id}`}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {q.status === "quoted" ? "Update quote" : "Send quote"}
          </button>
          <button onClick={() => reply("declined")} disabled={busy} className="btn-ghost !h-10" data-testid={`admin-quote-decline-${q.id}`}>Decline</button>
        </div>
      )}
    </div>
  );
};
