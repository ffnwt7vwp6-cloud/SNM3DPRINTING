import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { useWishlist } from "../context/WishlistContext";
import { useAuth } from "../context/AuthContext";
import { ProductCard } from "../components/ProductCard";

export default function Wishlist() {
  const { items } = useWishlist();
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-[1400px] px-5 pt-12 md:px-10" data-testid="wishlist-page">
      <p className="eyebrow text-[#FF3366]">Saved for later</p>
      <h1 className="mt-3 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl lg:text-6xl">Wishlist</h1>
      {!user && items.length > 0 && (
        <p className="mt-4 text-sm text-white/50" data-testid="wishlist-guest-note"><Link to="/login?next=/wishlist" className="text-[#00F0FF]">Sign in</Link> to keep your wishlist on any device.</p>
      )}
      {items.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-white/[0.06] bg-[#10131B] p-12 text-center text-white/50" data-testid="wishlist-empty">
          <Heart className="mx-auto h-8 w-8 text-white/30" />
          <p className="mt-4">Nothing saved yet. Tap the heart on any print to save it here.</p>
          <Link to="/shop" className="btn-primary mt-6" data-testid="wishlist-shop-button">Browse prints</Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="wishlist-grid">
          {items.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
        </div>
      )}
    </div>
  );
}
