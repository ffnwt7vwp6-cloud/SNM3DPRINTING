import { useEffect, useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "../../lib/api";

export const AlertSettings = () => {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/admin/settings").then(({ data }) => setEmail(data.notify_email || "")); }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/admin/settings", { notify_email: email.trim() || null });
      toast.success(email.trim() ? "Quote alerts will go to this email" : "Quote alerts turned off");
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#FFB800]/20 bg-[#10131B] p-5 md:flex-row md:items-center" data-testid="alert-settings">
      <Bell className="hidden h-5 w-5 text-[#FFB800] md:block" />
      <div className="flex-1">
        <p className="text-sm font-semibold">New quote alerts</p>
        <p className="text-xs text-white/50">We'll email this address whenever a customer sends a quote request. Leave it empty to turn alerts off.</p>
      </div>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
        className="h-10 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm outline-none focus:border-[#00F0FF]/60 md:w-72" data-testid="alert-email-input" />
      <button disabled={busy} className="btn-primary !h-10" data-testid="alert-email-save">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
    </form>
  );
};
