#!/bin/bash
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
V=/opt/crawl4ai
if ! "$V/bin/python" -c "import crawl4ai, pypdf" 2>/dev/null; then
  python3 -m venv "$V" && "$V/bin/pip" install -q crawl4ai==0.9.7 pypdf==7.4.2 \
    || { echo "Crawl4AI install failed"; exit 0; }
fi
# Playwright's "chrome" channel looks here
C=/opt/google/chrome/chrome
if [ ! -e "$C" ]; then
  mkdir -p "${C%/*}"
  ln -s "$(readlink -f "${CHROME_PATH:-/usr/bin/google-chrome}")" "$C"
fi
