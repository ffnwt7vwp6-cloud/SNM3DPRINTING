import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, imgUrl, money } from "../../lib/api";
import { ProductForm } from "./ProductForm";
import { isSoldOut } from "../../lib/product";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

export const ProductsAdmin = ({ onChange }) => {
  const [products, setProducts] = useState([]);
  const [editing, setEditing] = useState(null); // null closed, {} new, product edit
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => api.get("/products").then(({ data }) => setProducts(data)), []);
  useEffect(() => { load(); }, [load]);

  const saved = () => { setEditing(null); load(); onChange(); };

  const remove = async () => {
    try {
      await api.delete(`/admin/products/${deleting.id}`);
      toast.success("Product removed");
      setDeleting(null);
      load();
      onChange();
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  return (
    <div data-testid="admin-products">
      <div className="flex items-center justify-between">
        <p className="text-white/50">{products.length} products</p>
        <button onClick={() => setEditing({})} className="btn-primary" data-testid="admin-add-product-btn"><Plus className="h-4 w-4" /> Add product</button>
      </div>
      <div className="mt-6 overflow-hidden rounded-2xl border border-white/[0.06]">
        {products.map((p) => (
          <div key={p.id} className="flex items-center gap-4 border-b border-white/[0.06] bg-[#10131B] p-4 last:border-0" data-testid={`admin-product-row-${p.id}`}>
            <img src={imgUrl(p.images?.[0])} alt="" className="h-14 w-14 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-display font-bold"><span className="truncate">{p.name}</span>
                {isSoldOut(p) && <span className="shrink-0 rounded-full bg-[#FF3366] px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-white" data-testid={`admin-sold-out-${p.id}`}>Sold out</span>}
              </p>
              <p className="font-mono text-xs text-white/40">{p.category} · stock {p.stock} · {p.colors?.length || 0} colours{p.colors?.some((c) => c.sold_out) && ` (${p.colors.filter((c) => c.sold_out).length} sold out)`}</p>
            </div>
            <span className="hidden font-mono text-sm sm:block">{money(p.price)}</span>
            <button onClick={() => setEditing(p)} className="icon-btn" data-testid={`admin-edit-product-${p.id}`} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
            <button onClick={() => setDeleting(p)} className="icon-btn hover:!text-[#FF3366]" data-testid={`admin-delete-product-${p.id}`} aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      {editing && <ProductForm product={editing} onClose={() => setEditing(null)} onSaved={saved} />}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="border-white/10 bg-[#10131B] text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription className="text-white/50">This removes it from your store. Past orders keep their details.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-white/10 bg-transparent text-white hover:bg-white/10" data-testid="cancel-delete-button">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-[#FF3366] text-white hover:bg-[#ff5580]" data-testid="confirm-delete-button">Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
