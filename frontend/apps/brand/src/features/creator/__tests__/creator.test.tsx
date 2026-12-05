import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Application, Campaign } from '@velvet/api-client';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { aggregateReach, monthLabel } from '../analytics';
import { stepIndex } from '../application-view';
import { ApplySheet, applyErrorMessage } from '../apply-sheet';

const apply = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('@velvet/api-client', async (orig) => ({
  ...(await orig<typeof import('@velvet/api-client')>()),
  useApply: () => {
    const [state, setState] = (globalThis as unknown as { __s: [Record<string, unknown>, (v: Record<string, unknown>) => void] }).__s;
    return {
      ...state,
      reset: vi.fn(),
      mutate: (vars: unknown, opts: { onSuccess: (r: unknown) => void }) => {
        apply.fn(vars);
        const r = { application: { id: 'a9' }, creditsCharged: 1, balanceAfter: 3 };
        setState({ isSuccess: true });
        opts.onSuccess(r);
      },
    };
  },
}));

import { useState } from 'react';
function Harness({ children }: { children: ReactNode }) {
  const s = useState<Record<string, unknown>>({});
  (globalThis as unknown as { __s: unknown }).__s = s;
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

const campaign = { id: 'c1', title: 'Glow launch', creditCost: 1 } as Campaign;
const app = (status: Application['status'], metrics?: Application['metrics']) =>
  ({ id: status, status, campaign: { id: 'c', title: 'A very long campaign title here', brand: { name: 'Kaya' } }, metrics }) as unknown as Application;

describe('creator area', () => {
  it('maps apply errors to friendly copy', async () => {
    const { ApiError } = await import('@velvet/api-client');
    expect(applyErrorMessage(new ApiError(402, 'INSUFFICIENT_CREDITS', 'x'))).toMatch(/out of application credits/);
    expect(applyErrorMessage(new ApiError(409, 'ALREADY_APPLIED', 'x'))).toMatch(/already applied/);
  });

  it('applies and shows the animated success state', async () => {
    render(
      <Harness>
        <ApplySheet campaign={campaign} open onOpenChange={() => undefined} />
      </Harness>,
    );
    fireEvent.change(screen.getByLabelText(/Note to the brand/), { target: { value: 'Love it' } });
    fireEvent.click(screen.getByRole('button', { name: /Send application/ }));
    expect(apply.fn).toHaveBeenCalledWith({ id: 'c1', note: 'Love it' });
    await waitFor(() => expect(screen.getByText(/You're in the running/)).toBeInTheDocument());
    expect(screen.getByText(/3 left this month/)).toBeInTheDocument();
    expect(document.querySelector('.pop-in')).not.toBeNull();
  });

  it('places application statuses on the progress track', () => {
    expect(stepIndex('applied')).toBe(0);
    expect(stepIndex('under_review')).toBe(0);
    expect(stepIndex('live')).toBe(3);
    expect(stepIndex('completed')).toBe(4);
  });

  it('aggregates reach and engagement', () => {
    const r = aggregateReach([
      app('live', { views: 1000, likes: 50, comments: 10, engagementRate: 6, capturedAt: '' }),
      app('completed', { views: 500, likes: 20, comments: 5, reach: 800, engagementRate: 4, capturedAt: '' }),
      app('applied'),
    ]);
    expect(r.totalViews).toBe(1500);
    expect(r.totalReach).toBe(1800);
    expect(r.totalEngagements).toBe(85);
    expect(r.avgEngagementRate).toBe(5);
    expect(r.perCampaign).toHaveLength(2);
    expect(r.perCampaign[0]!.name.endsWith('…')).toBe(true);
    expect(monthLabel('2026-03')).toBe('Mar');
  });
});
