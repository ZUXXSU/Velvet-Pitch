export interface MatchCreator {
  categoryKey: string;
  city: string | null;
  state: string | null;
  followers: number;
  tier: string;
  engagementRate: number;
  ratingAverage: number | null;
  completed: number;
  approved: number;
}

export interface MatchCampaign {
  categoryKey: string | null;
  minFollowers: number | null;
  minEngagement: number | null;
  anyLocation: boolean;
  tiers: string[];
  cities: string[];
  cityStates: string[];
}

export interface MatchReason {
  key: 'category' | 'city' | 'followers' | 'engagement' | 'rating' | 'completion';
  label: string;
  points: number;
  max: number;
  ok: boolean;
}

export interface Match {
  score: number;
  label: 'great' | 'good' | 'fair' | 'low';
  reasons: MatchReason[];
}

const fmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 100) / 10}K` : String(n));
const lc = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

export function scoreMatch(c: MatchCreator, k: MatchCampaign): Match {
  const reasons: MatchReason[] = [];
  if (!k.categoryKey) reasons.push({ key: 'category', label: 'Open to every niche', points: 20, max: 30, ok: true });
  else if (k.categoryKey === c.categoryKey) reasons.push({ key: 'category', label: 'Your niche is exactly what they want', points: 30, max: 30, ok: true });
  else reasons.push({ key: 'category', label: `Looking for ${k.categoryKey} creators`, points: 0, max: 30, ok: false });

  if (k.anyLocation || !k.cities.length) reasons.push({ key: 'city', label: 'Open to every city', points: 15, max: 15, ok: true });
  else if (k.cities.map(lc).includes(lc(c.city))) reasons.push({ key: 'city', label: `${c.city} is a target city`, points: 15, max: 15, ok: true });
  else if (c.state && k.cityStates.map(lc).includes(lc(c.state))) reasons.push({ key: 'city', label: `Same state as a target city (${c.state})`, points: 8, max: 15, ok: true });
  else reasons.push({ key: 'city', label: `Targets ${k.cities.slice(0, 3).join(', ')}`, points: 0, max: 15, ok: false });

  const tierOk = !k.tiers.length || k.tiers.includes(c.tier);
  if (!k.minFollowers) reasons.push({ key: 'followers', label: tierOk ? `${fmt(c.followers)} followers fits` : `Prefers ${k.tiers.join('/')} tier`, points: tierOk ? 20 : 10, max: 20, ok: tierOk });
  else if (c.followers >= k.minFollowers && tierOk) reasons.push({ key: 'followers', label: `${fmt(c.followers)} followers meets the ${fmt(k.minFollowers)} minimum`, points: 20, max: 20, ok: true });
  else if (c.followers >= k.minFollowers * 0.7) reasons.push({ key: 'followers', label: `Close to the ${fmt(k.minFollowers)} follower minimum`, points: 10, max: 20, ok: false });
  else reasons.push({ key: 'followers', label: `Needs ${fmt(k.minFollowers)}+ followers`, points: 0, max: 20, ok: false });

  const er = c.engagementRate;
  if (!k.minEngagement) {
    const p = Math.min(15, Math.round(er * 3));
    reasons.push({ key: 'engagement', label: `${er.toFixed(1)}% engagement`, points: p, max: 15, ok: p >= 8 });
  } else if (er >= k.minEngagement) reasons.push({ key: 'engagement', label: `${er.toFixed(1)}% engagement beats the ${k.minEngagement}% ask`, points: 15, max: 15, ok: true });
  else if (er >= k.minEngagement * 0.7) reasons.push({ key: 'engagement', label: `${er.toFixed(1)}% engagement, close to ${k.minEngagement}%`, points: 8, max: 15, ok: false });
  else reasons.push({ key: 'engagement', label: `Wants ${k.minEngagement}%+ engagement`, points: 0, max: 15, ok: false });

  if (c.ratingAverage == null) reasons.push({ key: 'rating', label: 'No brand ratings yet', points: 6, max: 10, ok: true });
  else {
    const p = Math.round((c.ratingAverage / 5) * 10);
    reasons.push({ key: 'rating', label: `Rated ${c.ratingAverage.toFixed(1)}/5 by brands`, points: p, max: 10, ok: p >= 7 });
  }

  const total = c.approved + c.completed;
  if (!total) reasons.push({ key: 'completion', label: 'First collab — fresh start', points: 6, max: 10, ok: true });
  else {
    const rate = c.completed / total;
    const p = Math.round(rate * 10);
    reasons.push({ key: 'completion', label: `${Math.round(rate * 100)}% of collabs completed`, points: p, max: 10, ok: p >= 7 });
  }

  const score = Math.max(0, Math.min(100, reasons.reduce((a, r) => a + r.points, 0)));
  const label = score >= 85 ? 'great' : score >= 70 ? 'good' : score >= 50 ? 'fair' : 'low';
  return { score, label, reasons };
}
