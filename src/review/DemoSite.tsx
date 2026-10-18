import { memo } from "react";
import { ArrowRight, ShoppingBag, Truck, RotateCcw, ShieldCheck } from "lucide-react";
import EditableHeadline from "@/review/EditableHeadline";
import { cn } from "@/lib/utils";
import { HERO_IMAGE, PRODUCTS, type DemoProduct } from "@/review/demoSiteData";
import type { DemoRoute } from "@/review/types";

interface DemoSiteProps {
  headline: string;
  canEditText: boolean;
  onHeadlineChange: (value: string) => void;
  route: DemoRoute;
  onNavigate: (route: DemoRoute) => void;
}

const PRODUCT_DETAIL = PRODUCTS[1]; /* Urban Walker sample product detail */

function ProductCard({
  product,
  onOpen,
}: {
  product: DemoProduct;
  onOpen: (route: DemoRoute) => void;
}) {
  return (
    <article
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-shadow hover:shadow-md"
      data-demo="product-card"
    >
      <button
        type="button"
        className="relative block aspect-[4/3] overflow-hidden bg-zinc-100"
        onClick={() => onOpen(`/products/${product.id}`)}
        aria-label={`View ${product.name}`}
      >
        <img
          src={product.image}
          alt={product.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
        {product.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-zinc-900/85 px-2.5 py-1 text-xs font-medium text-white">
            {product.badge}
          </span>
        )}
      </button>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-sm font-semibold text-zinc-900">{product.name}</h3>
        <div className="mt-auto flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold text-zinc-900" data-demo="price">
              {product.price}
            </span>
            {product.oldPrice && (
              <span className="text-xs text-zinc-400 line-through">{product.oldPrice}</span>
            )}
          </div>
          <button
            type="button"
            className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-indigo-600 hover:text-white"
            data-demo="add-to-cart"
          >
            Add to cart
          </button>
        </div>
      </div>
    </article>
  );
}

export default memo(function DemoSite({ route, onNavigate, headline, canEditText, onHeadlineChange }: DemoSiteProps) {
  return (
    <div className="demo-site min-h-full bg-white" data-demo-route={route}>
      {/* Demo site navigation bar */}
      <header className="sticky top-0 z-10 border-b border-zinc-100 bg-white/95 px-6 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="flex items-center gap-2 text-base font-bold tracking-tight text-zinc-900"
          >
            <span className="grid size-7 place-items-center rounded-lg bg-indigo-600 text-white">
              <ShoppingBag className="size-4" />
            </span>
            Studio Shoes
          </button>
          <nav className="flex items-center gap-1 text-sm" aria-label="Demo website navigation">
            {(
              [
                ["Home", "/"],
                ["Products", "/products"],
                ["About", "/about"],
              ] as const
            ).map(([label, path]) => (
              <button
                key={path}
                type="button"
                onClick={() => onNavigate(path)}
                className={cn(
                  "rounded-md px-3 py-1.5 font-medium transition-colors",
                  route === path || (path === "/products" && route.startsWith("/products/"))
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
          <button
            type="button"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-indigo-300 hover:text-indigo-700"
          >
            <ShoppingBag className="size-4" />
            Cart
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-20">
        {route === "/" && (
          <>
            {/* Hero */}
            <section className="demo-hero grid items-center gap-8 py-10">
              <div>
                <p className="mb-3 inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                  Fall — Winter 2026 Collection
                </p>
                <EditableHeadline value={headline} enabled={canEditText} onKeep={onHeadlineChange} />
                <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-600">
                  Comfort-first, durable sneakers with minimalist design for your daily journey.
                </p>
                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate("/products")}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    Shop now <ArrowRight className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("/about")}
                    className="rounded-lg border border-zinc-200 px-5 py-2.5 text-sm font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                  >
                    About us
                  </button>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border border-zinc-100 shadow-sm">
                <img
                  src={HERO_IMAGE}
                  alt="Two people walking in lifestyle sneakers"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </section>

            {/* Featured products */}
            <section className="py-6">
              <div className="mb-5 flex items-end justify-between">
                <div>
                  <h2 className="text-xl font-bold text-zinc-900">Featured Products</h2>
                  <p className="mt-1 text-sm text-zinc-500">Most popular picks this week</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("/products")}
                  className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  View all →
                </button>
              </div>
              <div className="demo-products-grid grid grid-cols-1 gap-4">
                {PRODUCTS.slice(0, 3).map((p) => (
                  <ProductCard key={p.id} product={p} onOpen={onNavigate} />
                ))}
              </div>
            </section>

            {/* Benefits */}
            <section className="demo-benefits mt-8 grid grid-cols-1 gap-3">
              {[
                [<Truck key="t" className="size-4" />, "Free standard shipping", "On orders over $75"],
                [<RotateCcw key="r" className="size-4" />, "30-day easy returns", "Hassle-free guarantee"],
                [
                  <ShieldCheck key="s" className="size-4" />,
                  "12-month warranty",
                  "Across all footwear styles",
                ],
              ].map(([icon, title, sub], i) => (
                <div key={i} className="flex items-start gap-3 rounded-xl bg-zinc-50 p-4">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-700">
                    {icon}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{title}</p>
                    <p className="text-xs text-zinc-500">{sub}</p>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}

        {route === "/products" && (
          <section className="py-8">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">All Footwear</h1>
            <p className="mt-1 text-sm text-zinc-500">6 signature styles available</p>
            <div className="demo-products-grid mt-6 grid grid-cols-1 gap-4">
              {PRODUCTS.map((p) => (
                <ProductCard key={p.id} product={p} onOpen={onNavigate} />
              ))}
            </div>
          </section>
        )}

        {route.startsWith("/products/") && (
          <section className="py-8">
            <nav className="mb-4 text-sm text-zinc-500" aria-label="Breadcrumb">
              <button type="button" onClick={() => onNavigate("/products")} className="hover:text-indigo-600">
                Products
              </button>
              <span className="mx-1.5">/</span>
              <span className="text-zinc-900">{PRODUCT_DETAIL.name}</span>
            </nav>
            <div className="demo-product-detail grid gap-8">
              <div className="overflow-hidden rounded-2xl border border-zinc-100">
                <img
                  src={PRODUCT_DETAIL.image}
                  alt={PRODUCT_DETAIL.name}
                  className="aspect-square w-full object-cover"
                />
              </div>
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
                  {PRODUCT_DETAIL.name}
                </h1>
                <p className="mt-2 text-2xl font-semibold text-indigo-700">{PRODUCT_DETAIL.price}</p>
                <p className="mt-4 leading-relaxed text-zinc-600">
                  Cushioned insole, breathable synthetic upper, engineered for everyday commutes and casual weekend strolls. Available in standard unisex sizing.
                </p>
                <div className="mt-5 flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-700">Size:</span>
                  {["38", "39", "40", "41", "42"].map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="size-9 rounded-lg border border-zinc-200 text-sm font-medium text-zinc-700 transition-colors hover:border-indigo-500 hover:text-indigo-600"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    Add to cart — {PRODUCT_DETAIL.price}
                  </button>
                </div>
                <p className="mt-4 text-xs text-zinc-400">
                  (Demo site: Return policy section pending client review — see feedback #3.)
                </p>
              </div>
            </div>
          </section>
        )}

        {route === "/about" && (
          <section className="py-10">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">About Studio Shoes</h1>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-600">
              <p>
                Studio Shoes is an independent footwear studio crafting high-comfort, durable sneakers designed to outlast fast-fashion trends.
              </p>
              <p>
                We believe a great pair of shoes is the one you naturally reach for every morning — so every silhouette undergoes rigorous real-world wear testing before release.
              </p>
            </div>
            <div className="mt-6 rounded-xl bg-zinc-50 p-5 text-sm text-zinc-600">
              <p className="font-semibold text-zinc-900">Flagship Store</p>
              <p className="mt-1">124 Market Street, Suite 400 · Open daily 9:00 AM – 9:00 PM</p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
});
