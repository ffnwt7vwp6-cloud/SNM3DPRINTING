import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Minus, Plus, ShoppingBag, Check, Loader2, ArrowLeft, Ruler } from "lucide-react";
import { toast } from "sonner";
import { api, imgUrl, money } from "../lib/api";
import { useCart } from "../context/CartContext";
import { Reviews } from "../components/Reviews";
import { Stars } from "../components/Stars";
import { WishlistButton } from "../components/WishlistButton";
import { availableColors, isSoldOut } from "../lib/product";
import { PrintTimeBadge, printLabel } from "../components/PrintTimeBadge";
import { formatSize } from "../lib/product";

export default function ProductPage() {
  const { id } = useParams();
  const { add, setOpen } = useCart();
  const [p, setP] = useState(null);
  const [err, setErr] = useState(false);
  const [color, setColor] = useState(null);
  const [main, setMain] = useState(null);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    api.get(`/products/${id}`)
      .then(({ data }) => { if (live) { const first = availableColors(data)[0] || data.colors?.[0] || null; setP(data); setColor(first); setMain(first?.image || data.images?.[0]); } })
      .catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id]);

  if (err) return <p className="py-32 text-center text-white/50" data-testid="product-not-found">Product not found. <Link to="/shop" className="text-[#00F0FF]">Back to shop</Link></p>;
  if (!p) return <div className="grid h-[60vh] place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[#00F0FF]" /></div>;

  const soldOut = isSoldOut(p);
  const colorOut = !!color?.sold_out;
  const buttonLabel = soldOut ? "Sold out" : colorOut ? "Colour sold out" : "Add to cart";
  const addToCart = () => {
    add(p, color, qty, note.trim());
    toast.success(`${p.name}${color ? ` in ${color.name}` : ""} added`);
    setOpen(true);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-5 pt-10 md:px-10" data-testid="product-page">
      <Link to="/shop" className="nav-link inline-flex items-center gap-2" data-testid="back-to-shop"><ArrowLeft className="h-4 w-4" /> Back to shop</Link>
      <div className="mt-8 grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="relative aspect-square overflow-hidden rounded-2xl border-2 bg-[#10131B] transition-colors duration-300" style={{ borderColor: color ? `${color.hex}66` : "rgba(255,255,255,0.06)" }} data-testid="product-main-image-frame">
            <img key={main} src={imgUrl(main)} alt={p.name} style={{ animation: "fadeIn .35s ease" }} className="h-full w-full object-cover" data-testid="product-main-image" />
            {color && (
              <span className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 font-mono text-xs backdrop-blur" data-testid="selected-color-badge">
                <span className="h-3 w-3 rounded-full" style={{ background: color.hex }} /> {color.name}
              </span>
            )}
          </div>
          {(p.images?.length > 1 || p.colors?.some((c) => c.image)) && (
            <div className="mt-4 flex gap-3">
              {[...new Set([...(p.images || []), ...(p.colors || []).filter((c) => c.image).map((c) => c.image)])].map((src, i) => (
                <button key={src} onClick={() => { setMain(src); const c = p.colors?.find((x) => x.image === src); if (c) setColor(c); }} data-testid={`product-thumb-${i}`}
                  className={`h-20 w-20 overflow-hidden rounded-lg border-2 ${src === main ? "border-[#00F0FF]" : "border-transparent opacity-60 hover:opacity-100"}`}>
                  <img src={imgUrl(src)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <p className="eyebrow text-[#FFB800]">{p.category.replace("-", " ")}</p>
            <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-5xl" data-testid="product-name">{p.name}</h1>
            <div className="mt-5 flex items-center gap-4">
              <p className="font-mono text-2xl" data-testid="product-price">{money(p.price)}</p>
              {p.rating_count > 0 && <a href="#reviews" className="flex items-center gap-2 text-sm text-white/60 hover:text-white" data-testid="product-rating-summary"><Stars value={p.rating_avg} /> {p.rating_avg} ({p.rating_count})</a>}
            </div>
            <p className="mt-6 leading-relaxed text-white/60" data-testid="product-description">{p.description}</p>
            {p.size && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-sm" data-testid="product-size">
                <Ruler className="h-4 w-4 text-[#00F0FF]" /><span className="font-mono text-xs uppercase tracking-[0.15em] text-white/40">Size</span>
                <span className="font-mono">{formatSize(p.size)}</span>
              </p>
            )}
            {!soldOut && <PrintTimeBadge days={p.print_days || 2} />}
            {p.colors?.length > 0 && (
              <div className="mt-8">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">Colour — <span className="text-white" data-testid="selected-color-name">{color?.name}</span>{colorOut && <span className="ml-2 text-[#FF3366]" data-testid="selected-color-sold-out">· Sold out</span>}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  {p.colors.map((c) => (
                    <button key={c.name} onClick={() => { setColor(c); if (c.image) setMain(c.image); }} title={c.sold_out ? `${c.name} (sold out)` : c.name}
                      aria-label={c.sold_out ? `${c.name}, sold out` : c.name} data-sold-out={!!c.sold_out}
                      data-testid={`color-swatch-${c.name.toLowerCase().replace(/\s+/g, "-")}`}
                      className={`swatch relative ${color?.name === c.name ? "swatch-active" : ""} ${c.sold_out ? "swatch-sold-out" : ""}`} style={{ background: c.hex }}>
                      {color?.name === c.name && !c.sold_out && <Check className="h-4 w-4" style={{ color: parseInt(c.hex.slice(1), 16) > 0x888888 ? "#000" : "#fff" }} />}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {p.allow_custom_note && (
              <div className="mt-8">
                <label className="font-mono text-xs uppercase tracking-[0.2em] text-white/40" htmlFor="note">Personalisation</label>
                <input id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Your name, text or idea"
                  className="mt-3 h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 outline-none focus:border-[#00F0FF]/60" data-testid="custom-note-input" />
              </div>
            )}
            <div className="mt-8 flex gap-3">
              <div className="flex items-center rounded-full border border-white/10">
                <button onClick={() => setQty(Math.max(1, qty - 1))} className="grid h-12 w-12 place-items-center hover:text-[#00F0FF]" data-testid="qty-decrease"><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center font-mono" data-testid="qty-value">{qty}</span>
                <button onClick={() => setQty(Math.min(Math.max(p.stock, 1), qty + 1))} className="grid h-12 w-12 place-items-center hover:text-[#00F0FF]" data-testid="qty-increase"><Plus className="h-4 w-4" /></button>
              </div>
              <button onClick={addToCart} disabled={soldOut || colorOut} className="btn-primary flex-1" data-testid={`add-to-cart-button-${p.id}`}>
                <ShoppingBag className="h-4 w-4" /> {buttonLabel}
              </button>
              <WishlistButton product={p} size="h-5 w-5" className="h-12 w-12 shrink-0 border border-white/10" testid="product-wishlist-button" />
            </div>
            <div className="mt-10 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.06] text-center">
              {[["0.2mm", "Layer height"], ["PLA+/PETG", "Material"], [printLabel(p.print_days || 2), "Print & dispatch"]].map(([k, v]) => (
                <div key={v} className="bg-[#07080C] p-4"><p className="font-display font-bold">{k}</p><p className="font-mono text-[10px] uppercase tracking-[0.15em] text-white/40">{v}</p></div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Reviews productId={p.id} onChange={() => api.get(`/products/${id}`).then(({ data }) => setP(data))} />
    </div>
  );
}
