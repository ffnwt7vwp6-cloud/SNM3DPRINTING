import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, Trash2, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { api, formatApiError, imgUrl, money } from "../lib/api";
import { PromoField } from "./PromoField";
import { isSoldOut } from "../lib/product";
import { PostcodeField, useShippingQuote } from "./PostcodeField";

const FREE = 80;

export const CartDrawer = () => {
  const { items, setQty, subtotal, open, setOpen, lineKey } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [promo, setPromo] = useState(null);
  const free = subtotal >= FREE;
  const ship = useShippingQuote(subtotal);
  const shipping = free || !ship.quote ? 0 : ship.quote.rate;
  const needsPostcode = !free && !ship.quote;
  const quoting = ship.busy;
  const discount = promo ? Math.min(subtotal, promo.discount) : 0;

  const [catalog, setCatalog] = useState(null);

  useEffect(() => { if (!user || items.length === 0) setPromo(null); }, [user, items.length]);
  useEffect(() => { if (open) api.get("/products").then(({ data }) => setCatalog(Object.fromEntries(data.map((p) => [p.id, p])))).catch(() => {}); }, [open]);

  const problem = (i) => {
    if (!catalog) return null;
    const p = catalog[i.product_id];
    if (!p) return "No longer available";
    if (isSoldOut(p)) return "Sold out";
    const c = p.colors?.find((x) => x.name === i.color);
    if (i.color && p.colors?.length && !c) return "Colour no longer available";
    if (c?.sold_out) return "This colour is sold out";
    if (i.quantity > p.stock) return `Only ${p.stock} left`;
    return null;
  };
  const blocked = items.some((i) => problem(i));

  const checkout = async () => {
    if (!user) {
      setOpen(false);
      toast("Sign in to check out");
      navigate("/login?next=checkout");
      return;
    }
    setLoading(true);
    try {
      const payload = items.map(({ product_id, color, quantity, note }) => ({ product_id, color, quantity, note }));
      const { data } = await api.post("/checkout", { items: payload, origin_url: window.location.origin, promo_code: promo?.code || null, postcode: ship.quote?.postcode || null });
      window.location.href = data.checkout_url;
    } catch (e) {
      toast.error(formatApiError(e));
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent className="flex w-full flex-col border-white/10 bg-[#0B0D13] p-0 text-white sm:max-w-md" data-testid="cart-drawer">
        <SheetHeader className="border-b border-white/[0.06] p-6">
          <SheetTitle className="font-display text-2xl font-extrabold text-white">Your Cart</SheetTitle>
        </SheetHeader>
        {items.length === 0 ? (
          <div className="grid flex-1 place-items-center p-6 text-center text-white/50" data-testid="cart-empty">Your cart is empty.</div>
        ) : (
          <>
            <div className="px-6 pt-5">
              <p className="text-xs text-white/60" data-testid="free-shipping-progress-text">
                {subtotal >= FREE ? "You've unlocked free shipping" : `${money(FREE - subtotal)} away from free shipping`}
              </p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-[#00F0FF] transition-[width] duration-500" style={{ width: `${Math.min(100, (subtotal / FREE) * 100)}%` }} />
              </div>
            </div>
            <ul className="flex-1 space-y-5 overflow-y-auto p-6">
              {items.map((i, idx) => (
                <li key={lineKey(i)} className={`flex gap-4 ${problem(i) ? "opacity-70" : ""}`} data-testid={`cart-item-${idx}`}>
                  <img src={imgUrl(i.image)} alt="" className="h-20 w-20 rounded-lg object-cover" />
                  <div className="flex-1">
                    <p className="font-display font-bold leading-tight">{i.name}</p>
                    {i.color && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-white/60">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.hex }} /> {i.color}
                      </p>
                    )}
                    {i.note && <p className="mt-1 text-xs text-white/50">"{i.note}"</p>}
                    {problem(i) && <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-[#FF3366]" data-testid={`cart-item-problem-${idx}`}>{problem(i)}</p>}
                    <div className="mt-2 flex items-center gap-2">
                      <button className="qty-btn" onClick={() => setQty(i, i.quantity - 1)} data-testid={`cart-item-decrease-${idx}`}>{i.quantity === 1 ? <Trash2 className="h-3 w-3" /> : <Minus className="h-3 w-3" />}</button>
                      <span className="w-6 text-center font-mono text-sm" data-testid={`cart-item-qty-${idx}`}>{i.quantity}</span>
                      <button className="qty-btn" onClick={() => setQty(i, i.quantity + 1)} data-testid={`cart-item-increase-${idx}`}><Plus className="h-3 w-3" /></button>
                    </div>
                  </div>
                  <span className="font-mono text-sm">{money(i.price * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-white/[0.06] p-6 text-sm">
              <div className="space-y-3 pb-3">
                <PostcodeField ship={ship} free={free} />
                <PromoField subtotal={subtotal} promo={promo} setPromo={setPromo} />
              </div>
              <div className="flex justify-between text-white/60"><span>Subtotal</span><span className="font-mono" data-testid="cart-subtotal">{money(subtotal)}</span></div>
              {discount > 0 && <div className="flex justify-between text-[#00F0FF]"><span>Discount ({promo.code})</span><span className="font-mono" data-testid="cart-discount">−{money(discount)}</span></div>}
              <div className="flex justify-between text-white/60"><span>Shipping{ship.quote && !free ? ` (${ship.quote.postcode})` : ""}</span>
                <span className="font-mono" data-testid="cart-shipping">{free ? "Free" : ship.quote ? money(shipping) : "Enter postcode"}</span></div>
              <div className="flex justify-between pt-2 font-display text-lg font-bold"><span>Total</span><span className="font-mono" data-testid="cart-total">{money(subtotal - discount + shipping)}</span></div>
              <button onClick={checkout} disabled={loading || blocked || needsPostcode || quoting} className="btn-primary mt-4 w-full" data-testid="stripe-checkout-button">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} Secure checkout
              </button>
              {blocked && <p className="text-center text-xs text-[#FF3366]" data-testid="cart-blocked-note">Remove or change the marked items to check out.</p>}
              {!blocked && needsPostcode && <p className="text-center text-xs text-[#FFB800]" data-testid="cart-postcode-note">Enter your postcode to see shipping and check out.</p>}
              <p className="text-center text-[11px] text-white/40" data-testid="cart-checkout-note">
                Ships within Australia only via Australia Post - use the same postcode at checkout. Card or Apple Pay, secured by Stripe. By checking out you agree to our{" "}
                <Link to="/terms" onClick={() => setOpen(false)} className="underline hover:text-white" data-testid="cart-terms-link">Terms & conditions</Link>.
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
