import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { api } from "../lib/api";
import { useCart } from "../context/CartContext";

const Shell = ({ icon, title, text, testid }) => (
  <div className="mx-auto max-w-xl px-5 pt-24 text-center" data-testid={testid}>
    {icon}
    <h1 className="mt-6 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">{title}</h1>
    <p className="mt-4 text-white/60">{text}</p>
    <div className="mt-10 flex justify-center gap-3">
      <Link to="/account" className="btn-primary" data-testid="view-orders-button">View my orders</Link>
      <Link to="/shop" className="btn-ghost" data-testid="continue-shopping-button">Keep shopping</Link>
    </div>
  </div>
);

export function PaymentSuccess() {
  const [params] = useSearchParams();
  const { clear } = useCart();
  const [state, setState] = useState("checking");
  const tries = useRef(0);

  useEffect(() => {
    const sid = params.get("session_id");
    let timer;
    const poll = async () => {
      try {
        const { data } = await api.get(`/payments/status/${sid}`);
        if (data.payment_status === "paid") { setState("paid"); clear(); return; }
        if (["expired", "failed"].includes(data.payment_status)) { setState("failed"); return; }
      } catch { /* retry */ }
      if (++tries.current >= 10) { setState("timeout"); return; }
      timer = setTimeout(poll, 2000);
    };
    poll();
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === "checking") return <Shell testid="payment-checking" icon={<Loader2 className="mx-auto h-12 w-12 animate-spin text-[#00F0FF]" />} title="Confirming" text="Confirming your payment with Stripe..." />;
  if (state === "paid") return <Shell testid="payment-success" icon={<CheckCircle2 className="mx-auto h-14 w-14 text-[#00F0FF]" />} title="Order confirmed" text="Thanks! Your prints are heading to the print bed. We'll keep your order status updated in your account." />;
  if (state === "failed") return <Shell testid="payment-failed" icon={<XCircle className="mx-auto h-14 w-14 text-[#FF3366]" />} title="Payment failed" text="Your payment didn't go through. Your cart is saved, so you can try again." />;
  return <Shell testid="payment-timeout" icon={<Loader2 className="mx-auto h-12 w-12 text-white/40" />} title="Still processing" text="We haven't received confirmation yet. Check your account in a minute." />;
}

export function PaymentCancel() {
  return <Shell testid="payment-cancel" icon={<XCircle className="mx-auto h-14 w-14 text-[#FFB800]" />} title="Checkout cancelled" text="No payment was taken. Your cart is still saved." />;
}
