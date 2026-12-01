export const availableColors = (p) => (p.colors || []).filter((c) => !c.sold_out);

export const isSoldOut = (p) => !!p.sold_out || p.stock <= 0 || ((p.colors || []).length > 0 && availableColors(p).length === 0);

export const formatSize = (size) => {
  const text = size.trim().replace(/\s*[x×*]\s*/gi, " × ");
  return /mm\s*$/i.test(text) ? text.replace(/\s*mm\s*$/i, " mm") : `${text} mm`;
};
