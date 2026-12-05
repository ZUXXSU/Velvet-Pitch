'use client';

import { useCreatePage } from '@velvet/api-client';
import { PageHeader, toast } from '@velvet/ui';
import { useRouter } from 'next/navigation';
import { PageForm } from '@/features/pages/page-form';
import { useActivePage } from '@/lib/active-page';
import { routes } from '@/lib/routes';

export default function NewPagePage() {
  const router = useRouter();
  const create = useCreatePage();
  const { setActive } = useActivePage();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader align="start" backHref={routes.myPages} title="New page" subtitle="Give creators a home for your brand." />
      <PageForm
        submitLabel="Create page"
        onSubmit={async (body) => {
          const page = await create.mutateAsync(body);
          setActive(page.id);
          toast.success(`${page.name} is live`);
          router.push(routes.editPage(page.id));
        }}
      />
    </div>
  );
}
