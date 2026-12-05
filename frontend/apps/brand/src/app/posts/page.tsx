'use client';

import { isApiError, usePost } from '@velvet/api-client';
import { EmptyState, ErrorState, GradientShell, PageTransition, VelvetLogo } from '@velvet/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, useState } from 'react';
import { PageLoading } from '@/components/app-shell';
import { CommentsSection } from '@/features/social/comments';
import { PostCard, PostCardSkeleton } from '@/features/social/post-card';
import { useIdParam } from '@/lib/use-id-param';
import { routes } from '@/lib/routes';

function View() {
  const id = useIdParam('id');
  const router = useRouter();
  const post = usePost(id);
  const [focus, setFocus] = useState(0);
  if (!id) return <EmptyState image="emptySearch" title="Post not found" description="This link is missing a post id." />;
  if (post.isPending) return <PostCardSkeleton />;
  if (post.isError) {
    return isApiError(post.error) && post.error.status === 404 ? (
      <div className="card-solid fade-up rounded-card-xl">
        <EmptyState image="emptySearch" title="Post not found" description="It may have been removed." />
      </div>
    ) : (
      <ErrorState error={post.error} onRetry={() => void post.refetch()} />
    );
  }
  return (
    <div className="space-y-6">
      <PostCard post={post.data} linkToDetail={false} onComment={() => setFocus((n) => n + 1)} onDeleted={() => router.replace(routes.feed)} />
      <CommentsSection postId={post.data.id} focusKey={focus || undefined} />
    </div>
  );
}

export default function PostPage() {
  return (
    <GradientShell>
      <div className="mx-auto w-full max-w-2xl px-4 pb-16 pt-6 sm:px-5">
        <div className="mb-4 flex items-center justify-between">
          <Link href={routes.home} aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
          <Link href={routes.feed} className="text-label font-semibold text-accent-text">
            Feed
          </Link>
        </div>
        <main id="main">
          <PageTransition>
            <Suspense fallback={<PageLoading />}>
              <View />
            </Suspense>
          </PageTransition>
        </main>
      </div>
    </GradientShell>
  );
}
