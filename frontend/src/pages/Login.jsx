import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

const Field = ({ label, ...props }) => (
  <label className="block">
    <span className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">{label}</span>
    <input {...props} className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 outline-none focus:border-[#00F0FF]/60" />
  </label>
);

export default function Login() {
  const { user, setUser } = useAuth();
  const { setOpen } = useCart();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const next = params.get("next");
  const toCheckout = next === "checkout";
  const nextPath = next?.startsWith("/") && !next.startsWith("//") ? next : null;
  const home = (u) => nextPath || (u.role === "admin" ? "/admin" : "/account");

  if (user && !toCheckout) return <Navigate to={home(user)} replace />;

  const done = (data) => {
    toast.success(`Welcome, ${data.name}`);
    if (toCheckout) { navigate("/shop"); setOpen(true); } else navigate(home(data));
    setUser(data);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const body = mode === "login" ? { email: form.email, password: form.password } : form;
      const { data } = await api.post(`/auth/${mode}`, body);
      done(data);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const google = () => {
    if (toCheckout || nextPath) sessionStorage.setItem("snm3d_after_login", nextPath || "/shop");
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/account";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="mx-auto grid max-w-[1400px] gap-12 px-5 pt-16 md:px-10 lg:grid-cols-2" data-testid="login-page">
      <div className="hidden lg:block">
        <p className="eyebrow text-[#00F0FF]">Account</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-5xl lg:text-6xl">Your prints,<br />your orders,<br /><span className="text-[#00F0FF]">one place.</span></h1>
        <p className="mt-6 max-w-md text-white/60">Sign in to check out securely and keep track of every order from print bed to doorstep.</p>
      </div>
      <div className="mx-auto w-full max-w-md rounded-2xl border border-white/[0.06] bg-[#10131B] p-8">
        <div className="grid grid-cols-2 rounded-full border border-white/10 p-1">
          {["login", "register"].map((m) => (
            <button key={m} onClick={() => { setMode(m); setError(""); }} data-testid={`auth-tab-${m}`}
              className={`h-10 rounded-full text-sm font-semibold transition-colors ${mode === m ? "bg-white text-black" : "text-white/60 hover:text-white"}`}>
              {m === "login" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="mt-8 space-y-5">
          {mode === "register" && <Field label="Name" value={form.name} onChange={set("name")} required data-testid="auth-name-input" />}
          <Field label="Email" type="email" value={form.email} onChange={set("email")} required data-testid="auth-email-input" />
          <Field label="Password" type="password" value={form.password} onChange={set("password")} required minLength={mode === "register" ? 6 : undefined} data-testid="auth-password-input" />
          {error && <p className="text-sm text-[#FF3366]" data-testid="auth-error">{error}</p>}
          <button disabled={loading} className="btn-primary w-full" data-testid="auth-submit-button">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} {mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <div className="my-6 flex items-center gap-4 text-xs text-white/30"><span className="h-px flex-1 bg-white/10" />OR<span className="h-px flex-1 bg-white/10" /></div>
        <button onClick={google} className="btn-ghost w-full" data-testid="google-login-button">
          <svg className="h-4 w-4" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z" /></svg>
          Continue with Google
        </button>
      </div>
    </div>
  );
}
