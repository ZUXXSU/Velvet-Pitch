import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VelvetVideo } from '../velvet-video';
import { videos, videoSources, themedVideo } from '../../videos';

type IOCallback = (entries: { isIntersecting: boolean }[]) => void;

let ioCallback: IOCallback | null = null;

beforeEach(() => {
  ioCallback = null;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IOCallback) {
        ioCallback = cb;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  window.matchMedia = vi.fn().mockImplementation(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('VelvetVideo', () => {
  it('renders a muted looping inline video with webm and mp4 sources and a poster', () => {
    const { container } = render(<VelvetVideo id="landingHeroLoop" />);
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video).not.toBeNull();
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.getAttribute('poster')).toBe(videos.landingHeroLoop.poster);
    const sources = Array.from(container.querySelectorAll('source')).map((s) => s.getAttribute('type'));
    expect(sources).toEqual(['video/webm', 'video/mp4']);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('falls back to the poster image on error', () => {
    const { container } = render(<VelvetVideo id="creatorIntro" />);
    const video = container.querySelector('video') as HTMLVideoElement;
    fireEvent.error(video);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('img')?.getAttribute('src')).toBe(videos.creatorIntro.poster);
  });

  it('shows the poster only under reduced motion', () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({ matches: true })) as unknown as typeof window.matchMedia;
    const { container } = render(<VelvetVideo id="brandIntro" />);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('img')).not.toBeNull();
  });

  it('shows the poster only when data saver is on', () => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    const { container } = render(<VelvetVideo id="authBrandLoop" />);
    expect(container.querySelector('video')).toBeNull();
    Object.defineProperty(navigator, 'connection', { value: undefined, configurable: true });
  });

  it('pauses when scrolled offscreen and plays when visible', () => {
    const { container } = render(<VelvetVideo id="adminLoginLoop" />);
    const video = container.querySelector('video') as HTMLVideoElement;
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    video.play = play;
    video.pause = pause;
    act(() => ioCallback?.([{ isIntersecting: false }]));
    expect(pause).toHaveBeenCalled();
    act(() => ioCallback?.([{ isIntersecting: true }]));
    expect(play).toHaveBeenCalled();
  });

  it('exposes an accessible role when not decorative', () => {
    const { container } = render(<VelvetVideo id="landingHowItWorks" decorative={false} label="How it works" />);
    expect(container.firstElementChild).toHaveAttribute('role', 'img');
    expect(container.firstElementChild).toHaveAttribute('aria-label', 'How it works');
  });
});

describe('videos', () => {
  it('maps ids to mirrored mp4 and webm paths and picks themed ids', () => {
    expect(videoSources('splashLogoReveal').mp4).toBe('/videos/brand/splash_logo_reveal.mp4');
    expect(videos.payoutCelebration.alpha).toBe(true);
    expect(themedVideo('authBrandLoop', 'authBrandLoopDark', true)).toBe('authBrandLoopDark');
  });
});
