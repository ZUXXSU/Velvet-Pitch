import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountUp, parseCountable } from '../count-up';
import { pressIn, pressOut } from '../press';
import { SparkleBurst } from '../sparkle-burst';
import { StaggerList, staggerDelay } from '../stagger-list';
import { usePress } from '../use-press';
import { formatCountFrame } from '../count-up';

function mockMatchMedia(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('reduce') ? reduce : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function fakeAnimation() {
  return { cancel: vi.fn(), finished: Promise.resolve() } as unknown as Animation;
}

let animate: ReturnType<typeof vi.fn>;

beforeEach(() => {
  animate = vi.fn(() => fakeAnimation());
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
  mockMatchMedia(false);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function PressButton() {
  const handlers = usePress<HTMLButtonElement>();
  return (
    <button type="button" className="glass" {...handlers}>
      Tap
    </button>
  );
}

describe('usePress', () => {
  it('scales down on pointer down and springs back on release', () => {
    render(<PressButton />);
    const btn = screen.getByRole('button', { name: 'Tap' });
    fireEvent.pointerDown(btn, { button: 0, clientX: 10, clientY: 10 });
    expect(btn.dataset.pressed).toBe('true');
    const first = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions];
    expect(first[0][1]).toMatchObject({ scale: '0.96' });
    expect(first[1].duration).toBeLessThanOrEqual(120);
    expect(btn.querySelector('.vp-press-fx')).not.toBeNull();
    fireEvent.pointerUp(btn);
    expect(btn.dataset.pressed).toBeUndefined();
    const last = animate.mock.calls.at(-1) as unknown as [Keyframe[], KeyframeAnimationOptions];
    expect(last[0][1]).toMatchObject({ scale: '1' });
    expect(String(last[1].easing)).toContain('linear(');
  });

  it('animates on keyboard Enter and Space', () => {
    render(<PressButton />);
    const btn = screen.getByRole('button', { name: 'Tap' });
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(btn.dataset.pressed).toBe('true');
    fireEvent.keyUp(btn, { key: 'Enter' });
    expect(btn.dataset.pressed).toBeUndefined();
    fireEvent.keyDown(btn, { key: ' ' });
    expect(btn.dataset.pressed).toBe('true');
  });

  it('ignores disabled elements', () => {
    const el = document.createElement('button');
    el.disabled = true;
    pressIn(el);
    expect(animate).not.toHaveBeenCalled();
    pressOut(el);
  });
});

describe('reduced motion', () => {
  beforeEach(() => mockMatchMedia(true));

  it('press does not move the element', () => {
    render(<PressButton />);
    const btn = screen.getByRole('button', { name: 'Tap' });
    fireEvent.pointerDown(btn, { button: 0 });
    expect(animate).not.toHaveBeenCalled();
    expect(btn.querySelector('.vp-press-fx')).toBeNull();
  });

  it('StaggerList disables stagger', () => {
    render(
      <StaggerList>
        <p>a</p>
      </StaggerList>,
    );
    const root = screen.getByText('a').parentElement as HTMLElement;
    expect(root.className).not.toContain('stagger-in');
    expect(root.dataset.stagger).toBe('off');
  });

  it('SparkleBurst renders nothing', () => {
    const { container } = render(<SparkleBurst trigger={3} />);
    expect(container.innerHTML).toBe('');
  });

  it('CountUp shows the final value immediately', () => {
    render(<CountUp value="1,234" />);
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });
});

describe('StaggerList', () => {
  it('applies stagger-in when motion is allowed', () => {
    render(
      <StaggerList as="ul">
        <li>one</li>
        <li>two</li>
      </StaggerList>,
    );
    const ul = screen.getByRole('list');
    expect(ul.className).toContain('stagger-in');
    expect(ul.children).toHaveLength(2);
  });

  it('caps delay at 8 steps of 40ms', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(40);
    expect(staggerDelay(7)).toBe(280);
    expect(staggerDelay(30)).toBe(280);
  });
});

describe('SparkleBurst', () => {
  it('renders six sparkles when triggered', () => {
    const { rerender, container } = render(<SparkleBurst trigger={0} />);
    expect(container.innerHTML).toBe('');
    rerender(<SparkleBurst trigger={1} />);
    expect(screen.getByTestId('sparkle-burst').children).toHaveLength(6);
  });
});

describe('CountUp helpers', () => {
  it('parses prefixes, suffixes and decimals', () => {
    expect(parseCountable('₹12.5k')).toMatchObject({ prefix: '₹', value: 12.5, decimals: 1, suffix: 'k' });
    expect(parseCountable('no digits')).toBeNull();
    const p = parseCountable('1,20,000 views');
    expect(p?.grouped).toBe(true);
    expect(formatCountFrame(p!, 120000)).toBe('1,20,000 views');
  });

  it('ends on the exact final text', async () => {
    vi.useFakeTimers();
    render(<CountUp value={42} />);
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('42')).toBeInTheDocument();
    vi.useRealTimers();
  });
});
