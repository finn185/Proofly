import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ArrowRight, ShieldCheck } from "lucide-react";
import type { PricingPlan } from "./types";

// Centrally configurable pricing definitions
export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "starter",
    name: "Starter",
    description: "Perfect for freelancers and individual designers reviewing personal projects.",
    monthlyPrice: 0,
    yearlyPrice: 0,
    ctaText: "Get started free",
    ctaLink: "/register",
    features: [
      "1 active review project",
      "Up to 3 team members & clients",
      "Core visual feedback pins",
      "7-day revision history",
      "Live HTTPS website proxy",
      "Standard email support",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    badge: "Most Popular",
    isPopular: true,
    description: "For growing design studios, product teams, and boutique agencies.",
    monthlyPrice: 19,
    yearlyPrice: 15,
    ctaText: "Start 14-day free trial",
    ctaLink: "/register",
    features: [
      "Unlimited review projects",
      "Unlimited team members & clients",
      "Inspect mode & live copy proposal editor",
      "Automated console logs & viewport diagnostics",
      "Side-by-side version comparison",
      "Vector markup & drawing tools (Arrows, Boxes, Pen)",
      "30-day revision history",
      "Priority customer support",
    ],
  },
  {
    id: "team",
    name: "Team",
    description: "For high-velocity agencies and organizations requiring governance and scale.",
    monthlyPrice: 49,
    yearlyPrice: 39,
    ctaText: "Get started with Team",
    ctaLink: "/register",
    features: [
      "Everything in Pro",
      "Custom domain & white-label review links",
      "Client-only view & permission controls",
      "SSO & SAML authentication",
      "Unlimited revision history",
      "Audit logs & revision PDF/CSV exports",
      "Dedicated account onboarding & SLA",
    ],
  },
];

export default function PricingSection() {
  const [isYearly, setIsYearly] = useState(true);
  return (
    <section id="pricing" className="landing-section landing-pricing">
      <div className="landing-container">
        <div className="section-heading section-heading-centered">
          <p className="section-eyebrow">Pricing</p><h2 className="section-title">A plan for every review workflow.</h2>
          <div className="pricing-heading-aside"><p className="section-description">Start free, then upgrade as your team and projects grow.</p>
            <div className="pricing-switch" aria-label="Billing period">
              <button type="button" onClick={() => setIsYearly(false)} aria-pressed={!isYearly}>Monthly</button>
              <button type="button" onClick={() => setIsYearly(true)} aria-pressed={isYearly}>Yearly <span>−20%</span></button>
            </div>
          </div>
        </div>
        <div className="pricing-grid">
          {PRICING_PLANS.map((plan) => {
            const amount = isYearly ? plan.yearlyPrice : plan.monthlyPrice;
            return (
              <article key={plan.id} className={"pricing-card " + (plan.isPopular ? "pricing-card-featured" : "")}>
                <div className="pricing-card-title"><h3>{plan.name}</h3>{plan.badge && <span>{plan.badge}</span>}</div>
                <p className="pricing-card-description">{plan.description}</p>
                <div className="pricing-amount"><strong>{'$'}{amount}</strong><span>{amount === 0 ? "/ forever" : "/ month"}</span></div>
                <p className="pricing-period">{amount === 0 ? "A place to start. Free forever." : isYearly ? "Billed yearly" : "Billed monthly"}</p>
                <Link to={plan.ctaLink} className="pricing-card-action">{plan.ctaText}<ArrowRight size={16} /></Link>
                <ul>{plan.features.map(feature => <li key={feature}><Check size={15} strokeWidth={2.5} aria-hidden="true" /><span>{feature}</span></li>)}</ul>
              </article>
            );
          })}
        </div>
        <p className="pricing-footnote"><ShieldCheck size={16} /> No credit card required for Starter &amp; Free Trial. Cancel or switch anytime. Prices in USD.</p>
      </div>
    </section>
  );
}
