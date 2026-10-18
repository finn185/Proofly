import { Link } from "react-router-dom";
import { ArrowRight, Play } from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";

interface CtaFooterSectionProps {
  onOpenDemo: () => void;
}

export default function CtaFooterSection({ onOpenDemo }: CtaFooterSectionProps) {
  const currentYear = new Date().getFullYear();

  const footerNavigation = {
    product: [
      { name: "How It Works", href: "#how-it-works" },
      { name: "Features", href: "#features" },
      { name: "Pricing", href: "#pricing" },
      { name: "Interactive Demo", href: "/r/demo" },
      { name: "Dashboard", href: "/dashboard" },
    ],
    resources: [
      { name: "Documentation", href: "#" },
      { name: "Changelog", href: "#" },
      { name: "Guides & Best Practices", href: "#" },
      { name: "API & Integrations", href: "#" },
      { name: "Status", href: "#" },
    ],
    company: [
      { name: "About Us", href: "#" },
      { name: "Contact", href: "mailto:support@proofly.app" },
      { name: "Privacy Policy", href: "#" },
      { name: "Terms of Service", href: "#" },
      { name: "Security", href: "#" },
    ],
  };

  const handleSmoothScroll = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      const element = href === "#" ? null : document.querySelector(href);
      if (element) {
        element.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  return (
    <footer className="landing-footer relative pb-8 overflow-hidden">
      <div className="landing-cta">
        <div className="landing-container cta-layout"><div><h2>Bring clarity to your next website review.</h2><p>Start a project, share a link, and get your team on the same page.</p></div><div className="cta-actions"><Link to="/register" className="landing-button landing-button-white">Start for free <ArrowRight size={17} /></Link><button type="button" onClick={onOpenDemo}><Play size={14} /> Watch demo</button></div></div>
      </div>

      {/* Main Minimal Footer */}
      <div className="landing-container footer-content">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-slate-100">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-block">
              <ProoflyLogo size="md" variant="full" />
            </Link>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm leading-relaxed">
              Proofly is the premier collaborative website review platform. Review live pages, report bugs with technical context, propose copy edits, and approve releases together.
            </p>
            <div className="flex items-center gap-3 text-slate-400 pt-2">
              <a
                href="https://twitter.com"
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-[#0866F5] hover:text-white flex items-center justify-center transition-colors text-xs font-bold"
                aria-label="X (formerly Twitter)"
              >
                𝕏
              </a>
              <a
                href="https://linkedin.com"
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-[#0866F5] hover:text-white flex items-center justify-center transition-colors text-xs font-bold"
                aria-label="LinkedIn"
              >
                in
              </a>
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-[#0866F5] hover:text-white flex items-center justify-center transition-colors text-xs font-bold"
                aria-label="GitHub"
              >
                GH
              </a>
              <a
                href="https://discord.com"
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-[#0866F5] hover:text-white flex items-center justify-center transition-colors text-xs font-bold"
                aria-label="Discord"
              >
                DC
              </a>
            </div>
          </div>

          {/* Navigation Links Columns */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">
                Product
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                {footerNavigation.product.map((item) => (
                  <li key={item.name}>
                    {item.href.startsWith("#") ? (
                      <a
                        href={item.href}
                        onClick={(e) => handleSmoothScroll(e, item.href)}
                        className="text-slate-600 hover:text-[#0866F5] transition-colors"
                      >
                        {item.name}
                      </a>
                    ) : (
                      <Link
                        to={item.href}
                        className="text-slate-600 hover:text-[#0866F5] transition-colors"
                      >
                        {item.name}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">
                Resources
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                {footerNavigation.resources.map((item) => (
                  <li key={item.name}>
                    <a
                      href={item.href}
                      className="text-slate-600 hover:text-[#0866F5] transition-colors"
                    >
                      {item.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">
                Company &amp; Legal
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                {footerNavigation.company.map((item) => (
                  <li key={item.name}>
                    <a
                      href={item.href}
                      className="text-slate-600 hover:text-[#0866F5] transition-colors"
                    >
                      {item.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom copyright row */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {currentYear} Proofly Inc. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span>Privacy Policy</span>
            <span>Terms of Service</span>
            <span>Security</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
