#!/bin/sh
set -e
cd "$(dirname "$0")/.."
cp pubspec.yaml /tmp/velvet_pubspec.bak
perl -0pi -e 's{\nflutter:\n  uses-material-design}{\nflutter:\n  generate: true\n  uses-material-design}' pubspec.yaml
flutter gen-l10n || true
cp /tmp/velvet_pubspec.bak pubspec.yaml
for f in lib/l10n/app_localizations*.dart; do
  perl -0pi -e 's{^\s*//[^\n]*\n}{}mg; s{/\*.*?\*/}{}sg' "$f"
done
