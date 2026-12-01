import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { TermsText } from "../components/TermsText";

export default function Terms() {
  const [terms, setTerms] = useState(null);
  useEffect(() => { api.get("/terms").then(({ data }) => setTerms(data)); }, []);

  return (
    <div className="mx-auto max-w-[860px] px-5 pt-12 md:px-10" data-testid="terms-page">
      <p className="eyebrow text-[#00F0FF]">Legal</p>
      <h1 className="mt-3 font-display text-2xl font-extrabold uppercase tracking-tight min-[360px]:text-3xl min-[420px]:text-4xl sm:text-5xl">Terms &amp; conditions</h1>
      {terms?.updated_at && <p className="mt-3 font-mono text-xs text-white/40" data-testid="terms-updated">Last updated {new Date(terms.updated_at).toLocaleDateString("en-AU")}</p>}
      <div role="alert" className="mt-8 flex items-start gap-4 rounded-2xl border-2 border-[#FFB800] bg-[#FFB800]/10 p-5" data-testid="age-warning">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#FFB800] font-display text-lg font-extrabold text-black">6+</span>
        <div>
          <p className="flex items-center gap-2 font-display font-bold text-[#FFB800]"><AlertTriangle className="h-4 w-4" /> Warning: ages 6 and over only</p>
          <p className="mt-1 text-sm text-white/80">Not suitable for children under 6 years. Small parts present a choking hazard. Adult supervision recommended.</p>
        </div>
      </div>
      <div className="mt-6">
        {terms ? <TermsText text={terms.text} /> : <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-[#00F0FF]" />}
      </div>
    </div>
  );
}
