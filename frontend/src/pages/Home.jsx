import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Layers, Truck, Palette, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import { ProductCard } from "../components/ProductCard";

const HERO = "https://static.prod-images.emergentagent.com/jobs/b223f6d0-8aba-4302-990e-d5d9c5cf593c/images/6eed4e34aec871f959dd405dae2fe3e8529b5e8d5f3950e2d71968401acf0aa7.jpeg";

const stats = [
  { icon: Layers, k: "0.2mm", v: "Layer precision" },
  { icon: Palette, k: "8+", v: "Filament colours" },
  { icon: Truck, k: "48h", v: "Print & dispatch" },
  { icon: ShieldCheck, k: "Stripe", v: "Secure checkout" },
];

const Hero = () => (
  <section className="mx-auto grid max-w-[1400px] gap-4 px-5 pt-8 md:px-10 lg:grid-cols-12" data-testid="hero-section">
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] lg:col-span-8">
      <img src={HERO} alt="3D printed lattice sculpture" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-tr from-[#07080C] via-[#07080C]/60 to-transparent" />
      <div className="relative flex min-h-[520px] flex-col justify-end p-8 md:p-12">
        <span className="eyebrow fade-up w-fit rounded-full border border-[#00F0FF]/40 px-3 py-1 text-[#00F0FF]">Printed layer by layer</span>
        <h1 className="fade-up mt-6 max-w-2xl font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-5xl lg:text-6xl" style={{ animationDelay: "80ms" }}>
          Objects from the <span className="text-[#00F0FF]">future</span>, made for your space.
        </h1>
        <p className="fade-up mt-5 max-w-lg text-base text-white/60 md:text-lg" style={{ animationDelay: "160ms" }}>
          Home décor, gadgets, collectibles and custom prints - each one printed to order in the colour you choose.
        </p>
        <div className="fade-up mt-8 flex flex-wrap gap-3" style={{ animationDelay: "240ms" }}>
          <Link to="/shop" className="btn-primary" data-testid="hero-shop-button">Shop the collection <ArrowUpRight className="h-4 w-4" /></Link>
          <Link to="/shop?category=custom" className="btn-ghost" data-testid="hero-custom-button">Custom prints</Link>
        </div>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-4 lg:col-span-4 lg:grid-cols-1">
      {stats.map(({ icon: Icon, k, v }, i) => (
        <div key={v} className="fade-up flex flex-col justify-between rounded-2xl border border-white/[0.06] bg-[#10131B] p-5 sm:p-6" style={{ animationDelay: `${300 + i * 80}ms` }}>
          <Icon className="h-5 w-5 text-[#00F0FF]" />
          <div className="mt-6">
            <p className="font-display text-2xl font-extrabold sm:text-3xl">{k}</p>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">{v}</p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

const Categories = ({ cats }) => (
  <section className="mx-auto mt-28 max-w-[1400px] px-5 md:px-10" data-testid="categories-section">
    <p className="eyebrow text-[#FFB800]">Browse</p>
    <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">Shop by category</h2>
    <div className="mt-10 flex flex-wrap gap-3">
      {cats.map((c) => (
        <Link key={c.slug} to={`/shop?category=${c.slug}`} className="cat-pill group" data-testid={`home-category-${c.slug}`}>
          <span>{c.name}</span>
          <span className="font-mono text-xs text-white/40 group-hover:text-black/60">{String(c.count).padStart(2, "0")}</span>
        </Link>
      ))}
    </div>
  </section>
);

export default function Home() {
  const [featured, setFeatured] = useState([]);
  const [cats, setCats] = useState([]);
  useEffect(() => {
    api.get("/products", { params: { featured: true } }).then(({ data }) => setFeatured(data));
    api.get("/categories").then(({ data }) => setCats(data));
  }, []);

  return (
    <div data-testid="home-page">
      <Hero />
      <Categories cats={cats} />
      <section className="mx-auto mt-28 max-w-[1400px] px-5 md:px-10" data-testid="featured-section">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="eyebrow text-[#FF3366]">Fresh off the print bed</p>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">Featured prints</h2>
          </div>
          <Link to="/shop" className="nav-link hidden sm:inline-flex" data-testid="view-all-link">View all →</Link>
        </div>
        <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {featured.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
        </div>
      </section>
      <section className="mx-auto mt-28 max-w-[1400px] px-5 md:px-10">
        <div className="relative overflow-hidden rounded-2xl border border-[#00F0FF]/20 bg-[#10131B] p-10 md:p-16">
          <div className="dot-grid absolute inset-0 opacity-40" />
          <div className="relative max-w-xl">
            <p className="eyebrow text-[#00F0FF]">Made for you</p>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">Want something one-of-a-kind?</h2>
            <p className="mt-4 text-white/60">Upload your own design file and we'll send you a price - or pick a custom print, choose your colour and leave a note with your name or text.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/quote" className="btn-primary" data-testid="custom-cta-button">Upload your design <ArrowUpRight className="h-4 w-4" /></Link>
              <Link to="/shop?category=custom" className="btn-ghost" data-testid="custom-shop-button">Browse custom prints</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
