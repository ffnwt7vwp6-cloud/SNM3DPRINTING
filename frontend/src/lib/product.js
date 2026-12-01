export const availableColors = (p) => (p.colors || []).filter((c) => !c.sold_out);

export const isSoldOut = (p) => !!p.sold_out || p.stock <= 0 || ((p.colors || []).length > 0 && availableColors(p).length === 0);
