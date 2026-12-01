import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, X, Plus, Camera } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, imgUrl } from "../../lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Switch } from "../../components/ui/switch";

const empty = { name: "", description: "", price: "", category: "home-decor", images: [], colors: [], stock: 10, featured: false, allow_custom_note: false, sold_out: false, print_days: 2, size: "" };
const inputCls = "mt-2 h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 outline-none focus:border-[#00F0FF]/60";
const Label = ({ children }) => <span className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">{children}</span>;

const ColorEditor = ({ colors, setColors }) => {
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#00F0FF");
  const [uploadingIdx, setUploadingIdx] = useState(null);
  const fileRef = useRef();
  const target = useRef(null);
  const addColor = () => {
    if (!name.trim()) return;
    setColors([...colors, { name: name.trim(), hex: hex.toUpperCase() }]);
    setName("");
  };
  const pickPhoto = (i) => { target.current = i; fileRef.current.click(); };
  const uploadPhoto = async (file) => {
    const i = target.current;
    setUploadingIdx(i);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post("/admin/upload", fd);
      setColors(colors.map((c, j) => (j === i ? { ...c, image: data.url } : c)));
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setUploadingIdx(null);
      fileRef.current.value = "";
    }
  };
  return (
    <div>
      <Label>Colour options</Label>
      <p className="mt-1 text-xs text-white/40">Add a photo to a colour and shoppers see it when they pick that colour. Tap "In stock" to mark a single colour sold out.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {colors.map((c, i) => (
          <span key={i} className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-2 text-xs ${c.sold_out ? "border-[#FF3366]/40 bg-[#FF3366]/5" : "border-white/10"}`} data-testid={`form-color-${i}`}>
            {c.image ? <img src={imgUrl(c.image)} alt="" className="h-6 w-6 rounded-full object-cover ring-2" style={{ "--tw-ring-color": c.hex }} />
              : <span className="h-5 w-5 rounded-full" style={{ background: c.hex }} />}
            {c.name}
            <button type="button" onClick={() => pickPhoto(i)} title="Colour photo" className="text-white/50 hover:text-[#00F0FF]" data-testid={`form-color-photo-${i}`}>
              {uploadingIdx === i ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            </button>
            {c.image && <button type="button" onClick={() => setColors(colors.map((x, j) => (j === i ? { ...x, image: null } : x)))} className="text-[10px] text-white/40 hover:text-white" data-testid={`form-color-photo-remove-${i}`}>no photo</button>}
            <button type="button" onClick={() => setColors(colors.map((x, j) => (j === i ? { ...x, sold_out: !x.sold_out } : x)))}
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${c.sold_out ? "bg-[#FF3366] text-white" : "bg-white/10 text-white/60 hover:text-white"}`}
              title={c.sold_out ? "Click to mark back in stock" : "Click to mark this colour sold out"} data-testid={`form-color-sold-out-${i}`}>
              {c.sold_out ? "Sold out" : "In stock"}
            </button>
            <button type="button" onClick={() => setColors(colors.filter((_, j) => j !== i))} data-testid={`form-remove-color-${i}`}><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
      <input ref={fileRef} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => e.target.files[0] && uploadPhoto(e.target.files[0])} data-testid="form-color-photo-file-input" />
      <div className="mt-3 flex gap-2">
        <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-11 w-12 cursor-pointer rounded-lg border border-white/10 bg-transparent" data-testid="form-color-picker" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Colour name e.g. Galaxy Blue" className={`${inputCls} mt-0 flex-1`} data-testid="form-color-name-input"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColor(); } }} />
        <button type="button" onClick={addColor} className="btn-ghost !h-11 !px-4" data-testid="form-add-color-button"><Plus className="h-4 w-4" /></button>
      </div>
    </div>
  );
};

const ImageEditor = ({ images, setImages }) => {
  const ref = useRef();
  const [uploading, setUploading] = useState(false);
  const upload = async (files) => {
    setUploading(true);
    try {
      const urls = [];
      for (const f of files) {
        const fd = new FormData();
        fd.append("file", f);
        const { data } = await api.post("/admin/upload", fd);
        urls.push(data.url);
      }
      setImages([...images, ...urls]);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setUploading(false);
      ref.current.value = "";
    }
  };
  return (
    <div>
      <Label>Photos</Label>
      <div className="mt-2 flex flex-wrap gap-3">
        {images.map((src, i) => (
          <div key={src} className="relative h-20 w-20 overflow-hidden rounded-lg" data-testid={`form-image-${i}`}>
            <img src={imgUrl(src)} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/70" data-testid={`form-remove-image-${i}`}><X className="h-3 w-3" /></button>
          </div>
        ))}
        <button type="button" onClick={() => ref.current.click()} disabled={uploading} className="grid h-20 w-20 place-items-center rounded-lg border border-dashed border-white/20 text-white/50 hover:border-[#00F0FF] hover:text-[#00F0FF]" data-testid="form-upload-image-button">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
        </button>
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => upload([...e.target.files])} data-testid="form-image-file-input" />
      </div>
    </div>
  );
};

export const ProductForm = ({ product, onClose, onSaved }) => {
  const [form, setForm] = useState({ ...empty, ...product });
  const [cats, setCats] = useState([]);
  const [saving, setSaving] = useState(false);
  const isNew = !product.id;
  useEffect(() => { api.get("/categories").then(({ data }) => setCats(data)); }, []);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const { name, description, price, category, images, colors, stock, featured, allow_custom_note, sold_out, print_days, size } = form;
    const body = { name, description, price: parseFloat(price), category, images, colors, stock: parseInt(stock || 0, 10), featured, allow_custom_note, sold_out, print_days: parseInt(print_days, 10) || 2, size: (size || "").trim() || null };
    try {
      if (isNew) await api.post("/admin/products", body); else await api.put(`/admin/products/${product.id}`, body);
      toast.success(isNew ? "Product added" : "Product updated");
      onSaved();
    } catch (err) {
      toast.error(formatApiError(err));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#0B0D13] text-white sm:max-w-2xl" data-testid="product-form-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl font-extrabold">{isNew ? "Add product" : "Edit product"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <label className="block"><Label>Name</Label><input required value={form.name} onChange={(e) => set("name")(e.target.value)} className={inputCls} data-testid="form-name-input" /></label>
          <label className="block"><Label>Description</Label>
            <textarea rows={3} value={form.description} onChange={(e) => set("description")(e.target.value)} className={`${inputCls} h-auto py-3`} data-testid="form-description-input" /></label>
          <div className="grid grid-cols-3 gap-4">
            <label className="block"><Label>Price (A$)</Label><input required type="number" step="0.01" min="0.5" value={form.price} onChange={(e) => set("price")(e.target.value)} className={inputCls} data-testid="form-price-input" /></label>
            <label className="block"><Label>Stock</Label><input type="number" min="0" value={form.stock} onChange={(e) => set("stock")(e.target.value)} className={inputCls} data-testid="form-stock-input" /></label>
            <div><Label>Category</Label>
              <Select value={form.category} onValueChange={set("category")}>
                <SelectTrigger className="mt-2 h-11 rounded-xl border-white/10 bg-white/[0.03]" data-testid="form-category-select"><SelectValue /></SelectTrigger>
                <SelectContent className="border-white/10 bg-[#10131B] text-white">
                  {cats.map((c) => <SelectItem key={c.slug} value={c.slug} data-testid={`form-category-option-${c.slug}`}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="block"><Label>Size in mm (width x depth x height)</Label>
            <div className="mt-2 flex items-center gap-3">
              <input value={form.size || ""} onChange={(e) => set("size")(e.target.value)} maxLength={40} placeholder="e.g. 22x22x12"
                className="h-11 w-48 rounded-xl border border-white/10 bg-white/[0.03] px-4 font-mono outline-none focus:border-[#00F0FF]/60" data-testid="form-size-input" />
              <span className="text-xs text-white/40">Shown on the product page in millimetres. Leave empty to hide.</span>
            </div>
          </label>
          <label className="block"><Label>Print & dispatch time (business days)</Label>
            <div className="mt-2 flex items-center gap-3">
              <input type="number" min="1" max="30" value={form.print_days ?? 2} onChange={(e) => set("print_days")(e.target.value)} className="h-11 w-28 rounded-xl border border-white/10 bg-white/[0.03] px-4 outline-none focus:border-[#00F0FF]/60" data-testid="form-print-days-input" />
              <span className="text-xs text-white/40">Shoppers see an estimated dispatch date on the product page. 2 = the standard 48h.</span>
            </div>
          </label>
          <ImageEditor images={form.images} setImages={set("images")} />
          <ColorEditor colors={form.colors} setColors={set("colors")} />
          <div className="flex flex-wrap gap-8">
            <label className="flex items-center gap-3 text-sm"><Switch checked={form.featured} onCheckedChange={set("featured")} data-testid="form-featured-switch" /> Featured on homepage</label>
            <label className="flex items-center gap-3 text-sm"><Switch checked={form.allow_custom_note} onCheckedChange={set("allow_custom_note")} data-testid="form-custom-note-switch" /> Allow personalisation note</label>
            <label className={`flex items-center gap-3 text-sm ${form.sold_out ? "text-[#FF3366]" : ""}`}><Switch checked={form.sold_out} onCheckedChange={set("sold_out")} data-testid="form-sold-out-switch" /> Mark whole product sold out</label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost" data-testid="form-cancel-button">Cancel</button>
            <button disabled={saving} className="btn-primary" data-testid="form-save-button">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save product</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
