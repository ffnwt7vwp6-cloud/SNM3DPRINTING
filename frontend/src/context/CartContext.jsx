import { createContext, useContext, useEffect, useMemo, useState } from "react";

const CartContext = createContext(null);
const KEY = "snm3d_cart";

const lineKey = (i) => `${i.product_id}|${i.color || ""}|${i.note || ""}`;

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);

  const add = (product, color, quantity = 1, note = "") => {
    const item = {
      product_id: product.id, name: product.name, price: product.price, image: color?.image || product.images?.[0],
      color: color?.name || null, hex: color?.hex || null, note: note || null, quantity,
    };
    setItems((prev) => {
      const k = lineKey(item);
      const found = prev.find((p) => lineKey(p) === k);
      if (found) return prev.map((p) => (lineKey(p) === k ? { ...p, quantity: p.quantity + quantity } : p));
      return [...prev, item];
    });
  };

  const setQty = (item, quantity) =>
    setItems((prev) =>
      quantity < 1 ? prev.filter((p) => lineKey(p) !== lineKey(item)) : prev.map((p) => (lineKey(p) === lineKey(item) ? { ...p, quantity } : p))
    );

  const clear = () => setItems([]);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = useMemo(() => items.reduce((s, i) => s + i.price * i.quantity, 0), [items]);

  return (
    <CartContext.Provider value={{ items, add, setQty, clear, count, subtotal, open, setOpen, lineKey }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
