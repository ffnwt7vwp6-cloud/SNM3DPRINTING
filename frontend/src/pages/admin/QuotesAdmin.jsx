import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { QuoteCard } from "./QuoteCard";

export const QuotesAdmin = ({ onChange }) => {
  const [quotes, setQuotes] = useState([]);
  const load = useCallback(() => api.get("/admin/quotes").then(({ data }) => setQuotes(data)), []);
  useEffect(() => { load(); }, [load]);

  return (
    <div data-testid="admin-quotes">
      <p className="text-white/50">{quotes.length} quote requests · {quotes.filter((q) => q.status === "pending").length} waiting for a price</p>
      <div className="mt-6 space-y-3">
        {quotes.length === 0 && <p className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-10 text-center text-white/50" data-testid="admin-no-quotes">No quote requests yet.</p>}
        {quotes.map((q) => <QuoteCard key={q.id} quote={q} onSaved={() => { load(); onChange(); }} />)}
      </div>
    </div>
  );
};
