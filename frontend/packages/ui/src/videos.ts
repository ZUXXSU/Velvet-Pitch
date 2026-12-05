import { withBasePath } from './lib/asset';
import { images } from './images';

const v = (path: string, poster: string, extra: { loop: boolean; alpha?: boolean }) => ({
  mp4: `/videos/${path}.mp4`,
  webm: `/videos/${path}.webm`,
  poster,
  loop: extra.loop,
  alpha: extra.alpha ?? false,
});

export const videos = {
  landingHeroLoop: v('marketing/landing_hero_loop', images.webLandingHero, { loop: true }),
  landingHeroLoopDark: v('marketing/landing_hero_loop_dark', images.webLandingHeroDark, { loop: true }),
  landingHowItWorks: v('marketing/how_it_works', images.posterLandingHowItWorks, { loop: false }),
  authBrandLoop: v('auth/brand_loop', images.webAuthPanel, { loop: true }),
  authBrandLoopDark: v('auth/brand_loop_dark', images.webAuthPanelDark, { loop: true }),
  adminLoginLoop: v('auth/admin_login_loop', images.adminLoginBg, { loop: true }),
  adminLoginLoopDark: v('auth/admin_login_loop_dark', images.adminLoginBgDark, { loop: true }),
  creatorIntro: v('onboarding/creator_intro', images.posterCreatorIntro, { loop: false }),
  brandIntro: v('onboarding/brand_intro', images.posterBrandIntro, { loop: false }),
  splashLogoReveal: v('brand/splash_logo_reveal', images.splashBg, { loop: false }),
  splashLogoRevealDark: v('brand/splash_logo_reveal_dark', images.splashBgDark, { loop: false }),
  payoutCelebration: v('illustrations/payout_celebration', images.payoutSuccess, { loop: false, alpha: true }),
} as const;

export type VideoId = keyof typeof videos;

export interface VideoSources {
  mp4: string;
  webm: string;
  poster: string;
  loop: boolean;
  alpha: boolean;
}

export function videoSources(id: VideoId): VideoSources {
  const x = videos[id];
  return {
    mp4: withBasePath(x.mp4),
    webm: withBasePath(x.webm),
    poster: withBasePath(x.poster),
    loop: x.loop,
    alpha: x.alpha,
  };
}

export function themedVideo(light: VideoId, dark: VideoId, isDark: boolean): VideoId {
  return isDark ? dark : light;
}
