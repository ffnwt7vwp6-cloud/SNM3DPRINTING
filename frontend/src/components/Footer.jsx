import { Link } from "react-router-dom";
import { Mail } from "lucide-react";

const EMAIL = "snm3dprintingab@gmail.com";
const SOCIALS = [
  {
    name: "Instagram", handle: "@snm_3dprinting", href: "https://www.instagram.com/snm_3dprinting",
    path: "M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 1.8c-3.1 0-3.5 0-4.7.1-1.1.1-1.7.2-2.1.4-.5.2-.9.4-1.3.8-.4.4-.6.8-.8 1.3-.2.4-.3 1-.4 2.1C2.6 9.9 2.6 10.3 2.6 12s0 3.5.1 4.7c.1 1.1.2 1.7.4 2.1.2.5.4.9.8 1.3.4.4.8.6 1.3.8.4.2 1 .3 2.1.4 1.2.1 1.6.1 4.7.1s3.5 0 4.7-.1c1.1-.1 1.7-.2 2.1-.4.5-.2.9-.4 1.3-.8.4-.4.6-.8.8-1.3.2-.4.3-1 .4-2.1.1-1.2.1-1.6.1-4.7s0-3.5-.1-4.7c-.1-1.1-.2-1.7-.4-2.1-.2-.5-.4-.9-.8-1.3-.4-.4-.8-.6-1.3-.8-.4-.2-1-.3-2.1-.4C15.5 4 15.1 4 12 4zm0 3.1a4.9 4.9 0 110 9.8 4.9 4.9 0 010-9.8zm0 8a3.1 3.1 0 100-6.2 3.1 3.1 0 000 6.2zm5.1-9.4a1.15 1.15 0 110 2.3 1.15 1.15 0 010-2.3z",
  },
  {
    name: "TikTok", handle: "@sm3d75", href: "https://www.tiktok.com/@sm3d75",
    path: "M16.6 2h-3.3v13.2a2.9 2.9 0 11-2.9-2.9c.3 0 .6 0 .9.1V9a6.3 6.3 0 105.3 6.2V8.6a7.9 7.9 0 004.6 1.5V6.8a4.6 4.6 0 01-4.6-4.6V2z",
  },
];

const Contact = () => (
  <div className="mt-8 space-y-4" data-testid="footer-contact">
    <a href={`mailto:${EMAIL}`} className="inline-flex items-center gap-2 break-all text-sm text-white/70 transition-colors hover:text-[#00F0FF]" data-testid="footer-email-link">
      <Mail className="h-4 w-4 shrink-0 text-[#00F0FF]" /> {EMAIL}
    </a>
    <div className="flex flex-wrap gap-3">
      {SOCIALS.map((s) => (
        <a key={s.name} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`SNM3DPRINTING on ${s.name}`}
          className="group inline-flex items-center gap-2 rounded-full border border-white/10 py-1.5 pl-1.5 pr-4 text-sm text-white/70 transition-[border-color,color] hover:border-[#00F0FF]/60 hover:text-white"
          data-testid={`footer-social-${s.name.toLowerCase()}`}>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.06] transition-colors group-hover:bg-[#00F0FF] group-hover:text-black">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d={s.path} /></svg>
          </span>
          <span><span className="block text-xs text-white/40">{s.name}</span><span className="font-mono text-xs">{s.handle}</span></span>
        </a>
      ))}
    </div>
  </div>
);

export const Footer = () => (
  <footer className="mt-32 border-t border-white/[0.06]" data-testid="site-footer">
    <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-16 md:grid-cols-4 md:px-10">
      <div className="md:col-span-2">
        <p className="font-display text-xl font-extrabold tracking-tight min-[360px]:text-2xl sm:text-3xl md:text-xl lg:text-3xl">SNM<span className="text-[#00F0FF]">3D</span>PRINTING</p>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/50">Precision-printed objects for your home, desk and pocket. Every piece made to order, layer by layer.</p>
        <Contact />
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
