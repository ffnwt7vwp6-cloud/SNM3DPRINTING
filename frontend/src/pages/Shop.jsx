import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { ProductCard } from "../components/ProductCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Slider } from "../components/ui/slider";

const MAX = 200;

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "all";
  const q = params.get("q") || "";
  const [search, setSearch] = useState(q);
  const [sort, setSort] = useState("newest");
  const [price, setPrice] = useState([0, MAX]);
  const [cats, setCats] = useState([]);
  const [products, setProducts] = useState(null);

  useEffect(() => { setSearch(q); }, [q]);
  useEffect(() => { api.get("/categories").then(({ data }) => setCats(data)); }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      const query = { sort, category, min_price: price[0] };
      if (q) query.q = q;
      if (price[1] < MAX) query.max_price = price[1];
      api.get("/products", { params: query }).then(({ data }) => setProducts(data));
    }, 200);
    return () => clearTimeout(t);
  }, [q, category, sort, price]);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v && v !== "all") next.set(k, v); else next.delete(k);
    setParams(next);
  };

  const title = cats.find((c) => c.slug === category)?.name || "All prints";

  return (
    <div className="mx-auto max-w-[1400px] px-5 pt-12 md:px-10" data-testid="shop-page">
      <p className="eyebrow text-[#00F0FF]">Catalogue</p>
      <h1 className="mt-3 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl lg:text-6xl" data-testid="shop-title">{title}</h1>
      <form onSubmit={(e) => { e.preventDefault(); setParam("q", search); }} className="relative mt-8 max-w-xl">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or description" data-testid="product-search-input"
          className="h-12 w-full rounded-full border border-white/10 bg-white/[0.03] pl-11 pr-28 outline-none focus:border-[#00F0FF]/60" />
        <button className="absolute right-1.5 top-1.5 h-9 rounded-full bg-white px-5 text-sm font-semibold text-black hover:bg-[#00F0FF]" data-testid="product-search-submit">Search</button>
      </form>
      <div className="mt-8 flex flex-wrap gap-2">
        {[{ slug: "all", name: "All" }, ...cats].map((c) => (
          <button key={c.slug} onClick={() => setParam("category", c.slug)} data-testid={`filter-category-${c.slug}`}
            className={`filter-pill ${category === c.slug ? "filter-pill-active" : ""}`}>{c.name}</button>
        ))}
      </div>
      <div className="mt-6 flex flex-col gap-6 border-y border-white/[0.06] py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full max-w-sm items-center gap-4">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">Price</span>
          <Slider value={price} onValueChange={setPrice} min={0} max={MAX} step={5} className="flex-1" data-testid="price-range-slider" />
          <span className="w-28 text-right font-mono text-xs text-white/70" data-testid="price-range-label">A${price[0]} – A${price[1]}{price[1] === MAX ? "+" : ""}</span>
        </div>
        <div className="flex items-center gap-4">
          {q && <button onClick={() => setParam("q", "")} className="text-xs text-white/50 underline" data-testid="clear-search-button">Clear "{q}"</button>}
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-48 rounded-full border-white/10 bg-white/[0.03]" data-testid="sort-select"><SelectValue /></SelectTrigger>
            <SelectContent className="border-white/10 bg-[#10131B] text-white">
              <SelectItem value="newest">Newest</SelectItem>
              <SelectItem value="price_asc">Price: low to high</SelectItem>
              <SelectItem value="price_desc">Price: high to low</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {products === null ? (
        <div className="grid h-64 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[#00F0FF]" /></div>
      ) : products.length === 0 ? (
        <p className="py-24 text-center text-white/50" data-testid="no-products">No prints match your filters.</p>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="product-grid">
          {products.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
        </div>
      )}
    </div>
  );
}
