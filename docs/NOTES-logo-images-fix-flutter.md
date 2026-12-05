# Logo and images fix (Flutter)

- BrandFont line height 1.1 -> 1.4 so Great Vibes swashes are not cut.
- GradientText: horizontal/vertical padding, softWrap off, overflow visible (ShaderMask never clips glyphs).
- VelvetMonogram: V fitted with FittedBox inside padded circle, line height 1.0 with no ascent/descent trimming.
- Splash and root picker wordmark wrapped in FittedBox(scaleDown) with side padding; VelvetLogo already Flexible+FittedBox.
- Avatar, AvatarListTile, edit-profile avatar: Alignment.topCenter (faces), BoxFit.cover, circle clip, asset fallback.
- Audit of Image.asset/ClipRRect/ClipOval/CircleAvatar/DecorationImage: remaining uses are progress bars, illustrations with errorBuilder, icon avatars; no changes needed.
- Tests: velvet_pitch_app/test/logo_images_test.dart (widths 320/360/390, light/dark, no overflow, fallbacks, ring padding).
- Screenshots in .local/shots/flutter (CDP capture; headless virtual time freezes Flutter web). Role picker 360/1280 shows logo uncropped. Deep links redirect to root when signed out; shells not captured. Placeholder role images are from the images agent.
- App icon assets not inspected or regenerated.
