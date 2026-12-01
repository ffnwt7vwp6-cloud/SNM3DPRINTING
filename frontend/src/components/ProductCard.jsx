import { Link } from "react-router-dom";
import { Plus, Star } from "lucide-react";
import { imgUrl, money } from "../lib/api";
import { useCart } from "../context/CartContext";
import { WishlistButton } from "./WishlistButton";
import { availableColors, isSoldOut } from "../lib/product";
import { toast } from "sonner";

export const ProductCard = ({ product, index = 0 }) => {
  const { add, setOpen } = useCart();
  const quickAdd = (e) => {
    e.preventDefault();
    add(product, availableColors(product)[0]);
    toast.success(`${product.name} added to cart`);
    setOpen(true);
  };
  const soldOut = isSoldOut(product);
  return (
    <Link to={`/product/${product.id}`} className="product-card group fade-up" style={{ animationDelay: `${index * 60}ms` }} data-testid={`product-card-${product.id}`}>
      <div className="relative aspect-square overflow-hidden rounded-xl bg-[#10131B]">
        <img src={imgUrl(product.images?.[0])} alt={product.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        {product.featured && <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#00F0FF] backdrop-blur">Featured</span>}
        <WishlistButton product={product} className="absolute right-3 top-3 h-9 w-9 bg-black/50 backdrop-blur" />
        {soldOut && <span data-testid={`sold-out-badge-${product.id}`} className="absolute bottom-3 left-3 rounded-full bg-[#FF3366] px-2.5 py-1 font-mono text-[10px] uppercase text-white">Sold out</span>}
        <button onClick={quickAdd} disabled={soldOut} aria-label="Quick add" data-testid={`add-to-cart-button-${product.id}`}
          className="absolute bottom-3 right-3 grid h-10 w-10 translate-y-2 place-items-center rounded-full bg-[#00F0FF] text-black opacity-0 transition-[opacity,transform] duration-300 hover:bg-white group-hover:translate-y-0 group-hover:opacity-100 disabled:hidden max-md:translate-y-0 max-md:opacity-100">
          <Plus className="h-5 w-5" />
        </button>
      </div>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold leading-tight">{product.name}</h3>
          <div className="mt-2 flex items-center gap-1.5">
            {product.colors?.slice(0, 6).map((c) => (
              <span key={c.name} title={c.sold_out ? `${c.name} (sold out)` : c.name} className={`h-3 w-3 rounded-full border border-white/20 ${c.sold_out ? "opacity-25" : ""}`} style={{ background: c.hex }} />
            ))}
            {product.rating_count > 0 && (
              <span className="ml-2 flex items-center gap-1 font-mono text-[11px] text-white/50" data-testid={`product-card-rating-${product.id}`}>
                <Star className="h-3 w-3 fill-[#FFB800] text-[#FFB800]" />{product.rating_avg} ({product.rating_count})
              </span>
            )}
          </div>
        </div>
        <span className="font-mono text-sm text-white/80">{money(product.price)}</span>
      </div>
    </Link>
  );
};
