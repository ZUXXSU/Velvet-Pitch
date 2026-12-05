import type { Session } from '@velvet/api-client';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { otpTarget } from '@/app/(auth)/login/page';
import { RoleChooser, autoDestination, destinations } from '../role-chooser';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

function session(over: Partial<Session> = {}): Session {
  return { user: { id: 'u1', kind: 'creator', name: 'Riya' }, roles: ['creator'], primaryRole: 'creator', brandMemberships: [], permissions: [], ...over };
}
const membership = (id: string, active: boolean) => ({ brandId: id, name: `Brand ${id}`, role: 'owner' as const, status: 'active', active, pages: [] });

describe('unified login routing', () => {
  it('sends creator-only users to the creator area', () => {
    expect(autoDestination(session())).toBe('/creator/');
  });

  it('sends single-brand members to the dashboard', () => {
    expect(autoDestination(session({ roles: ['brand'], primaryRole: 'brand', brandMemberships: [membership('b1', true)] }))).toBe('/dashboard/');
  });

  it('asks users with both roles to choose', () => {
    const s = session({ roles: ['creator', 'brand'], brandMemberships: [membership('b1', true), membership('b2', false)] });
    expect(autoDestination(s)).toBeNull();
    const d = destinations(s);
    expect(d.map((x) => x.key)).toEqual(['creator', 'brand:b1', 'brand:b2']);
    expect(d[2]!.switchTo).toBe(true);
  });

  it('renders the chooser and reports the choice', () => {
    const onChoose = vi.fn();
    const s = session({ roles: ['creator', 'brand'], brandMemberships: [membership('b1', true)] });
    const { container } = render(<RoleChooser options={destinations(s)} onChoose={onChoose} />);
    expect(container.querySelector('.stagger-in')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Brand b1/ }));
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ brandId: 'b1' }));
  });

  it('detects phone vs email OTP targets', () => {
    expect(otpTarget('98765 43210')).toEqual({ channel: 'sms', identifier: '+919876543210' });
    expect(otpTarget('+91 9876543210')).toEqual({ channel: 'sms', identifier: '+919876543210' });
    expect(otpTarget('me@kaya.com')).toEqual({ channel: 'email', identifier: 'me@kaya.com' });
  });
});
