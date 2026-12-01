import { Heart } from "lucide-react";
import { useWishlist } from "../context/WishlistContext";

export const WishlistButton = ({ product, className = "", size = "h-4 w-4", testid }) => {
  const { has, toggle } = useWishlist();
  const saved = has(product.id);
  return (
    <button
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(product); }}
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={saved}
      data-testid={testid || `wishlist-toggle-${product.id}`}
      className={`grid place-items-center rounded-full transition-[transform,background-color,color] duration-200 hover:scale-110 ${saved ? "text-[#FF3366]" : "text-white/80 hover:text-[#FF3366]"} ${className}`}>
      <Heart className={`${size} ${saved ? "fill-[#FF3366]" : ""}`} />
    </button>
  );
};
