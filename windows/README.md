# EPUB Studio for Windows

This is a standalone Windows desktop app based on the same offline `EPUB_Studio.html` used by the macOS app. It uses Electron's bundled Chromium engine, not an external browser. No internet access is needed to edit EPUBs.

## Download

Visit [Releases](https://github.com/noahwastaken/Epub-Studio/releases) and choose a Windows asset from the latest unified release:

- `EPUB-Studio-Windows-x64-Setup.exe`: installs the application for your user.
- `EPUB-Studio-Windows-x64-Portable.exe`: runs without installation.

The build targets 64-bit Windows 10/11. It is unsigned; Windows may display a publisher or SmartScreen warning. Only run downloads from a source you trust. The portable app uses the normal app data location for preferences.

## Build locally

From the repository root, with Node.js 24 installed, run these PowerShell commands:

```powershell
Copy-Item EPUB_Studio.html windows/EPUB_Studio.html
New-Item -ItemType Directory -Force windows/assets | Out-Null
Copy-Item assets/epub-studio-icon.png windows/assets/epub-studio-icon.png
Set-Location windows
npm version (Get-Content ../VERSION -Raw).Trim() --no-git-tag-version --allow-same-version
npm install
npm start
# To build both executables:
npm run build
```

The output is in `windows/dist`. The **Build and release EPUB Studio** GitHub workflow builds both executables, smoke-tests the packaged editor's EPUB import/edit/export, and publishes them with the macOS ZIP in one release after both build jobs succeed. Bump the root `VERSION` file on `main` to publish a new release.
