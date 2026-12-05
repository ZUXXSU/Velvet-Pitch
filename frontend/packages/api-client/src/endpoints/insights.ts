import { http } from '../http';
import type { ListResponse, Review } from '../types';

export type AiBriefGoal = 'awareness' | 'sales' | 'app_installs' | 'launch' | 'ugc';
export type AiBriefTone = 'fun' | 'premium' | 'informative' | 'emotional';
export interface AiBriefInput {
  product: string;
  goal: AiBriefGoal;
  category?: string;
  budgetPaise?: number;
  tone: AiBriefTone;
}
export interface AiBrief {
  title: string;
  guidelines: string;
  deliverables: string;
  contentType: string;
  suggestedSlots: number;
  category: string;
}
export interface CompetitorInsights {
  category: string;
  windowDays: number;
  campaigns: number;
  medianBudgetPaise: number;
  avgApplicantsPerCampaign: number;
  contentMix: { contentType: string; sharePct: number }[];
  topBrands: { name: string; campaigns: number; avgBudgetPaise: number; applicants: number }[];
}
export type AdminReview = Review & { brandId: string; creatorId: string; removedAt?: string; hiddenAt?: string };

export const aiApi = {
  brief: (body: AiBriefInput) => http.post<AiBrief>('/ai/brief', body),
  competitors: (category?: string) => http.get<CompetitorInsights>('/insights/competitors', { category }),
};

export const adminReviewsApi = {
  list: (q: { flagged?: 'reciprocal'; removed?: boolean; page?: number; pageSize?: number } = {}) => http.get<ListResponse<AdminReview>>('/admin/reviews', { ...q }),
};
