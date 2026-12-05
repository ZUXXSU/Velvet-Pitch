#!/usr/bin/env bash
set -euo pipefail
LIB="$(cd "$(dirname "$0")/.." && pwd)/lib"

count=0
while IFS= read -r -d '' f; do
  if ! grep -q "Icons\." "$f"; then continue; fi
  count=$((count+1))
  if ! grep -q "lucide_icons_flutter/lucide_icons.dart" "$f"; then
    awk 'BEGIN{added=0} /^import / && !added {print; print "import '\''package:lucide_icons_flutter/lucide_icons.dart'\'';"; added=1; next} {print}' "$f" > "$f.tmp"
    mv "$f.tmp" "$f"
  fi

  sed -i '' \
    -e 's/\bIcons\.search\b/LucideIcons.search/g' \
    -e 's/\bIcons\.tune\b/LucideIcons.slidersHorizontal/g' \
    -e 's/\bIcons\.notifications_none\b/LucideIcons.bell/g' \
    -e 's/\bIcons\.notifications_off\b/LucideIcons.bellOff/g' \
    -e 's/\bIcons\.notifications\b/LucideIcons.bell/g' \
    -e 's/\bIcons\.stars_outlined\b/LucideIcons.sparkles/g' \
    -e 's/\bIcons\.stars\b/LucideIcons.sparkles/g' \
    -e 's/\bIcons\.star\b/LucideIcons.star/g' \
    -e 's/\bIcons\.explore_outlined\b/LucideIcons.compass/g' \
    -e 's/\bIcons\.explore\b/LucideIcons.compass/g' \
    -e 's/\bIcons\.assignment_outlined\b/LucideIcons.clipboardList/g' \
    -e 's/\bIcons\.assignment_turned_in\b/LucideIcons.clipboardCheck/g' \
    -e 's/\bIcons\.assignment\b/LucideIcons.clipboardList/g' \
    -e 's/\bIcons\.build_outlined\b/LucideIcons.wrench/g' \
    -e 's/\bIcons\.build\b/LucideIcons.wrench/g' \
    -e 's/\bIcons\.insights_outlined\b/LucideIcons.trendingUp/g' \
    -e 's/\bIcons\.insights\b/LucideIcons.trendingUp/g' \
    -e 's/\bIcons\.person_outline\b/LucideIcons.user/g' \
    -e 's/\bIcons\.person_add\b/LucideIcons.userPlus/g' \
    -e 's/\bIcons\.person_search\b/LucideIcons.userSearch/g' \
    -e 's/\bIcons\.person\b/LucideIcons.user/g' \
    -e 's/\bIcons\.check_circle_outline\b/LucideIcons.checkCircle2/g' \
    -e 's/\bIcons\.check_circle\b/LucideIcons.checkCircle/g' \
    -e 's/\bIcons\.check_rounded\b/LucideIcons.check/g' \
    -e 's/\bIcons\.check\b/LucideIcons.check/g' \
    -e 's/\bIcons\.calendar_today_outlined\b/LucideIcons.calendar/g' \
    -e 's/\bIcons\.calendar_today\b/LucideIcons.calendar/g' \
    -e 's/\bIcons\.calendar_month\b/LucideIcons.calendar/g' \
    -e 's/\bIcons\.event_available\b/LucideIcons.calendarCheck/g' \
    -e 's/\bIcons\.event\b/LucideIcons.calendar/g' \
    -e 's/\bIcons\.videocam_outlined\b/LucideIcons.video/g' \
    -e 's/\bIcons\.videocam\b/LucideIcons.video/g' \
    -e 's/\bIcons\.storefront_outlined\b/LucideIcons.store/g' \
    -e 's/\bIcons\.storefront\b/LucideIcons.store/g' \
    -e 's/\bIcons\.settings_outlined\b/LucideIcons.settings/g' \
    -e 's/\bIcons\.settings\b/LucideIcons.settings/g' \
    -e 's/\bIcons\.edit\b/LucideIcons.pencil/g' \
    -e 's/\bIcons\.credit_card\b/LucideIcons.creditCard/g' \
    -e 's/\bIcons\.account_balance_wallet\b/LucideIcons.wallet/g' \
    -e 's/\bIcons\.account_balance_outlined\b/LucideIcons.landmark/g' \
    -e 's/\bIcons\.account_balance\b/LucideIcons.landmark/g' \
    -e 's/\bIcons\.lock_outline\b/LucideIcons.lock/g' \
    -e 's/\bIcons\.lock_rounded\b/LucideIcons.lock/g' \
    -e 's/\bIcons\.lock\b/LucideIcons.lock/g' \
    -e 's/\bIcons\.people_alt_outlined\b/LucideIcons.users/g' \
    -e 's/\bIcons\.people_outline\b/LucideIcons.users/g' \
    -e 's/\bIcons\.people\b/LucideIcons.users/g' \
    -e 's/\bIcons\.group\b/LucideIcons.users/g' \
    -e 's/\bIcons\.favorite_outline\b/LucideIcons.heart/g' \
    -e 's/\bIcons\.favorite_border\b/LucideIcons.heart/g' \
    -e 's/\bIcons\.favorite\b/LucideIcons.heart/g' \
    -e 's/\bIcons\.visibility_outlined\b/LucideIcons.eye/g' \
    -e 's/\bIcons\.visibility_off\b/LucideIcons.eyeOff/g' \
    -e 's/\bIcons\.visibility\b/LucideIcons.eye/g' \
    -e 's/\bIcons\.workspace_premium_outlined\b/LucideIcons.crown/g' \
    -e 's/\bIcons\.workspace_premium\b/LucideIcons.crown/g' \
    -e 's/\bIcons\.verified_user_outlined\b/LucideIcons.shieldCheck/g' \
    -e 's/\bIcons\.verified_user\b/LucideIcons.shieldCheck/g' \
    -e 's/\bIcons\.verified\b/LucideIcons.badgeCheck/g' \
    -e 's/\bIcons\.play_circle\b/LucideIcons.playCircle/g' \
    -e 's/\bIcons\.camera_alt\b/LucideIcons.camera/g' \
    -e 's/\bIcons\.tag\b/LucideIcons.hash/g' \
    -e 's/\bIcons\.description_outlined\b/LucideIcons.fileText/g' \
    -e 's/\bIcons\.description\b/LucideIcons.fileText/g' \
    -e 's/\bIcons\.receipt_long\b/LucideIcons.receipt/g' \
    -e 's/\bIcons\.receipt\b/LucideIcons.receipt/g' \
    -e 's/\bIcons\.picture_as_pdf_outlined\b/LucideIcons.fileText/g' \
    -e 's/\bIcons\.picture_as_pdf\b/LucideIcons.fileDown/g' \
    -e 's/\bIcons\.currency_rupee\b/LucideIcons.indianRupee/g' \
    -e 's/\bIcons\.category_outlined\b/LucideIcons.folderTree/g' \
    -e 's/\bIcons\.stacked_line_chart\b/LucideIcons.lineChart/g' \
    -e 's/\bIcons\.language\b/LucideIcons.globe/g' \
    -e 's/\bIcons\.place_outlined\b/LucideIcons.mapPin/g' \
    -e 's/\bIcons\.link_rounded\b/LucideIcons.link/g' \
    -e 's/\bIcons\.link_off\b/LucideIcons.unlink/g' \
    -e 's/\bIcons\.link\b/LucideIcons.link/g' \
    -e 's/\bIcons\.trending_up\b/LucideIcons.trendingUp/g' \
    -e 's/\bIcons\.send\b/LucideIcons.send/g' \
    -e 's/\bIcons\.upload_rounded\b/LucideIcons.upload/g' \
    -e 's/\bIcons\.upload\b/LucideIcons.upload/g' \
    -e 's/\bIcons\.arrow_forward_rounded\b/LucideIcons.arrowRight/g' \
    -e 's/\bIcons\.arrow_forward\b/LucideIcons.arrowRight/g' \
    -e 's/\bIcons\.arrow_upward\b/LucideIcons.arrowUp/g' \
    -e 's/\bIcons\.arrow_downward\b/LucideIcons.arrowDown/g' \
    -e 's/\bIcons\.chevron_right\b/LucideIcons.chevronRight/g' \
    -e 's/\bIcons\.chevron_left\b/LucideIcons.chevronLeft/g' \
    -e 's/\bIcons\.chat_bubble_outline\b/LucideIcons.messageSquare/g' \
    -e 's/\bIcons\.chat\b/LucideIcons.messageCircle/g' \
    -e 's/\bIcons\.email_outlined\b/LucideIcons.mail/g' \
    -e 's/\bIcons\.email\b/LucideIcons.mail/g' \
    -e 's/\bIcons\.mail_outline\b/LucideIcons.mail/g' \
    -e 's/\bIcons\.hourglass_top\b/LucideIcons.hourglass/g' \
    -e 's/\bIcons\.hourglass_bottom\b/LucideIcons.hourglass/g' \
    -e 's/\bIcons\.info_outline\b/LucideIcons.info/g' \
    -e 's/\bIcons\.error_outline\b/LucideIcons.alertCircle/g' \
    -e 's/\bIcons\.close\b/LucideIcons.x/g' \
    -e 's/\bIcons\.support_agent\b/LucideIcons.headphones/g' \
    -e 's/\bIcons\.swap_horiz\b/LucideIcons.arrowLeftRight/g' \
    -e 's/\bIcons\.checklist\b/LucideIcons.listChecks/g' \
    -e 's/\bIcons\.download\b/LucideIcons.download/g' \
    -e 's/\bIcons\.share\b/LucideIcons.share2/g' \
    -e 's/\bIcons\.add\b/LucideIcons.plus/g' \
    -e 's/\bIcons\.remove\b/LucideIcons.minus/g' \
    -e 's/\bIcons\.qr_code_2\b/LucideIcons.qrCode/g' \
    -e 's/\bIcons\.qr_code\b/LucideIcons.qrCode/g' \
    -e 's/\bIcons\.auto_awesome\b/LucideIcons.sparkles/g' \
    -e 's/\bIcons\.timer_outlined\b/LucideIcons.timer/g' \
    -e 's/\bIcons\.timer\b/LucideIcons.timer/g' \
    -e 's/\bIcons\.help_outline\b/LucideIcons.circleHelp/g' \
    -e 's/\bIcons\.logout\b/LucideIcons.logOut/g' \
    -e 's/\bIcons\.login\b/LucideIcons.logIn/g' \
    -e 's/\bIcons\.new_releases\b/LucideIcons.megaphone/g' \
    -e 's/\bIcons\.alarm\b/LucideIcons.alarmClock/g' \
    -e 's/\bIcons\.bar_chart_outlined\b/LucideIcons.barChart2/g' \
    -e 's/\bIcons\.bar_chart\b/LucideIcons.barChart2/g' \
    -e 's/\bIcons\.badge_outlined\b/LucideIcons.idCard/g' \
    -e 's/\bIcons\.request_page_outlined\b/LucideIcons.fileText/g' \
    -e 's/\bIcons\.public\b/LucideIcons.globe/g' \
    -e 's/\bIcons\.pending_actions\b/LucideIcons.hourglass/g' \
    -e 's/\bIcons\.schedule\b/LucideIcons.clock/g' \
    -e 's/\bIcons\.g_mobiledata\b/LucideIcons.chrome/g' \
    -e 's/\bIcons\.music_note\b/LucideIcons.music/g' \
    -e 's/\bIcons\.folder\b/LucideIcons.folder/g' \
    -e 's/\bIcons\.image\b/LucideIcons.image/g' \
    -e 's/\bIcons\.bolt\b/LucideIcons.zap/g' \
    -e 's/\bIcons\.shield_outlined\b/LucideIcons.shield/g' \
    -e 's/\bIcons\.shield\b/LucideIcons.shield/g' \
    -e 's/\bIcons\.campaign_outlined\b/LucideIcons.megaphone/g' \
    -e 's/\bIcons\.campaign\b/LucideIcons.megaphone/g' \
    -e 's/\bIcons\.open_in_new\b/LucideIcons.externalLink/g' \
    -e 's/\bIcons\.file_download\b/LucideIcons.download/g' \
    "$f"
done < <(find "$LIB" -name "*.dart" -print0)

echo "swapped $count files"
