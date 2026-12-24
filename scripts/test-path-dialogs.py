"""Verify that the standalone browser HTML supports the new path dialogs offline."""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("capture_readme", ROOT / "scripts/capture-readme.py")
sample = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sample)

with TemporaryDirectory() as td, sync_playwright() as p:
    root = Path(td)
    book = root / "sample.epub"
    sample.create_sample(book)
    extra = root / "0005_Chapter_5.xhtml"
    extra.write_text('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 5</title></head><body><h1>Chapter 5</h1><p>New chapter.</p></body></html>', encoding="utf-8")
    browser = p.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page.context.set_offline(True)
    page.goto((ROOT / "EPUB_Studio.html").as_uri(), wait_until="load")
    page.locator("#fileInput").set_input_files(str(book))
    page.wait_for_function("state.loaded && state.current && !document.getElementById('editor').disabled")

    page.locator("#addInput").set_input_files(str(extra))
    page.locator("#pathDialog").wait_for(state="visible")
    assert page.locator("#pathDialogInput").input_value() == "OEBPS/Text/"
    page.keyboard.press("Escape")
    page.wait_for_function("!state.busy")
    assert not page.evaluate("state.files.has('OEBPS/Text/0005_Chapter_5.xhtml')")
    page.locator("#addInput").set_input_files(str(extra))
    page.locator("#pathDialog").wait_for(state="visible")
    page.locator("#pathDialogInput").press("Enter")
    page.wait_for_function("!state.busy")
    assert page.evaluate("state.files.has('OEBPS/Text/0005_Chapter_5.xhtml')")
    page.evaluate("selectFile('OEBPS/Text/0005_Chapter_5.xhtml')")
    page.wait_for_function("!document.getElementById('editor').disabled")
    page.locator("#renameBtn").click()
    page.locator("#pathDialog").wait_for(state="visible")
    assert page.locator("#pathDialogInput").input_value() == "OEBPS/Text/0005_Chapter_5.xhtml"
    page.locator("#pathDialogInput").fill("OEBPS/Text/0005_Chapter_Renamed.xhtml")
    page.locator("#pathDialogConfirm").click()
    page.wait_for_function("!state.busy")
    assert page.evaluate("state.files.has('OEBPS/Text/0005_Chapter_Renamed.xhtml')")
    assert not page.evaluate("state.files.has('OEBPS/Text/0005_Chapter_5.xhtml')")
    with page.expect_download() as download:
        page.locator("#saveBtn").click()
    export = root / "export.epub"
    download.value.save_as(str(export))
    from zipfile import ZipFile
    with ZipFile(export) as z:
        assert b"New chapter." in z.read("OEBPS/Text/0005_Chapter_Renamed.xhtml")
    browser.close()
    print("Standalone HTML cancellation, Enter, import, rename and EPUB export passed.")
