import { Link } from "react-router-dom";

export const Footer = () => (
  <footer className="mt-32 border-t border-white/[0.06]" data-testid="site-footer">
    <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-16 md:grid-cols-4 md:px-10">
      <div className="md:col-span-2">
        <p className="font-display text-xl font-extrabold tracking-tight min-[360px]:text-2xl sm:text-3xl">SNM<span className="text-[#00F0FF]">3D</span>PRINTING</p>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/50">Precision-printed objects for your home, desk and pocket. Every piece made to order, layer by layer.</p>
      </div>
      <div>
        <p className="eyebrow mb-4">Shop</p>
        <ul className="space-y-2 text-sm text-white/60">
          <li><Link to="/shop?category=home-decor" className="hover:text-white">Home Décor</Link></li>
          <li><Link to="/shop?category=gadgets" className="hover:text-white">Gadgets</Link></li>
          <li><Link to="/shop?category=toys" className="hover:text-white">Toys</Link></li>
          <li><Link to="/shop?category=custom" className="hover:text-white">Custom Prints</Link></li>
        </ul>
      </div>
      <div>
        <p className="eyebrow mb-4">Info</p>
        <ul className="space-y-2 text-sm text-white/60">
          <li>Shipping within Australia only</li>
          <li>Free shipping over A$80</li>
          <li>Secure checkout by Stripe</li>
          <li><Link to="/account" className="hover:text-white">My account</Link></li>
          <li><Link to="/terms" className="hover:text-white" data-testid="footer-terms-link">Terms & conditions</Link></li>
        </ul>
      </div>
    </div>
    <div className="border-t border-white/[0.06] py-6 text-center font-mono text-xs text-white/30">© {new Date().getFullYear()} SNM3DPRINTING</div>
  </footer>
);
