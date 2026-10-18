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

const PRODUCT_DETAIL = PRODUCTS[1]; /* Urban Walker làm trang chi tiết mẫu */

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
        aria-label={`Xem ${product.name}`}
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
            Thêm vào giỏ
          </button>
        </div>
      </div>
    </article>
  );
}

export default memo(function DemoSite({ route, onNavigate, headline, canEditText, onHeadlineChange }: DemoSiteProps) {
  return (
    <div className="demo-site min-h-full bg-white" data-demo-route={route}>
      {/* Thanh điều hướng của website demo */}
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
          <nav className="flex items-center gap-1 text-sm" aria-label="Điều hướng website demo">
            {(
              [
                ["Trang chủ", "/"],
                ["Sản phẩm", "/products"],
                ["Giới thiệu", "/about"],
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
            Giỏ hàng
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
                  Bộ sưu tập Thu — Đông 2026
                </p>
                <EditableHeadline value={headline} enabled={canEditText} onKeep={onHeadlineChange} />
                <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-600">
                  Sneakers êm chân, bền màu, thiết kế tối giản cho mọi ngày dài của bạn.
                </p>
                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate("/products")}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    Mua ngay <ArrowRight className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("/about")}
                    className="rounded-lg border border-zinc-200 px-5 py-2.5 text-sm font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                  >
                    Giới thiệu
                  </button>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border border-zinc-100 shadow-sm">
                <img
                  src={HERO_IMAGE}
                  alt="Hai người mang sneakers qua vạch đường"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </section>

            {/* Sản phẩm nổi bật */}
            <section className="py-6">
              <div className="mb-5 flex items-end justify-between">
                <div>
                  <h2 className="text-xl font-bold text-zinc-900">Sản phẩm nổi bật</h2>
                  <p className="mt-1 text-sm text-zinc-500">Được yêu thích nhất tuần này</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("/products")}
                  className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Xem tất cả →
                </button>
              </div>
              <div className="demo-products-grid grid grid-cols-1 gap-4">
                {PRODUCTS.slice(0, 3).map((p) => (
                  <ProductCard key={p.id} product={p} onOpen={onNavigate} />
                ))}
              </div>
            </section>

            {/* Cam kết */}
            <section className="demo-benefits mt-8 grid grid-cols-1 gap-3">
              {[
                [<Truck key="t" className="size-4" />, "Miễn phí giao hàng", "Đơn từ 1.000.000đ"],
                [<RotateCcw key="r" className="size-4" />, "Đổi trả 30 ngày", "Hỗ trợ toàn quốc"],
                [
                  <ShieldCheck key="s" className="size-4" />,
                  "Bảo hành 12 tháng",
                  "Với mọi dòng sản phẩm",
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
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Tất cả sản phẩm</h1>
            <p className="mt-1 text-sm text-zinc-500">6 mẫu sneakers đang bán</p>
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
                Sản phẩm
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
                  Đế giày êm, upper da tổng hợp thoáng khí, phù hợp đi lại hằng ngày và dạo phố
                  cuối tuần. Có đủ size 36–43.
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
                    Thêm vào giỏ — {PRODUCT_DETAIL.price}
                  </button>
                </div>
                <p className="mt-4 text-xs text-zinc-400">
                  (Mẫu demo chưa có mục “Chính sách đổi trả” — xem góp ý #07.)
                </p>
              </div>
            </div>
          </section>
        )}

        {route === "/about" && (
          <section className="py-10">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Giới thiệu Studio Shoes</h1>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-600">
              <p>
                Studio Shoes là cửa hàng sneakers nhỏ tại Hà Nội, chọn từng mẫu theo độ êm và độ bền
                thay vì chạy theo xu hướng ngắn hạn.
              </p>
              <p>
                Chúng mình tin rằng một đôi giày tốt là đôi giày bạn muốn mang mỗi ngày — vì vậy
                mọi mẫu đều được thử đi tối thiểu hai tuần trước khi lên sàn.
              </p>
            </div>
            <div className="mt-6 rounded-xl bg-zinc-50 p-5 text-sm text-zinc-600">
              <p className="font-semibold text-zinc-900">Cửa hàng</p>
              <p className="mt-1">Số 12 phố Giày, Ba Đình, Hà Nội · Mở cửa 9:00–21:00</p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
});
