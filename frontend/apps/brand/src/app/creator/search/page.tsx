'use client';

import { SearchView } from '@/features/search/search-view';
import { routes } from '@/lib/routes';

export default function CreatorSearchPage() {
  return <SearchView campaignHref={routes.creator.campaign} />;
}
