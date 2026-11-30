import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileUp, Loader2, X, Send } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "../lib/api";

const inputCls = "mt-2 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 outline-none focus:border-[#00F0FF]/60";
const Label = ({ children }) => <span className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">{children}</span>;
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

export default function QuoteRequest() {
  const navigate = useNavigate();
  const ref = useRef();
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState({ description: "", color: "", quantity: 1 });
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const upload = async (list) => {
    setUploading(true);
    try {
      for (const f of list.slice(0, 5 - files.length)) {
        const fd = new FormData();
        fd.append("file", f);
        const { data } = await api.post("/uploads/design", fd);
        setFiles((prev) => [...prev, data]);
      }
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setUploading(false);
      ref.current.value = "";
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!files.length) return toast.error("Upload at least one design file");
    setSending(true);
    try {
      await api.post("/quotes", {
        description: form.description, color: form.color || null, quantity: Number(form.quantity) || 1,
        files: files.map(({ url, filename }) => ({ url, filename })), origin_url: window.location.origin,
      });
      toast.success("Quote request sent! We'll email you when it's priced.");
      navigate("/account");
    } catch (err) {
      toast.error(formatApiError(err));
      setSending(false);
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="mx-auto grid max-w-[1400px] gap-12 px-5 pt-12 md:px-10 lg:grid-cols-12" data-testid="quote-page">
      <div className="lg:col-span-5">
        <p className="eyebrow text-[#00F0FF]">Custom quote</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-5xl lg:text-6xl">Print <span className="text-[#00F0FF]">your</span> design.</h1>
        <p className="mt-6 max-w-md text-white/60">Upload your STL, OBJ, 3MF or STEP file (or a sketch or photo), tell us what you need, and we'll reply with a price. Accept the quote and pay right from your account.</p>
        <ol className="mt-10 space-y-4 font-mono text-sm text-white/60">
          {["Upload your design", "We review & price it", "You get an email with the quote", "Pay & we print it"].map((s, i) => (
            <li key={s} className="flex items-center gap-4"><span className="grid h-8 w-8 place-items-center rounded-full border border-[#00F0FF]/40 text-[#00F0FF]">{i + 1}</span>{s}</li>
          ))}
        </ol>
      </div>
      <form onSubmit={submit} className="space-y-6 rounded-2xl border border-white/[0.06] bg-[#10131B] p-8 lg:col-span-7">
        <div>
          <Label>Design files (up to 5, 50MB each)</Label>
          <button type="button" onClick={() => ref.current.click()} disabled={uploading || files.length >= 5} data-testid="quote-upload-button"
            className="mt-2 flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 py-10 text-white/50 transition-colors hover:border-[#00F0FF] hover:text-[#00F0FF] disabled:opacity-50">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <FileUp className="h-6 w-6" />}
            <span className="text-sm">Click to upload STL, OBJ, 3MF, STEP, PDF, ZIP or image</span>
          </button>
          <input ref={ref} type="file" hidden multiple accept=".stl,.obj,.3mf,.step,.stp,.pdf,.zip,.png,.jpg,.jpeg,.webp" onChange={(e) => upload([...e.target.files])} data-testid="quote-file-input" />
          <ul className="mt-3 space-y-2">
            {files.map((f, i) => (
              <li key={f.url} className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-4 py-2 text-sm" data-testid={`quote-file-${i}`}>
                <span className="flex-1 truncate">{f.filename}</span><span className="font-mono text-xs text-white/40">{kb(f.size)}</span>
                <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} data-testid={`quote-remove-file-${i}`}><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </div>
        <label className="block"><Label>What do you need?</Label>
          <textarea required minLength={5} rows={5} value={form.description} onChange={set("description")} placeholder="Size, material, finish, deadline, anything we should know"
            className={`${inputCls} py-3`} data-testid="quote-description-input" /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><Label>Preferred colour</Label><input value={form.color} onChange={set("color")} maxLength={60} placeholder="e.g. Matte black" className={`${inputCls} h-12`} data-testid="quote-color-input" /></label>
          <label className="block"><Label>Quantity</Label><input type="number" min={1} max={500} value={form.quantity} onChange={set("quantity")} className={`${inputCls} h-12`} data-testid="quote-quantity-input" /></label>
        </div>
        <button disabled={sending || uploading} className="btn-primary w-full" data-testid="quote-submit-button">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Request a quote
        </button>
      </form>
    </div>
  );
}
