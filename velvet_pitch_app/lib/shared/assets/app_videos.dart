import 'package:flutter/material.dart';

class AppVideos {
  AppVideos._();

  static const String _base = 'assets/videos';

  static const String landingHeroLoop = '$_base/marketing/landing_hero_loop.mp4';
  static const String landingHeroLoopDark = '$_base/marketing/landing_hero_loop_dark.mp4';
  static const String landingHowItWorks = '$_base/marketing/how_it_works.mp4';
  static const String authBrandLoop = '$_base/auth/brand_loop.mp4';
  static const String authBrandLoopDark = '$_base/auth/brand_loop_dark.mp4';
  static const String adminLoginLoop = '$_base/auth/admin_login_loop.mp4';
  static const String adminLoginLoopDark = '$_base/auth/admin_login_loop_dark.mp4';
  static const String creatorIntro = '$_base/onboarding/creator_intro.mp4';
  static const String brandIntro = '$_base/onboarding/brand_intro.mp4';
  static const String splashLogoReveal = '$_base/brand/splash_logo_reveal.mp4';
  static const String splashLogoRevealDark = '$_base/brand/splash_logo_reveal_dark.mp4';
  static const String payoutCelebration = '$_base/illustrations/payout_celebration.mp4';

  static const List<String> all = [
    landingHeroLoop,
    landingHeroLoopDark,
    landingHowItWorks,
    authBrandLoop,
    authBrandLoopDark,
    adminLoginLoop,
    adminLoginLoopDark,
    creatorIntro,
    brandIntro,
    splashLogoReveal,
    splashLogoRevealDark,
    payoutCelebration,
  ];

  static String themed(Brightness brightness, String light, String dark) => brightness == Brightness.dark ? dark : light;

  static String splash(Brightness brightness) => themed(brightness, splashLogoReveal, splashLogoRevealDark);
  static String authBrand(Brightness brightness) => themed(brightness, authBrandLoop, authBrandLoopDark);
  static String adminLogin(Brightness brightness) => themed(brightness, adminLoginLoop, adminLoginLoopDark);
  static String landingHero(Brightness brightness) => themed(brightness, landingHeroLoop, landingHeroLoopDark);
}
