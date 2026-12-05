import { images } from '../images';

const imageMap = images as unknown as Record<string, string>;

export function categoryCover(category?: string | null): string {
  if (category) {
    const key = `coverCategory${category.charAt(0).toUpperCase()}${category.slice(1).toLowerCase()}`;
    const hit = imageMap[key];
    if (hit) return hit;
  }
  return imageMap.coverCategoryLifestyle ?? imageMap.emptyCampaigns ?? '';
}

const brandCategories = new Set(['automotive', 'beauty', 'education', 'fashion', 'finance', 'fitness', 'food', 'gaming', 'lifestyle', 'parenting', 'tech', 'travel']);

export function brandCategoryImage(category?: string | null): string {
  const c = (category ?? '').trim().toLowerCase();
  return `/images/defaults/brands/brand_${brandCategories.has(c) ? c : 'default'}.png`;
}

export const defaultImages = {
  creatorAvatar: () => imageMap.avatarCreatorDefault ?? '',
  brandLogo: () => imageMap.avatarBrandDefault ?? '',
  brandCategory: (category?: string | null) => brandCategoryImage(category),
  creatorCover: () => imageMap.coverCreatorDefault ?? '',
};

export type EmptyImageKey =
  | 'emptyCampaigns'
  | 'emptyApplications'
  | 'emptyApplicants'
  | 'emptyNotifications'
  | 'emptyPayouts'
  | 'emptyInvoices'
  | 'emptyPortfolio'
  | 'emptySearch'
  | 'errorGeneric'
  | 'offline';

export function emptyImage(key: EmptyImageKey): string {
  return imageMap[key] ?? imageMap.emptySearch ?? '';
}
