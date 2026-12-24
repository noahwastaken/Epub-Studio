"""Take a real offline screenshot of EPUB Studio using a synthetic EPUB."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "epub-studio.png"
TITLES = ["The Lantern Room", "Across the Courtyard", "Into the Hills", "A Quiet Morning"]
PARAGRAPHS = [
    "A warm light spilled across the old wooden desk. Mira opened her notebook and traced the map that led beyond the harbor.",
    "Outside, the rain had softened to a whisper. A distant bell marked the hour as she turned another page, wondering what the road ahead might hold.",
    "On the final page, a small sketch showed a winding trail toward the mountains. She packed the notebook carefully and stepped into the morning."
]

def create_sample(path):
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as z:
        z.writestr("mimetype", "application/epub+zip", compress_type=ZIP_STORED)
        z.writestr("META-INF/container.xml", '<?xml version="1.0" encoding="utf-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr("OEBPS/styles.css", "body { color: #27313c; } h1 { text-align: center; margin-bottom: 1.5em; } p { text-indent: 1.2em; }")
        items, spine, nav = [], [], []
        for i, title in enumerate(TITLES, 1):
            filename = f"Text/{i:04d}_Chapter_{i}.xhtml"
            label = f"Chapter {i}: {title}"
            paras = "\n".join(f"    <p>{p}</p>" for p in PARAGRAPHS)
            xhtml = f'''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head>
    <title>{label}</title>
    <link rel="stylesheet" type="text/css" href="../styles.css"/>
  </head>
  <body>
    <h1>{label}</h1>
{paras}
  </body>
</html>'''
            z.writestr("OEBPS/" + filename, xhtml)
            items.append(f'<item id="c{i}" href="{filename}" media-type="application/xhtml+xml"/>')
            spine.append(f'<itemref idref="c{i}"/>')
            nav.append(f'<navPoint id="n{i}" playOrder="{i}"><navLabel><text>{label}</text></navLabel><content src="{filename}"/></navPoint>')
        z.writestr("OEBPS/content.opf",f'''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:uuid:305290b1-3964-4dd8-b5e8-a8978dae0220</dc:identifier><dc:title>The Lantern Room</dc:title><dc:language>en</dc:language></metadata><manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="styles.css" media-type="text/css"/>{''.join(items)}</manifest><spine toc="ncx">{''.join(spine)}</spine></package>''')
        z.writestr("OEBPS/toc.ncx",f'''<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="urn:uuid:305290b1-3964-4dd8-b5e8-a8978dae0220"/></head><docTitle><text>The Lantern Room</text></docTitle><navMap>{''.join(nav)}</navMap></ncx>''')

def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        sample = Path(tmp) / "The Lantern Room.epub"
        create_sample(sample)
        browser = p.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page.context.set_offline(True)
        page.goto((ROOT / "EPUB_Studio.html").as_uri(), wait_until="load")
        page.locator("#fileInput").set_input_files(str(sample))
        page.wait_for_function("state.loaded && state.current && !document.getElementById('editor').disabled")
        page.locator("#previewToggle").click()
        page.frame_locator("#chapterPreview").locator("h1").wait_for(state="visible")
        page.locator("#toast").wait_for(state="hidden")
        assert page.locator("svg.brand-mark").is_visible()
        page.screenshot(path=str(OUTPUT), animations="disabled")
        browser.close()

if __name__ == "__main__":
    main()
