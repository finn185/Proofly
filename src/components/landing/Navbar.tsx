import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Menu, X, ArrowRight } from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";
import { useAuth } from "@/lib/AuthContext";

interface NavbarProps {
  onOpenDemo?: () => void;
}

export default function Navbar({ onOpenDemo }: NavbarProps) {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { name: "Product", href: "#product-preview" },
    { name: "How It Works", href: "#how-it-works" },
    { name: "Features", href: "#features" },
    { name: "Pricing", href: "#pricing" },
    { name: "FAQ", href: "#faq" },
  ];

  const handleScrollTo = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      setMobileMenuOpen(false);
      const target = document.querySelector(href);
      if (target) {
        target.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  return (
    <header
      className={`landing-nav fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled
          ? "is-scrolled shadow-xs py-3"
          : "py-4"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <Link
            to="/"
            className="flex items-center gap-2 group transition-transform active:scale-95"
            aria-label="Proofly Home"
          >
            <ProoflyLogo size="md" variant="full" />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 lg:gap-2">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={(e) => handleScrollTo(e, link.href)}
                className="text-sm font-medium text-slate-600 hover:text-[#0866F5] px-3 py-2 rounded-lg transition-colors hover:bg-[#EAF4FF]/50"
              >
                {link.name}
              </a>
            ))}
          </nav>

          {/* Desktop Right CTAs */}
          <div className="hidden lg:flex items-center gap-3">
            {user ? (
              <Link
                to="/projects"
                className="inline-flex items-center gap-1.5 text-sm font-semibold bg-[#0866F5] hover:bg-[#0052CC] text-white px-4 py-2.5 rounded-xl transition-all shadow-md shadow-[#0866F5]/25 hover:shadow-lg hover:shadow-[#0866F5]/35 active:scale-[0.98]"
              >
                <span>Go to Workspace</span>
                <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-semibold text-slate-700 hover:text-[#0866F5] px-3.5 py-2 rounded-xl transition-colors hover:bg-slate-100/70"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold bg-[#0866F5] hover:bg-[#0052CC] text-white px-4 py-2.5 rounded-xl transition-all shadow-md shadow-[#0866F5]/25 hover:shadow-lg hover:shadow-[#0866F5]/35 active:scale-[0.98]"
                >
                  <span>Start for Free</span>
                  <ArrowRight size={15} />
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex lg:hidden items-center gap-2">
            <Link
              to={user ? "/projects" : "/register"}
              className="text-xs font-semibold bg-[#0866F5] text-white px-3 py-1.5 rounded-lg shadow-sm"
            >
              {user ? "Workspace" : "Start Free"}
            </Link>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-slate-700 hover:text-[#0866F5] hover:bg-slate-100/80 transition-colors"
              aria-label="Toggle mobile menu"
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Dropdown */}
      {mobileMenuOpen && (
        <div className="landing-nav-menu lg:hidden border-b border-slate-200 shadow-xl px-4 pt-3 pb-6 space-y-3 animate-fade-in">
          <nav className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={(e) => handleScrollTo(e, link.href)}
                className="text-sm font-medium text-slate-700 hover:text-[#0866F5] px-3 py-2.5 rounded-lg hover:bg-[#EAF4FF] transition-colors"
              >
                {link.name}
              </a>
            ))}
          </nav>

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            {user ? (
              <Link
                to="/projects"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center text-sm font-semibold bg-[#0866F5] hover:bg-[#0052CC] text-white py-2.5 rounded-xl shadow-md shadow-[#0866F5]/25"
              >
                Go to Workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center text-sm font-semibold text-slate-700 hover:text-[#0866F5] py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center text-sm font-semibold bg-[#0866F5] hover:bg-[#0052CC] text-white py-2.5 rounded-xl shadow-md shadow-[#0866F5]/25"
                >
                  Start for Free
                </Link>
              </>
            )}
            {onOpenDemo && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenDemo();
                }}
                className="w-full text-center text-xs font-semibold text-[#0866F5] py-2 hover:underline"
              >
                Watch interactive demo
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
