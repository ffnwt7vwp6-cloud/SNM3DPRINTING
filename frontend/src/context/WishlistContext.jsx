import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, formatApiError } from "../lib/api";
import { useAuth } from "./AuthContext";

const WishlistContext = createContext(null);
const KEY = "snm3d_wishlist";
const readLocal = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
};

export const WishlistProvider = ({ children }) => {
  const { user } = useAuth();
  const [items, setItems] = useState(readLocal); // guests: product objects in localStorage

  useEffect(() => {
    if (user === null) return;
    if (!user) {
      setItems(readLocal());
      return;
    }
    const local = readLocal();
    const req = local.length ? api.post("/wishlist/merge", { product_ids: local.map((p) => p.id) }) : api.get("/wishlist");
    req.then(({ data }) => { setItems(data); localStorage.removeItem(KEY); }).catch(() => {});
  }, [user]);

  const has = useCallback((id) => items.some((p) => p.id === id), [items]);

  const toggle = async (product) => {
    const saved = has(product.id);
    if (user) {
      try {
        const { data } = await (saved ? api.delete(`/wishlist/${product.id}`) : api.put(`/wishlist/${product.id}`));
        setItems(data);
      } catch (e) {
        toast.error(`Couldn't ${saved ? "remove" : "save"} ${product.name}: ${formatApiError(e)}`);
        return;
      }
    } else {
      const next = saved ? items.filter((p) => p.id !== product.id) : [...items, product];
      localStorage.setItem(KEY, JSON.stringify(next));
      setItems(next);
    }
    toast.success(saved ? "Removed from wishlist" : "Saved to wishlist");
  };

  return <WishlistContext.Provider value={{ items, has, toggle, count: items.length }}>{children}</WishlistContext.Provider>;
};

export const useWishlist = () => useContext(WishlistContext);
