import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BranchRequestCard } from '../branch-requests';
import { EnforcementCard, validateEnforcement } from '../enforcement-console';
import { slaLabel, reasonLabel } from '../labels';
import { ReportCard } from '../reports-queue';
import { CandidateCard, parseThresholds } from '../verification-queue';
import { action, branch, candidate, report } from './fixtures';

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('labels', () => {
  it('formats SLA and reasons', () => {
    const now = Date.parse('2026-11-27T00:00:00Z');
    expect(slaLabel('2026-11-27T05:00:00Z', false, now)).toBe('5h left');
    expect(slaLabel('2026-11-29T05:00:00Z', false, now)).toBe('2d 5h left');
    expect(slaLabel('2026-11-26T00:00:00Z', false, now)).toBe('Overdue');
    expect(reasonLabel('non_payment')).toBe('Non-payment');
  });
});

describe('ReportCard', () => {
  it('shows priority, SLA, credibility and actions', () => {
    const onAssign = vi.fn();
    const onResolve = vi.fn();
    render(<ReportCard r={report()} onAssign={onAssign} onResolve={onResolve} />);
    expect(screen.getByText('High priority')).toBeInTheDocument();
    expect(screen.getByTestId('sla')).toHaveTextContent(/h left/);
    expect(screen.getByText(/credibility 60%/)).toBeInTheDocument();
    expect(screen.getByText('3 open on this target')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Assign to me/ }));
    fireEvent.click(screen.getByRole('button', { name: /Resolve/ }));
    expect(onAssign).toHaveBeenCalled();
    expect(onResolve).toHaveBeenCalled();
  });

  it('pulses overdue SLA and hides actions when resolved', () => {
    const { rerender } = render(<ReportCard r={report({ overdue: true })} onAssign={vi.fn()} onResolve={vi.fn()} />);
    expect(screen.getByTestId('sla')).toHaveClass('animate-pulse');
    rerender(<ReportCard r={report({ status: 'resolved', outcome: 'warn' })} onAssign={vi.fn()} onResolve={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Resolve/ })).toBeNull();
  });
});

describe('EnforcementCard', () => {
  it('shows cascade and second-admin approval', () => {
    const onApprove = vi.fn();
    render(<EnforcementCard a={action()} onApprove={onApprove} onCancel={vi.fn()} onAppeal={vi.fn()} approveError="You created this action. A different admin must approve it." />);
    expect(screen.getByLabelText('Cascade')).toHaveTextContent('9');
    expect(screen.getByText('Two-admin')).toBeInTheDocument();
    expect(screen.getByText(/different admin/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve as second admin/ }));
    expect(onApprove).toHaveBeenCalled();
  });

  it('decides open appeals', () => {
    const onAppeal = vi.fn();
    render(
      <EnforcementCard
        a={action({ status: 'applied', appeal: { text: 'We paid everyone', status: 'open', createdAt: new Date().toISOString() } })}
        onApprove={vi.fn()}
        onCancel={vi.fn()}
        onAppeal={onAppeal}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Overturn/ }));
    expect(onAppeal).toHaveBeenCalledWith('overturn');
  });

  it('validates the create form', () => {
    expect(validateEnforcement({ targetId: 'x', reason: 'short' })).toEqual({ targetId: expect.any(String), reason: expect.any(String) });
    expect(validateEnforcement({ targetId: '0b5e0c3c-2b1a-4c8e-9a1e-1d2c3b4a5f60', reason: 'A long enough reason' })).toEqual({});
  });
});

describe('BranchRequestCard', () => {
  it('approves and rejects pending requests', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    wrap(<BranchRequestCard r={branch()} onApprove={onApprove} onReject={onReject} />);
    expect(screen.getByText('We are the Pune franchise')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve/ }));
    fireEvent.click(screen.getByRole('button', { name: /Reject/ }));
    expect(onApprove).toHaveBeenCalled();
    expect(onReject).toHaveBeenCalled();
  });
});

describe('verification', () => {
  it('lists criteria with met state', () => {
    render(<CandidateCard c={candidate()} onApprove={vi.fn()} onReject={vi.fn()} />);
    expect(screen.getByText(/Trusted/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Criteria' }).children).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Confirm tier/ })).toBeInTheDocument();
  });

  it('parses thresholds JSON', () => {
    expect(parseThresholds('{"brand.verified":{"completedCampaigns":1}}').value).toBeDefined();
    expect(parseThresholds('[1]').error).toBeDefined();
    expect(parseThresholds('{oops').error).toBe('That is not valid JSON');
  });
});
