import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { EnforcementAction, Review } from '@velvet/api-client';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { activeNotices } from '../enforcement-notice';
import { PathToVerified } from '../path-to-verified';
import { ReportSheet, reportErrorMessage } from '../report-sheet';
import { ReviewPanel } from '../review-panel';
import { RatingSummaryCard } from '../reviews-list';
import { StarInput, Stars, ratingBreakdown } from '../stars';
import { TierBadge, tierLabelOf } from '../tier-badge';
import { branchErrorMessage } from '../../pages/branch-request';

const m = vi.hoisted(() => ({ report: vi.fn(), reviewState: {} as Record<string, unknown>, submit: vi.fn(), progress: {} as Record<string, unknown> }));
vi.mock('@velvet/api-client', async (orig) => ({
  ...(await orig<typeof import('@velvet/api-client')>()),
  useReport: () => ({ mutate: m.report, isPending: false, isSuccess: false, isError: false, reset: vi.fn() }),
  useReviewState: () => m.reviewState,
  useSubmitReview: () => ({ mutate: m.submit, isPending: false, isError: false }),
  useVerificationProgress: () => m.progress,
  useEvaluateVerification: () => ({ mutate: vi.fn(), isPending: false }),
}));

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
const review = (over: Partial<Review> = {}): Review => ({
  id: 'r1',
  direction: 'creator_to_brand',
  applicationId: 'a1',
  campaign: { id: 'c1', title: 'Glow' },
  scores: {},
  overall: 4.67,
  text: 'Paid fast',
  revealed: true,
  reviewer: { name: 'Riya' },
  createdAt: '2026-10-01',
  ...over,
});

describe('stars and ratings', () => {
  it('labels the average and breaks down counts', () => {
    render(<Stars value={4.5} />);
    expect(screen.getByRole('img', { name: '4.5 out of 5' })).toBeInTheDocument();
    expect(ratingBreakdown([5, 4.6, 4, 2.2])).toEqual([
      { star: 5, count: 2, pct: 50 },
      { star: 4, count: 1, pct: 25 },
      { star: 3, count: 0, pct: 0 },
      { star: 2, count: 1, pct: 25 },
      { star: 1, count: 0, pct: 0 },
    ]);
  });

  it('picks a star with a pop animation', () => {
    const onChange = vi.fn();
    const { rerender } = render(<StarInput label="Paid on time" value={0} onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    expect(onChange).toHaveBeenCalledWith(4);
    rerender(<StarInput label="Paid on time" value={4} onChange={onChange} />);
    expect(screen.getByRole('radio', { name: '4 stars' })).toHaveAttribute('aria-checked', 'true');
    expect(document.querySelectorAll('.pop-in')).toHaveLength(4);
  });

  it('renders the summary card', () => {
    render(<RatingSummaryCard rating={{ average: 4.3, count: 12 }} reviews={[review()]} />);
    expect(screen.getByText('4.3')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Star breakdown' }).children).toHaveLength(5);
  });
});

describe('badges', () => {
  it('shows tier badges for brands and creators', () => {
    render(
      <>
        <TierBadge tier="top_brand" />
        <TierBadge tier="pro" />
        <TierBadge tier={null} />
      </>,
    );
    expect(screen.getByText('Top Brand')).toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(tierLabelOf('trusted')).toBe('Trusted');
    expect(tierLabelOf('nope')).toBeNull();
  });

  it('renders the path to verified checklist', () => {
    m.progress = {
      isPending: false,
      isError: false,
      data: {
        subjectType: 'brand',
        subjectId: 'b1',
        currentTier: 'verified',
        nextTier: 'trusted',
        tiers: [
          {
            tier: 'trusted',
            eligible: false,
            criteria: [
              { key: 'cc', label: 'Completed campaigns', required: 5, actual: 3, met: false },
              { key: 'kyc', label: 'KYC or GST verified', required: true, actual: true, met: true },
            ],
          },
        ],
      },
    };
    wrap(<PathToVerified side="brand" />);
    expect(screen.getByText('Path to Trusted')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByRole('list', { name: 'Checklist' })).toHaveTextContent('3 / 5');
  });
});

describe('report sheet', () => {
  it('requires a reason and sends the report', () => {
    wrap(<ReportSheet open onOpenChange={() => undefined} targetType="page" targetId="p1" targetName="Kaya" />);
    const send = screen.getByRole('button', { name: /Send report/ });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Non-payment' }));
    fireEvent.click(send);
    expect(m.report).toHaveBeenCalledWith({ targetType: 'page', targetId: 'p1', reason: 'non_payment', details: undefined });
  });

  it('maps report and branch errors', async () => {
    const { ApiError } = await import('@velvet/api-client');
    expect(reportErrorMessage(new ApiError(409, 'ALREADY_REPORTED', 'x'))).toMatch(/already reported/);
    expect(reportErrorMessage(new ApiError(429, 'RATE_LIMITED', 'x'))).toMatch(/tomorrow/);
    expect(branchErrorMessage(new ApiError(409, 'REQUEST_PENDING', 'x'))).toMatch(/already waiting/);
  });
});

describe('two-way rating', () => {
  it('collects all three scores before submitting', () => {
    m.reviewState = { isPending: false, isError: false, data: { eligible: true } };
    wrap(<ReviewPanel side="creator" applicationId="a1" counterpart="Kaya" />);
    const submit = screen.getByRole('button', { name: /Submit rating/ });
    expect(submit).toBeDisabled();
    for (const g of ['Paid on time', 'Communication', 'Clear brief']) {
      fireEvent.click(screen.getByRole('radiogroup', { name: g }).querySelectorAll('button')[4]!);
    }
    fireEvent.click(submit);
    expect(m.submit).toHaveBeenCalledWith(
      { applicationId: 'a1', body: { paymentTimeliness: 5, communication: 5, briefClarity: 5, text: undefined } },
      expect.anything(),
    );
  });

  it('shows the double-blind waiting state', () => {
    m.reviewState = { isPending: false, isError: false, data: { eligible: true, mine: review() } };
    wrap(<ReviewPanel side="creator" applicationId="a1" counterpart="Kaya" />);
    expect(screen.getByText(/Waiting for the other side/)).toBeInTheDocument();
  });

  it('reveals both reviews once the other side rates', () => {
    m.reviewState = { isPending: false, isError: false, data: { eligible: true, mine: review(), theirs: review({ id: 'r2', text: 'Great creator' }) } };
    wrap(<ReviewPanel side="creator" applicationId="a1" counterpart="Kaya" />);
    expect(screen.getByText('Great creator')).toBeInTheDocument();
  });

  it('hides itself when not eligible', () => {
    m.reviewState = { isPending: false, isError: false, data: { eligible: false } };
    const { container } = wrap(<ReviewPanel side="brand" applicationId="a1" counterpart="Riya" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('enforcement notices', () => {
  it('keeps only applied suspensions and terminations', () => {
    const a = (status: EnforcementAction['status'], action: EnforcementAction['action']) => ({ id: status + action, status, action }) as EnforcementAction;
    expect(activeNotices([a('applied', 'suspend'), a('pending_approval', 'terminate'), a('applied', 'reinstate')]).map((x) => x.id)).toEqual(['appliedsuspend']);
  });
});
