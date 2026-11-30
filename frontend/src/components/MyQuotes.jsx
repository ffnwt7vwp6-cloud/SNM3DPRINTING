import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, money } from "../lib/api";
import { StatusBadge } from "./StatusBadge";

export const MyQuotes = () => {
  const [quotes, setQuotes] = useState(null);
  const [paying, setPaying] = useState(null);
  useEffect(() => { api.get("/quotes/mine").then(({ data }) => setQuotes(data)).catch(() => setQuotes([])); }, []);

  const pay = async (id) => {
    setPaying(id);
    try {
      const { data } = await api.post(`/quotes/${id}/checkout`, { origin_url: window.location.origin });
      window.location.href = data.checkout_url;
    } catch (e) {
      toast.error(formatApiError(e));
      setPaying(null);
    }
  };

  return (
    <section data-testid="my-quotes">
      <div className="mt-16 flex items-end justify-between">
        <h2 className="font-display text-2xl font-bold">Custom quotes</h2>
        <Link to="/quote" className="nav-link" data-testid="new-quote-link">New quote request →</Link>
      </div>
      <div className="mt-6 space-y-4">
        {quotes?.length === 0 && <p className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-8 text-center text-white/50" data-testid="no-quotes">No quote requests yet.</p>}
        {quotes?.map((q) => (
          <div key={q.id} className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-6" data-testid={`quote-${q.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-xs text-white/50">QUOTE #{q.id.slice(0, 8).toUpperCase()} · {new Date(q.created_at).toLocaleDateString()}</div>
              <div className="flex items-center gap-4">
                <StatusBadge status={q.status} />
                {q.quote_price && <span className="font-mono" data-testid={`quote-price-${q.id}`}>{money(q.quote_price)}</span>}
              </div>
            </div>
            <p className="mt-3 text-sm text-white/70">{q.description}</p>
            <p className="mt-2 font-mono text-xs text-white/40">{q.files.map((f) => f.filename).join(", ")} · qty {q.quantity}{q.color && ` · ${q.color}`}</p>
            {q.admin_message && <p className="mt-4 rounded-xl bg-white/[0.04] p-4 text-sm text-white/80" data-testid={`quote-message-${q.id}`}>{q.admin_message}</p>}
            {q.status === "quoted" && (
              <button onClick={() => pay(q.id)} disabled={paying === q.id} className="btn-primary mt-5" data-testid={`quote-pay-button-${q.id}`}>
                {paying === q.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Accept & pay {money(q.quote_price)}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
