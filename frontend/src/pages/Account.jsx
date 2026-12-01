import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Package } from "lucide-react";
import { api, money } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { StatusBadge } from "../components/StatusBadge";
import { MyQuotes } from "../components/MyQuotes";
import { OrderProgress } from "../components/OrderProgress";

export default function Account() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState(null);

  useEffect(() => { api.get("/orders/mine").then(({ data }) => setOrders(data)).catch(() => setOrders([])); }, []);

  return (
    <div className="mx-auto max-w-[1100px] px-5 pt-12 md:px-10" data-testid="account-page">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow text-[#00F0FF]">My account</p>
          <h1 className="mt-3 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl" data-testid="account-name">Hi, {user.name}</h1>
          <p className="mt-2 text-white/50" data-testid="account-email">{user.email}</p>
        </div>
        <div className="flex gap-3">
          {user.role === "admin" && <Link to="/admin" className="btn-primary" data-testid="account-admin-link">Admin dashboard</Link>}
          <button onClick={async () => { await logout(); navigate("/"); }} className="btn-ghost" data-testid="logout-button"><LogOut className="h-4 w-4" /> Sign out</button>
        </div>
      </div>
      <h2 className="mt-16 font-display text-2xl font-bold">Order history</h2>
      <div className="mt-6 space-y-4">
        {orders?.length === 0 && (
          <div className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-10 text-center text-white/50" data-testid="no-orders">
            <Package className="mx-auto h-8 w-8 text-white/30" />
            <p className="mt-4">No orders yet.</p>
            <Link to="/shop" className="mt-4 inline-block text-[#00F0FF]">Start shopping →</Link>
          </div>
        )}
        {orders?.map((o) => (
          <div key={o.id} className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-6" data-testid={`order-${o.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-xs text-white/50">#{o.id.slice(0, 8).toUpperCase()} · {new Date(o.created_at).toLocaleDateString()}</div>
              <div className="flex items-center gap-4"><StatusBadge status={o.status} /><span className="font-mono">{money(o.amount_paid || o.total)}</span></div>
            </div>
            <ul className="mt-4 space-y-1 text-sm text-white/70">
              {o.items.map((i, idx) => (
                <li key={idx} className="flex flex-wrap items-center gap-x-3">
                  <span>{i.quantity} × {i.name}{i.color && ` — ${i.color}`}{i.note && ` — "${i.note}"`}</span>
                  {i.product_id && o.status !== "pending_payment" && <Link to={`/product/${i.product_id}#reviews`} className="text-xs text-[#FFB800] hover:underline" data-testid={`review-link-${o.id}-${idx}`}>Leave a review</Link>}
                </li>
              ))}
            </ul>
            {o.discount > 0 && <p className="mt-2 font-mono text-xs text-[#00F0FF]">Code {o.promo_code}: −{money(o.discount)}</p>}
            <OrderProgress order={o} />
          </div>
        ))}
      </div>
      <MyQuotes />
    </div>
  );
}
