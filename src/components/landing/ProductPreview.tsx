import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";

export default function ProductPreview() {
  return (
    <div id="product-preview" className="product-preview">
      <div className="product-preview-toolbar">
        <span className="preview-workspace"><span className="preview-status-dot" /> Review workspace</span>
        <Link to="/r/demo" className="preview-demo-link">Try live demo <ExternalLink size={13} /></Link>
      </div>
      <div className="product-preview-screen">
        <img
          src="/assets/proofly/proofly-product-feedback-showcase.png?v=2"
          alt="Website review workspace with pinned feedback and a shared discussion panel"
          width={1672}
          height={941}
          loading="eager"
        />
      </div>
    </div>
  );
}
