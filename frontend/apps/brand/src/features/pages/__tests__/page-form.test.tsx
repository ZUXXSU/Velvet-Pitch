import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { managedPage } from '@/test-fixtures';
import { PageForm, toPageInput, validatePage } from '../page-form';

vi.mock('@velvet/api-client', async (orig) => ({
  ...(await orig<typeof import('@velvet/api-client')>()),
  useLookups: () => ({ data: { categories: [{ key: 'beauty', label: 'Beauty', emoji: '💄' }] } }),
  useUpload: () => ({ isPending: false, progress: 0, mutateAsync: vi.fn(async () => 'key-1') }),
}));

const blank = { name: '', slug: '', categoryKey: '', bio: '', website: '', instagram: '', youtube: '' };

describe('page form', () => {
  it('validates fields', () => {
    const e = validatePage({ ...blank, name: 'K', slug: 'Bad Slug', website: 'kaya' });
    expect(Object.keys(e).sort()).toEqual(['categoryKey', 'name', 'slug', 'website']);
    expect(validatePage({ ...blank, name: 'Kaya', categoryKey: 'beauty' })).toEqual({});
  });

  it('builds the request body', () => {
    expect(toPageInput({ ...blank, name: ' Kaya ', categoryKey: 'beauty', instagram: '@k' }, { logoKey: 'L' })).toEqual({
      name: 'Kaya',
      slug: undefined,
      categoryKey: 'beauty',
      bio: undefined,
      website: undefined,
      socials: { instagram: '@k' },
      logoKey: 'L',
    });
  });

  it('shows errors and does not submit an invalid form', async () => {
    const onSubmit = vi.fn();
    render(<PageForm submitLabel="Create page" onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: /Create page/ }));
    expect(await screen.findByText('Use 2 to 80 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits an edited page and plays the success burst', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const { container } = render(<PageForm initial={managedPage()} submitLabel="Save changes" onSubmit={onSubmit} />);
    expect(screen.getByLabelText(/Page name/)).toHaveValue('Kaya Glow');
    fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Kaya Glow', categoryKey: 'beauty' })));
    await waitFor(() => expect(container.querySelector('[data-burst], .sparkle-burst, [aria-hidden] svg')).not.toBeNull());
  });

  it('maps SLUG_TAKEN to the handle field', async () => {
    const { ApiError } = await import('@velvet/api-client');
    const onSubmit = vi.fn(async () => {
      throw new ApiError(409, 'SLUG_TAKEN', 'taken');
    });
    render(<PageForm initial={managedPage()} submitLabel="Save" onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(await screen.findByText('That page name is taken')).toBeInTheDocument();
  });
});
