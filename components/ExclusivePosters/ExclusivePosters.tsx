import Link from "next/link";
import { ArrowRight, Crown } from "lucide-react";
import type ProjectDataInterface from "@/types/ItemDetails";
import ProductCard from "@/components/ProductCard";
import { getProductRatings } from "@/lib/product-ratings";

interface ExclusivePostersProps {
  products?: ProjectDataInterface[];
}

// Column top drop offsets & proportional frame scales to mimic a curated salon gallery wall
const COLUMN_OFFSETS = [
  "pt-0",
  "pt-8 sm:pt-12 lg:pt-14",
  "pt-2 sm:pt-4 lg:pt-5",
  "pt-10 sm:pt-14 lg:pt-20",
] as const;

const SLOT_SCALES = [
  "w-full max-w-[90%] mr-auto",
  "w-full max-w-full",
  "w-full max-w-[84%] ml-auto",
  "w-full max-w-[94%] mx-auto",
  "w-full max-w-[86%] ml-auto",
  "w-full max-w-[92%] mr-auto",
] as const;

const SMALL_SET_FRAMES = [
  "w-[44%] max-w-[260px] md:mt-8",
  "w-[48%] max-w-[320px] mt-6 md:mt-0",
  "w-[42%] max-w-[245px] md:mt-14",
] as const;

export default async function ExclusivePosters({
  products = [],
}: ExclusivePostersProps) {
  const exclusive = products.filter((p) => Boolean(p.is_premium));
  if (exclusive.length === 0) return null;

  const ratings = await getProductRatings(exclusive.map((p) => p.prod_id));

  // Distribute into 4 salon columns when 4+ exclusive posters exist
  const columns: Array<Array<{ product: ProjectDataInterface; slotIndex: number }>> = [
    [],
    [],
    [],
    [],
  ];
  exclusive.forEach((product, idx) => {
    columns[idx % 4].push({ product, slotIndex: idx });
  });

  return (
    <section
      className="w-full border-b-2 border-border bg-accent"
      style={{
        backgroundImage:
          "radial-gradient(color-mix(in oklch, var(--border) 24%, transparent) 1px, transparent 1px)",
        backgroundSize: "18px 18px",
      }}
    >
      <div className="mx-auto max-w-[1400px] px-6 py-16 sm:px-12 lg:py-20">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <div className="mb-4 inline-flex items-center gap-1.5 border-2 border-border bg-card px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-foreground shadow-[2px_2px_0_0_var(--border)]">
              <Crown className="h-3.5 w-3.5 fill-accent text-foreground" />
              <span>Collector Editions</span>
            </div>
            <h2 className="mb-4 text-4xl font-black uppercase leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-[56px]">
              Exclusive Posters
            </h2>
            <p className="max-w-[520px] text-base leading-relaxed text-foreground/80 sm:text-lg">
              Premium gallery-grade prints curated to anchor your wall.
            </p>
          </div>

          <Link
            href="/categories"
            prefetch={true}
            className="group inline-flex items-center gap-2 border-2 border-border bg-card px-4 py-2.5 text-[13px] font-black uppercase tracking-[0.1em] text-foreground shadow-[3px_3px_0_0_var(--border)] transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:bg-muted active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0_0_var(--border)]"
          >
            Explore All
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Gallery wall hanging */}
        {exclusive.length < 4 ? (
          <div className="mt-10 flex flex-wrap items-start justify-center gap-4 sm:gap-7 lg:mt-12 lg:gap-10">
            {exclusive.map((product, idx) => (
              <div
                key={product.prod_id}
                className={SMALL_SET_FRAMES[idx % SMALL_SET_FRAMES.length]}
              >
                <ProductCard
                  product={product}
                  avgRating={ratings[product.prod_id]?.avgRating}
                  reviewCount={ratings[product.prod_id]?.reviewCount}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-2 items-start gap-4 sm:gap-6 lg:mt-12 lg:grid-cols-4 lg:gap-8">
            {columns.map((col, colIdx) => (
              <div
                key={colIdx}
                className={`flex flex-col gap-6 sm:gap-8 ${COLUMN_OFFSETS[colIdx]}`}
              >
                {col.map(({ product, slotIndex }) => (
                  <div
                    key={product.prod_id}
                    className={SLOT_SCALES[(slotIndex + colIdx) % SLOT_SCALES.length]}
                  >
                    <ProductCard
                      product={product}
                      avgRating={ratings[product.prod_id]?.avgRating}
                      reviewCount={ratings[product.prod_id]?.reviewCount}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
