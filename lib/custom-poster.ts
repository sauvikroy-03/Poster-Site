import type { Json } from "@/types/supabase";

export type CustomOrientation = "vertical" | "horizontal";
export type CustomSizeId = string;
export type CustomSource = "upload" | "pinterest";

export interface CustomFit {
  zoom: number;
  x: number;
  y: number;
  turns: number;
  flip: boolean;
}

export interface CustomPosterConfig {
  type: "custom_poster";
  size_id: CustomSizeId;
  size_label: string;
  orientation: CustomOrientation;
  split: boolean;
  split_pieces: number;
  split_lines: "vertical" | "horizontal" | null;
  material: string;
  fit: CustomFit;
  source: CustomSource;
  preview_url: string;
  original_url: string;
  panel_urls?: string[];
  original_width: number;
  original_height: number;
}

export interface CustomPosterTier {
  id?: string;
  size_id: string;
  label: string;
  width_mm: number;
  height_mm: number;
  single_price: number;
  split_ok: boolean;
  split_price: number | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface CustomPosterPriceTier {
  single: number;
  split: number | null;
  split_ok: boolean;
}

export type CustomPosterPriceMap = Record<string, CustomPosterPriceTier>;

export const DEFAULT_CUSTOM_MATERIAL = "300 GSM Matte Paper";

export function buildCustomPosterPriceMap(
  tiers: readonly CustomPosterTier[]
): CustomPosterPriceMap {
  const map: CustomPosterPriceMap = {};
  for (const t of tiers) {
    const key = t.size_id.trim().toLowerCase();
    if (!key) continue;
    map[key] = {
      single: Number(t.single_price) || 0,
      split: t.split_price !== null && t.split_price !== undefined ? Number(t.split_price) : null,
      split_ok: Boolean(t.split_ok),
    };
  }
  return map;
}

export function getCustomPosterPrice(params: {
  sizeId: CustomSizeId;
  split: boolean;
  material?: string | null;
  priceMap?: CustomPosterPriceMap | null;
}): number {
  const key = params.sizeId?.trim().toLowerCase();
  if (!key || !params.priceMap) return 0;

  const tier = params.priceMap[key];
  if (!tier) return 0;

  if (params.split) {
    if (!tier.split_ok || tier.split === null || !Number.isFinite(tier.split)) {
      return 0;
    }
    return Number(tier.split) || 0;
  }

  return Number(tier.single) || 0;
}

export function formatCustomPosterName(cfg: CustomPosterConfig): string {
  const orientLabel = cfg.orientation === "vertical" ? "Vertical" : "Landscape";
  const splitLabel = cfg.split ? ` · ${cfg.split_pieces}-Panel Split` : "";
  return `Custom Poster (${orientLabel}${splitLabel})`;
}

export function getCustomPosterSku(cfg: CustomPosterConfig): string {
  const sizeCode = cfg.size_label.toUpperCase();
  const orientCode = cfg.orientation === "vertical" ? "VERT" : "HORZ";
  const splitCode = cfg.split ? `SPLIT${cfg.split_pieces}` : "1P";
  return `CUSTOM-${sizeCode}-${orientCode}-${splitCode}`;
}

export function isCustomPosterConfig(val: unknown): val is CustomPosterConfig {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    obj.type === "custom_poster" &&
    typeof obj.size_id === "string" &&
    obj.size_id.trim().length > 0 &&
    (obj.orientation === "vertical" || obj.orientation === "horizontal") &&
    typeof obj.split === "boolean" &&
    typeof obj.material === "string" &&
    typeof obj.original_url === "string"
  );
}

export function toCustomConfigJson(cfg: CustomPosterConfig): Json {
  return cfg as unknown as Json;
}
