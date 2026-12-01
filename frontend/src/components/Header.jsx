import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Menu, Search, ShoppingBag, User, LayoutDashboard, Heart } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useWishlist } from "../context/WishlistContext";
import { Sheet, SheetContent, SheetTrigger } from "./ui/sheet";

const links = [
  { to: "/shop", label: "Shop" },
  { to: "/shop?category=custom", label: "Custom" },
  { to: "/shop?category=collectibles", label: "Collectibles" },
  { to: "/shop?category=desk-accessories", label: "Desk" },
  { to: "/quote", label: "Get a quote" },
];

export const Header = () => {
  const { count, setOpen } = useCart();
  const { user } = useAuth();
  const { count: wishCount } = useWishlist();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(q)}`);
    setMenu(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#07080C]/85 backdrop-blur-xl" data-testid="site-header">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-2 px-4 min-[360px]:gap-3 sm:gap-6 sm:px-5 md:px-10">
        <Link to="/" className="flex min-w-0 items-center gap-2 sm:shrink-0" data-testid="logo-link">
          <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-md bg-[#00F0FF] font-display text-sm font-extrabold text-black sm:grid">S</span>
          <span className="truncate font-display text-[11.5px] font-extrabold tracking-tight min-[360px]:text-[13px] min-[380px]:text-sm sm:text-base xl:text-lg" data-testid="logo-wordmark">SNM<span className="text-[#00F0FF]">3D</span>PRINTING</span>
        </Link>
        <nav className="hidden shrink-0 items-center gap-5 lg:flex xl:gap-6">
          {links.map((l) => (
            <Link key={l.label} to={l.to} className="nav-link" data-testid={`nav-link-${l.label.toLowerCase().replace(/\s+/g, "-")}`}>{l.label}</Link>
          ))}
        </nav>
        <Link to="/shop" className="icon-btn ml-auto hidden lg:grid xl:hidden" title="Search" data-testid="header-search-link"><Search className="h-5 w-5" /></Link>
        <form onSubmit={submit} className="ml-auto hidden items-center md:flex lg:hidden xl:flex">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prints..." data-testid="header-search-input"
              className="h-10 w-56 rounded-full border border-white/10 bg-white/[0.03] pl-9 pr-4 text-sm outline-none transition-colors focus:border-[#00F0FF]/60 md:w-40 xl:w-72" />
          </div>
        </form>
        <div className="ml-auto flex shrink-0 items-center gap-0 min-[360px]:gap-1 sm:gap-2 md:ml-0 lg:ml-0">
          {user?.role === "admin" && (
            <Link to="/admin" className="icon-btn hidden sm:grid" title="Admin" data-testid="admin-nav-link"><LayoutDashboard className="h-5 w-5" /></Link>
          )}
          <Link to="/wishlist" className="icon-btn relative" title="Wishlist" data-testid="wishlist-nav-link">
            <Heart className="h-5 w-5" />
            {wishCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#FF3366] px-1 font-mono text-[10px] font-bold text-white" data-testid="wishlist-count-badge">{wishCount}</span>}
          </Link>
          <Link to={user ? "/account" : "/login"} className="icon-btn hidden sm:grid" title="Account" data-testid="auth-modal-trigger">
            {user?.picture ? <img src={user.picture} alt="" className="h-7 w-7 rounded-full" /> : <User className="h-5 w-5" />}
          </Link>
          <button onClick={() => setOpen(true)} className="icon-btn relative" data-testid="cart-trigger-button" aria-label="Open cart">
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#00F0FF] px-1 font-mono text-[10px] font-bold text-black" data-testid="cart-count-badge">{count}</span>
            )}
          </button>
          <Sheet open={menu} onOpenChange={setMenu}>
            <SheetTrigger asChild>
              <button className="icon-btn lg:hidden" data-testid="mobile-menu-button" aria-label="Menu"><Menu className="h-5 w-5" /></button>
            </SheetTrigger>
            <SheetContent side="left" className="border-white/10 bg-[#0B0D13] text-white">
              <form onSubmit={submit} className="mt-8">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prints..." data-testid="mobile-search-input"
                  className="h-11 w-full rounded-full border border-white/10 bg-white/[0.03] px-4 text-sm outline-none focus:border-[#00F0FF]/60" />
              </form>
              <nav className="mt-8 flex flex-col gap-5">
                {links.map((l) => (
                  <Link key={l.label} to={l.to} onClick={() => setMenu(false)} className="font-display text-2xl font-bold" data-testid={`mobile-nav-${l.label.toLowerCase().replace(/\s+/g, "-")}`}>{l.label}</Link>
                ))}
                <Link to="/wishlist" onClick={() => setMenu(false)} className="font-display text-2xl font-bold" data-testid="mobile-nav-wishlist">Wishlist</Link>
                <Link to={user ? "/account" : "/login"} onClick={() => setMenu(false)} className="font-display text-2xl font-bold" data-testid="mobile-nav-account">{user ? "My account" : "Sign in"}</Link>
                {user?.role === "admin" && <Link to="/admin" onClick={() => setMenu(false)} className="font-display text-2xl font-bold text-[#00F0FF]" data-testid="mobile-nav-admin">Admin</Link>}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
};

