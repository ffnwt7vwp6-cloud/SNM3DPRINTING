import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "../../lib/api";
import { TermsText } from "../../components/TermsText";

export const TermsAdmin = () => {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/terms").then(({ data }) => { setText(data.text); setSaved(data.text); }); }, []);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put("/admin/terms", { text });
      setSaved(data.text);
      toast.success("Terms & conditions updated");
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="admin-terms">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-white/50">
          Edit your store terms below. Start a line with <span className="font-mono text-white/80">## </span> for a heading and leave a blank line between paragraphs.
          Replace the [bracketed] business details with your own. The 6+ age warning is always shown at the top of the <Link to="/terms" className="text-[#00F0FF]">Terms page</Link>.
        </p>
        <div className="flex gap-2">
          <button onClick={() => setPreview(!preview)} className="btn-ghost !h-10" data-testid="terms-preview-toggle"><Eye className="h-4 w-4" /> {preview ? "Edit" : "Preview"}</button>
          <button onClick={save} disabled={busy || text === saved || text.trim().length < 20} className="btn-primary !h-10" data-testid="terms-save-button">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
          </button>
        </div>
      </div>
      {preview ? (
        <div className="mt-6 rounded-2xl border border-white/[0.06] bg-[#10131B] p-6" data-testid="terms-preview"><TermsText text={text} /></div>
      ) : (
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={24} maxLength={50000}
          className="mt-6 w-full rounded-2xl border border-white/10 bg-[#10131B] p-5 font-mono text-sm leading-relaxed outline-none focus:border-[#00F0FF]/60" data-testid="terms-textarea" />
      )}
      {text !== saved && <p className="mt-2 text-xs text-[#FFB800]" data-testid="terms-unsaved">You have unsaved changes.</p>}
    </div>
  );
};
