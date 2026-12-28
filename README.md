<div align="center">
  <img src="assets/epub-studio-icon.png" alt="EPUB Studio icon" width="84" height="84">

# EPUB Studio

**An offline EPUB editor and viewer for Windows, macOS, and your browser.**

Edit books, clean chapter files, import new chapters from [WebToEpub](https://github.com/dteviot/WebToEpub), and maintain the table of contents without unpacking the EPUB manually.

[Download EPUB Studio](https://github.com/noahwastaken/Epub-Studio/releases) · [Features](#features) · [Getting started](#getting-started) · [Report an issue](https://github.com/noahwastaken/Epub-Studio/issues/new)

</div>

## About the project

![EPUB Studio: file tree, syntax-highlighted chapter source, and live reading preview](docs/epub-studio.png)

*EPUB Studio editing a sample EPUB. The chapter text is demonstration content.*

EPUB Studio is designed for readers who manage or edit EPUB collections—especially ongoing web novels. Open an existing book, inspect its files, make individual or book-wide changes, and export a new EPUB without uploading the book to a server.

## Features

### Editor and viewer
- Open multiple EPUBs in tabs, with independent edits, undo/redo, chapter selection and scroll positions. Export the selected book and receive a warning before closing an unexported book.
- Browse the EPUB's internal files in a grouped file tree with search, type filters and sorting.
- Edit XHTML, HTML, XML, NCX, OPF, CSS and other text files in a syntax-highlighted source editor with line numbers, visual wrapping and adjustable font size.
- View a live, read-only chapter preview beside the source.
- Jump directly to a chapter by number, navigate between chapters, and undo or redo edits.
- Add multiple chapter files, select multiple files with Ctrl/Cmd-click or Shift-click, delete them together with confirmation and undo, rename individual files, and preserve existing binary assets.
- Switch among Ocean Blue, Dark and Light themes.

### Book tools
- **Restore chapter titles:** synchronize `<title>` and `<h1>` with matching `toc.ncx` labels.
- **Clean promotional text:** remove NovelPing promotions while retaining surrounding narrative text.
- **Renumber filenames:** change chapter filename prefixes in order and update links throughout the EPUB.
- **Docked find and replace:** search below the editor. Use **Find Next** and **Previous** to select actual source matches and automatically navigate across chapters (uncheck Current file only). Optionally list matching files or replace all matches. Supports regular expressions, case sensitivity, search wrapping and matching across line breaks.
- **Clean paragraph whitespace:** trim extra spaces immediately inside paragraph tags.
- **Add missing chapters:** preview and insert missing entries into the NCX table of contents and update the OPF manifest and spine.
- **Format NCX:** normalize indentation and line breaks in navigation entries.
- **Check EPUB structure:** detect malformed XML, missing required files, and broken manifest, spine or NCX references. **Fix structure** previews and removes stale package, reading-order and NCX references to missing files, with confirmation and one-step undo. Missing chapter text cannot be recovered by this tool; issues requiring manual repair remain listed.

### Offline and cross-platform
- All editing takes place locally; no account, server upload or internet connection is required.
- The same editor is available as a standalone HTML file and as desktop applications.

## Installation

Visit [GitHub Releases](https://github.com/noahwastaken/Epub-Studio/releases) and choose the appropriate asset from the latest unified release. Windows and macOS use the same version.

| Platform | Download | Requirements |
| --- | --- | --- |
| Windows | `EPUB-Studio-Windows-x64-Setup.exe` | Windows 10/11, 64-bit |
| Windows portable | `EPUB-Studio-Windows-x64-Portable.exe` | Windows 10/11, 64-bit; no installation |
| macOS | `EPUB-Studio-macOS.zip` | macOS 12+, Apple Silicon or Intel |
| Browser | [Download EPUB_Studio.html](https://raw.githubusercontent.com/noahwastaken/Epub-Studio/main/EPUB_Studio.html) | A modern browser; save the HTML locally and open it |

The Windows executables are unsigned, and the macOS application is ad-hoc signed but not notarized. Your operating system may display a warning on first launch. Only run files from a source you trust.

## Getting started

1. Launch EPUB Studio and select **Open EPUB**, or drag one or more EPUBs into the editor. Use **＋** in the book tab bar to open additional EPUBs.
2. Choose a chapter or other text file in the file tree. Make changes in the editor and use **Preview** to see the chapter.
3. To add chapters exported by WebToEpub, select **Add files**, then use **Tools → Add missing chapters to toc.ncx** to preview and update the NCX and OPF.
4. Use **Tools → Check EPUB structure → Run checks** to check for common structural problems. After deleting chapters, select **Fix structure**, review the proposed changes, then save the EPUB.
5. Select **Save EPUB** to export an edited copy. Keep your original book as a backup.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl/Cmd + C / V / X | Copy / paste / cut text |
| Ctrl/Cmd + F | Open Find / Replace |
| Enter / Shift + Enter (in Find field) | Find Next / Previous match |
| Ctrl/Cmd + Click | Toggle individual files in the file list |
| Shift + Click / Shift + Up or Down | Select a file range |
| Ctrl/Cmd + A (file list) | Select files in expanded, filtered groups |
| Delete (Windows) / Cmd + Backspace (macOS) | Delete selected files, with confirmation |
| Ctrl/Cmd + S | Export edited EPUB |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z | Redo |
| Alt + Up/Down | Previous/next chapter |
| Ctrl/Cmd + Shift + [ or ] | Switch book tabs |
| Esc | Close the tools panel |

## Built with

- HTML, CSS and JavaScript; [CodeMirror](https://codemirror.net/) for the editor and [JSZip](https://stuk.github.io/jszip/) for EPUB archives.
- [Electron](https://www.electronjs.org/) for the Windows desktop application.
- Swift, AppKit and WebKit for the native macOS wrapper.
- GitHub Actions for automated builds and releases.

Build instructions: [Windows](windows/README.md) · [macOS](macOS/README.md)

### Publishing a release

Update the root [`VERSION`](VERSION) file to the next unused version (for example, `1.0.17`) and push it to `main`. The **Build and release EPUB Studio** workflow builds both platforms from the same commit, stamps their version metadata from `VERSION`, and publishes one GitHub release with the macOS ZIP and both Windows executables only after both build jobs succeed. If a build fails, use GitHub Actions to rerun failed jobs. Existing release tags are never overwritten.

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/noahwastaken/Epub-Studio/issues/new). Include your platform and the steps to reproduce it, without sharing private book content.
