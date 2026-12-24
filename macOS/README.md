# EPUB Studio — macOS app

This directory contains the native macOS desktop wrapper for the existing [EPUB Studio](../EPUB_Studio.html) editor.

The app uses **WKWebView** in a normal resizable macOS window. It bundles the repository's current \`EPUB_Studio.html\` and runs the editor locally; there is no separate browser window and no administrator installation is required.

## Download / build

1. Open the repository's [Releases](https://github.com/noahwastaken/Epub-Studio/releases) page.
2. Choose the latest unified release and download `EPUB-Studio-macOS.zip`.
3. Unzip it to get **EPUB Studio.app**. Move the app to your user Applications folder if desired.

To build a new release, bump the root `VERSION` file on `main`. The **Build and release EPUB Studio** workflow builds the macOS and Windows applications from the same commit and publishes both together after the build jobs succeed.

The build produces a **universal Intel + Apple Silicon** app for macOS 12 or newer. No Xcode installation is required on your Mac. Each run uses the current \`EPUB_Studio.html\` on \`main\`.

## Security and signing

The app is ad-hoc signed to provide a coherent code signature but is **not Apple Developer ID signed or notarized**. macOS Gatekeeper may block its first launch. Use Finder's **Open** context-menu action (or System Settings → Privacy & Security → Open Anyway, if available) only if you trust the repository and the build.

## Technical notes

- App source: \`macOS/EPUBStudio.swift\`
- Bundle metadata: \`macOS/Info.plist\`
- Build workflow: \`.github/workflows/build-release.yml\`
- EPUB import uses the native macOS file picker.
- EPUB export uses WebKit's download delegate to show the Save panel.
- The app is based on the existing HTML interface and bundles its offline dependencies.

The workflow performs cross-architecture compilation and signature validation, but final UI testing on a Mac is recommended. If an EPUB download fails in WKWebView, capture the macOS version and the error to diagnose the WebKit-specific export behavior.
