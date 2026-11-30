#!/bin/sh
# Build the Chrome Web Store upload package. Only ships files the extension
# actually loads — no scripts, sources, or prior zips.
cd "$(dirname "$0")" || exit 1
rm -f email-this-page.zip
zip email-this-page.zip \
  manifest.json \
  background.js \
  options.html \
  options.js \
  icons/icon-16.png \
  icons/icon-32.png \
  icons/icon-48.png \
  icons/icon-128.png
