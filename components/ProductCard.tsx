"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Heart, Loader2, ShoppingBag } from "lucide-react";
import ProjectDataInterface from "@/types/ItemDetails";
import Link from "next/link";
import Stars from "@/components/Utility/Stars";
import { useWishlist } from "@/components/Wishlist/WishlistProvider";
import {
  addVariantToCart,
  getSizeOptions,
  isVariantInStock,
  triggerAddClickSound,
} from "@/lib/cart-actions";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface ProductCardProps {
  product: ProjectDataInterface;
  priority?: boolean;
  avgRating?: number;
  reviewCount?: number;
}

// 999 -> "999", 1000 -> "1k", 1250 -> "1.2k", 12000 -> "12k"
function formatCount(n: number) {
  if (n < 1000) return String(n);
  const k = Math.floor(n / 100) / 10; // truncate to one decimal, never round up
  return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
}

export default function ProductCard({
  product,
  priority = false,
  avgRating = 0,
  reviewCount = 0,
}: ProductCardProps) {
  const {
    prod_id,
    prod_name,
    prod_images,
    prod_preview_image,
    created_at,
    product_variants,
    prod_category,
  } = product;

  const [activeIndex, setActiveIndex] = useState(0);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const { isWishlisted, toggleWishlist } = useWishlist();
  const liked = isWishlisted(prod_id);

  const sizeOptions = useMemo(
    () => getSizeOptions(product_variants),
    [product_variants]
  );

  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    () =>
      sizeOptions.find((v) => isVariantInStock(v))?.variant_id ??
      sizeOptions[0]?.variant_id
  );

  useEffect(() => {
    const id = requestAnimationFrame(() => setNowMs(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const createdAtMs = created_at ? Date.parse(created_at) : NaN;
  const isNew =
    nowMs !== null &&
    !Number.isNaN(createdAtMs) &&
    nowMs - createdAtMs <= SEVEN_DAYS_MS;

  const images = prod_images?.length ? prod_images : ["/placeholder.png"];
  const previewImage = prod_preview_image?.trim() || images[0];
  const hasMultipleImages = images.length > 1;

  const goPrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const goNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(prod_id);
  };

  const selectedVariant =
    sizeOptions.find((v) => v.variant_id === selectedVariantId) ?? sizeOptions[0];
  const selectedInStock = isVariantInStock(selectedVariant);

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedVariant || !selectedInStock || isAddingToCart) return;

    triggerAddClickSound();
    setIsAddingToCart(true);
    try {
      await addVariantToCart({
        prodId: prod_id,
        prodName: prod_name,
        variant: selectedVariant,
        quantity: 1,
      });
    } finally {
      setIsAddingToCart(false);
    }
  };

  const price = selectedVariant ? Number(selectedVariant.prod_price) : null;
  const comparePrice = selectedVariant ? Number(selectedVariant.compare_at_price) : null;
  const hasDiscount = comparePrice !== null && price !== null && comparePrice > price;

  const productHref = `/product/${product.prod_slug}`;

  return (
    <div className="@container group flex w-full flex-col overflow-hidden border-2 border-border bg-card shadow-[4px_4px_0_0_var(--border)] transition-transform duration-300 ease-out hover:-translate-y-1.5">
      {/* Image frame: Locks to 5/6 aspect ratio */}
      <div className="p-1.5 pb-1 @[230px]:p-2.5 @[230px]:pb-1.5 @[280px]:p-3 @[280px]:pb-2">
        <div className="relative aspect-[5/6] w-full overflow-hidden border-2 border-border/20 bg-muted">
          {isNew && (
            <span className="pointer-events-none absolute left-1.5 top-1.5 z-10 border-2 border-border bg-accent px-1.5 py-0.5 font-mono text-[9px] font-black uppercase leading-none tracking-wider text-foreground shadow-[1px_1px_0_0_var(--border)] sm:left-2 sm:top-2 sm:px-2 sm:py-0.5 sm:text-[10px] @[230px]:px-2.5 @[230px]:py-1 @[230px]:text-xs">
              New
            </span>
          )}

          {/* Wishlist button */}
          <button
            type="button"
            onClick={handleWishlist}
            aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}
            aria-pressed={liked}
            className="absolute right-2 top-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center border-2 border-border bg-background text-foreground shadow-[1px_1px_0_0_var(--border)] transition-transform duration-150 hover:scale-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none sm:h-8 sm:w-8"
          >
            <Heart
              className={`h-3.5 w-3.5 transition-colors sm:h-4 sm:w-4 ${
                liked ? "fill-red-500 text-red-500" : "text-foreground"
              }`}
              strokeWidth={2.5}
            />
          </button>

          <Link href={productHref} className="block h-full w-full">
            <Image
              src={previewImage}
              alt={`${prod_name} - preview`}
              fill
              priority={priority}
              fetchPriority={priority ? "high" : "auto"}
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-110"
              sizes="(max-width: 640px) 160px, (max-width: 768px) 200px, (max-width: 1024px) 240px, 280px"
            />
          </Link>

          {/* {hasMultipleImages && (
            <>
              <button
                onClick={goPrev}
                aria-label="Previous image"
                className="absolute left-1 top-1/2 z-10 -translate-y-1/2 border-2 border-border bg-card p-1 opacity-70 transition-opacity duration-200 hover:bg-muted sm:opacity-0 sm:group-hover:opacity-100"
              >
                <ChevronLeft size={14} className="text-foreground" />
              </button>

              <button
                onClick={goNext}
                aria-label="Next image"
                className="absolute right-1 top-1/2 z-10 -translate-y-1/2 border-2 border-border bg-card p-1 opacity-70 transition-opacity duration-200 hover:bg-muted sm:opacity-0 sm:group-hover:opacity-100"
              >
                <ChevronRight size={14} className="text-foreground" />
              </button>

              <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 gap-1">
                {images.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-1.5 border border-border transition-colors ${
                      i === activeIndex ? "bg-primary" : "bg-card/70"
                    }`}
                  />
                ))}
              </div>
            </>
          )} */}
        </div>
      </div>

      {/* Bottom block: Title + Price, Sizes + Strikethrough Price, and Add to Cart */}
      <div className="flex flex-1 flex-col justify-between gap-2 border-t-2 border-border/15 px-2 py-2 @[230px]:gap-2.5 @[230px]:px-3 @[230px]:py-2.5 @[280px]:gap-3 @[280px]:px-4 @[280px]:py-3">
        {/* Row 1: name (left) + current price (right) */}
        <Link href={productHref} className="flex items-baseline justify-between gap-1.5 @[230px]:gap-3 @[280px]:gap-4">
          <div className="flex min-w-0 flex-1 flex-col items-start justify-between gap-1">
            <h3
              title={prod_name}
              className="w-full truncate text-[11px] font-black uppercase leading-tight text-foreground sm:text-[clamp(12px,5.8cqi,18px)]"
            >
              {prod_name}
            </h3>

            {/* <p
              title={prod_category}
              className="w-full truncate text-[clamp(9px,3.6cqi,12px)] font-bold uppercase tracking-wide text-muted-foreground"
            >
              {prod_category}
            </p> */}

            {/* {reviewCount > 0 ? (
              <div className="flex items-center gap-1.5">
                <Stars rating={avgRating} size={14} />
                <span className="text-[clamp(9px,3.6cqi,12px)] font-bold text-muted-foreground">
                  ({formatCount(reviewCount)})
                </span>
              </div>
            ) : (
              <span className="text-[clamp(9px,3.6cqi,12px)] font-bold uppercase tracking-wide text-muted-foreground">
                No ratings yet
              </span>
            )} */}
          </div>

          {price !== null && (
            <span className="flex-shrink-0 whitespace-nowrap text-sm font-black leading-none text-foreground @[220px]:text-base @[270px]:text-lg">
              ₹{price.toLocaleString()}
            </span>
          )}
        </Link>

        {/* Row 2: Available sizes (left) + strikethrough price (right) */}
        {(sizeOptions.length > 0 || hasDiscount) && (
          <div className="flex items-center justify-between gap-1.5 @[230px]:gap-2">
            {sizeOptions.length > 0 && (
              <div
                role="radiogroup"
                aria-label={`Select size for ${prod_name}`}
                className="flex min-w-0 flex-wrap items-center gap-1 @[230px]:gap-1.5"
              >
                {sizeOptions.map((variant) => {
                  const isSelected = variant.variant_id === selectedVariant?.variant_id;
                  const inStock = isVariantInStock(variant);
                  return (
                    <button
                      key={variant.variant_id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={!inStock}
                      onClick={() => {
                        triggerAddClickSound();
                        setSelectedVariantId(variant.variant_id);
                      }}
                      className={`cursor-pointer border border-border px-1.5 py-0.5 font-mono text-[10px] font-black uppercase leading-tight transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 @[230px]:border-2 @[230px]:px-2 @[230px]:py-1 @[230px]:text-[11px] ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {variant.prod_size}
                    </button>
                  );
                })}
              </div>
            )}

            {hasDiscount && (
              <span className="ml-auto flex-shrink-0 whitespace-nowrap text-[11px] font-bold leading-none text-muted-foreground line-through @[220px]:text-xs @[270px]:text-sm">
                ₹{comparePrice!.toLocaleString()}
              </span>
            )}
          </div>
        )}

        {/* Row 3: Add to Cart */}
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={!selectedVariant || !selectedInStock || isAddingToCart}
          className="mt-auto flex w-full cursor-pointer items-center justify-center gap-1.5 border-2 border-border bg-accent px-2 py-1.5 font-mono text-[10px] font-black uppercase tracking-wider text-foreground shadow-[2px_2px_0_0_var(--border)] transition-[transform,box-shadow,background-color] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0_0_var(--border)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:hover:translate-x-0 disabled:hover:translate-y-0 @[230px]:py-2 @[230px]:text-[11px] @[270px]:text-xs"
        >
          {isAddingToCart ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin @[230px]:h-3.5 @[230px]:w-3.5" />
              <span>Adding...</span>
            </>
          ) : !selectedVariant || !selectedInStock ? (
            <span>Out of Stock</span>
          ) : (
            <>
              <ShoppingBag
                className="h-3 w-3 @[230px]:h-3.5 @[230px]:w-3.5"
                strokeWidth={2.5}
              />
              <span>Add to Cart</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}