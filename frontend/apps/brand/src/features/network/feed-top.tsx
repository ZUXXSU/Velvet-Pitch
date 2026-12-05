'use client';

import { StoriesStrip } from './stories-strip';
import { SuggestedForYou } from './trending-section';

export function NetworkFeedTop() {
  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 space-y-4">
      <StoriesStrip />
      <SuggestedForYou />
    </div>
  );
}
