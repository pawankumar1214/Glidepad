#!/bin/zsh
# Optional local build for Apple silicon. No downloads, administrator access,
# replacement of installed apps, or changes to Gatekeeper or privacy settings.
set -eu
cd "${0:A:h}"
if [[ "$(/usr/bin/uname -s)" != Darwin ]]; then
  print "Build this project on macOS 14 or newer."
  exit 1
fi
if [[ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null || true)" != 1 ]]; then
  print "This build requires Apple silicon."
  exit 1
fi
if ! /usr/bin/xcode-select -p >/dev/null 2>&1 || ! /usr/bin/xcrun --sdk macosx --find clang >/dev/null 2>&1; then
  print "Install Apple's free Command Line Tools from Terminal, then run Build.command again."
  print "    xcode-select --install"
  exit 1
fi
src="$PWD/Source"
[[ -r "$src/Main.m" && -r "$src/Resources/core.js" ]] || { print "Extract the whole ZIP before starting."; exit 1; }
parent="$HOME/Applications"
/bin/mkdir -p "$parent"
target="$parent/Glidepad.app"
if [[ -e "$target" || -L "$target" ]]; then
  target="$parent/Glidepad-$(/bin/date +%Y%m%d-%H%M%S).app"
fi
if [[ -e "$target" || -L "$target" ]]; then
  print "The build destination already exists. Wait a moment and run this script again."
  exit 1
fi
temp=$(/usr/bin/mktemp -d "$parent/.glidepad-build.XXXXXXXX")
trap '/bin/rm -rf -- "$temp"' EXIT
app="$temp/Glidepad.app"
exe="$app/Contents/MacOS/Glidepad"
print "Building Glidepad from the included source…"
/bin/mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
/bin/cp -X "$src/Info.plist" "$app/Contents/Info.plist"
for name in index.html style.css mark.svg icons.js core.js app.js Glidepad.icns; do
  /bin/cp -X "$src/Resources/$name" "$app/Contents/Resources/$name"
done
/usr/bin/plutil -lint "$app/Contents/Info.plist"
/usr/bin/xcrun --sdk macosx clang -arch arm64 -mmacosx-version-min=14.0 -O2 \
  -fobjc-arc -fblocks -fobjc-exceptions -Wall -Wno-deprecated-declarations \
  "$src/Main.m" "$src/HUD.m" "$src/Hardware.m" \
  -framework Cocoa -framework ApplicationServices -framework CoreGraphics \
  -framework WebKit -framework JavaScriptCore -framework CoreAudio \
  -framework IOKit -framework ServiceManagement -o "$exe"
/usr/bin/codesign --force --sign - --timestamp=none "$app"
/usr/bin/codesign --verify --strict --verbose=2 "$app"
"$exe" --self-test
/bin/mv -n "$app" "$target"
if [[ -e "$app" ]]; then
  print "Another app already exists here. No files were replaced."
  exit 1
fi
print "Created $target"
print "Quit any previously opened copy. Use only one copy at a time."
/usr/bin/open "$target"
