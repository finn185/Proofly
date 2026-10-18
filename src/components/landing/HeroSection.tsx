import { Link } from "react-router-dom";
import { ArrowRight, Check, Play } from "lucide-react";
import ProductPreview from "./ProductPreview";

interface HeroSectionProps {
  onOpenDemo: () => void;
}

export default function HeroSection({ onOpenDemo }: HeroSectionProps) {
  return (
    <section id="hero" className="landing-section landing-hero">
      <div className="landing-container">
        <div className="hero-copy">
          <p className="hero-eyebrow">Visual feedback for websites</p>
          <h1>Website feedback,<br /><span>right where it belongs.</span></h1>
          <p className="hero-description">Review live websites with your team and clients. Pin comments, report bugs, and keep every revision in one place.</p>
          <div className="hero-actions">
            <Link to="/register" className="landing-button landing-button-blue">Start for free <ArrowRight size={17} /></Link>
            <button type="button" onClick={onOpenDemo} className="landing-button landing-button-outline"><Play size={14} /> Watch demo</button>
          </div>
          <p className="hero-footnote">No credit card required. No installation needed.</p>
        </div>
        <ProductPreview />
        <div className="hero-benefits"><span><Check size={15} /> Review any website</span><span><Check size={15} /> Invite your team and clients</span><span><Check size={15} /> Keep feedback in context</span></div>
      </div>
    </section>
  );
}
