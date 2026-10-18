# Proofly landing page — renamed assets

The landing page uses a shared CSS surface system in `src/pages/LandingPage.css`: a light product hero, white feature and pricing sections, a dark workflow section, pale comparison and FAQ sections, a blue CTA, and a dark footer. Shared typography tokens, layout, responsive rules and colors are maintained there. The interactive four-step workflow has scoped styles in `src/components/landing/HowItWorksSection.css`; its website, people and comments are sample walkthrough content. It reuses the existing demo-site hero photo from `src/review/demoSiteData.ts`. The interactive product preview is implemented in `src/components/landing/ProductPreview.tsx` and appears once, in the hero.

The six original section backgrounds below are retained as reference assets and are no longer loaded by the landing page. They were exported to **1920 × 1080 px (PNG, RGB)** from generated images of 1672×941 or 1586×992. The full-page reference is a concept image, **750×2098 px**; it is for visual direction, not a pixel-perfect UI specification.

| File | Pixel size | Use / original reference placement |
|---|---:|---|
| `proofly-bg-01-hero-1920x1080.png` | 1920×1080 | Hero + Navbar |
| `proofly-bg-02-how-it-works-1920x1080.png` | 1920×1080 | How It Works / Product Showcase |
| `proofly-bg-03-features-1920x1080.png` | 1920×1080 | Features |
| `proofly-bg-04-problem-solution-1920x1080.png` | 1920×1080 | Problem → Solution |
| `proofly-bg-05-pricing-1920x1080.png` | 1920×1080 | Pricing |
| `proofly-bg-06-faq-1920x1080.png` | 1920×1080 | FAQ / Final CTA |
| `proofly-logo-blue.png` | 2048×682 | Brand wordmark (transparent original) |
| `proofly-landing-design-reference.png` | 750×2098 | Full-page visual reference (do not show it as site content) |
| `proofly-product-feedback-showcase.png` | 1672×941 | Real generated app UI for hero/product preview |
| `proofly-product-inspect-showcase.png` | 1672×941 | Real generated app UI for inspect/product showcase |

These showcase images are design concepts, not evidence of a working product. Pricing, customer logos, testimonials, and availability must not be invented as genuine claims.
