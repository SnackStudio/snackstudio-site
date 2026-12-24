"""Exercise the public pages against a running local preview with Chrome."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
# CSS viewport dimensions. The spanned Duo has two 540px panels and a 34px hinge.
VIEWPORTS = (
    (320, 640), (390, 844), (844, 390), (540, 720), (720, 540),
    (768, 1024), (1024, 768), (1114, 720), (720, 1114), (1440, 900),
)
HINGES = {(1114, 720): "vertical", (720, 1114): "horizontal"}


def check_device(browser, origin, routes, width, height):
    page = browser.new_page(viewport={"width": width, "height": height},
                            has_touch=True, reduced_motion="reduce")
    try:
        hinge = HINGES.get((width, height))
        if hinge:
            session = page.context.new_cdp_session(page)
            session.send("Emulation.setDeviceMetricsOverride", {
                "width": width, "height": height, "deviceScaleFactor": 1, "mobile": False,
                "displayFeature": {"orientation": hinge, "offset": 540, "maskLength": 34},
            })
            segments = "horizontal" if hinge == "vertical" else "vertical"
            assert page.evaluate("q => matchMedia(q).matches", f"({segments}-viewport-segments:2)")
        for route in routes:
            response = page.goto(origin + route, wait_until="domcontentloaded")
            assert response and response.ok, route
            page.evaluate("document.fonts.ready")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), route
            heading = page.locator("main h1").first.bounding_box()
            assert heading and heading["x"] + heading["width"] <= width + 1, route
            menu = page.locator(".mobile-menu summary")
            assert menu.is_visible() or page.locator('.site-header > nav').is_visible(), route
        page.goto(origin + "/#snack-universe")
        first = page.locator(".world-track a").first
        start = first.get_attribute("href")
        page.get_by_role("button", name="Next world").tap()
        assert first.get_attribute("href") != start
        page.get_by_role("button", name="Previous world").tap()
        assert first.get_attribute("href") == start
        page.get_by_role("button", name="Use Portrait").tap()
        preview = page.locator(".mix-board output img")
        assert preview.get_attribute("src").endswith("/mix-portrait.webp")
        page.get_by_label("Color mapping").uncheck()
        assert preview.evaluate("img => img.style.getPropertyValue('--gray')") == "1"
        if width <= 700:
            for control in page.locator(".mix-settings label").all():
                assert control.bounding_box()["height"] >= 44
        page.goto(origin + "/work/#product-families")
        products = page.locator(".product-card")
        assert products.count() == 5, "Work collection is missing a product"
        for card in products.all():
            href = card.get_attribute("href")
            if hinge == "vertical":
                bounds = card.bounding_box()
                assert bounds["x"] >= 574 or bounds["x"] + bounds["width"] <= 540, href
            card.click()
            assert page.url == origin + href
            if href == "/work/peel/":
                header = page.locator(".site-header")
                assert header.evaluate("el => getComputedStyle(el).backgroundImage") == "none"
                assert not page.get_by_role("button", name="Pause").count()
                assert page.locator(".dock").is_visible()
                demo = page.locator("#walkthrough")
                demo.scroll_into_view_if_needed()
                finder = page.frame_locator("#walkthrough")
                finder.get_by_role("button", name="Copy just the notes").tap()
                finder.locator("#copy .drop").tap()
                finder.get_by_text("Copied · 25 bytes").wait_for()
                assert page.locator(".next-project").get_attribute("href") == "/work/pistachio/"
                assert page.locator(".visit").is_visible()
            else:
                pose = page.locator(".product-pose")
                pose.tap()
                assert pose.get_attribute("aria-pressed") == "true", href
                pose.tap()
                assert pose.get_attribute("aria-pressed") == "false", href
                assert page.locator(".product-frame img").count() >= 2, href
                assert page.locator(".product-note .button").first.is_visible(), href
            assert not page.locator("video[autoplay]").count(), href
            page.locator(".product-return").click()
            assert page.url == origin + "/work/#product-families"
        if hinge == "vertical":
            page.goto(origin + "/contact/#content")
            form = page.locator("#project-brief").bounding_box()
            assert form and form["x"] >= 574, "Contact form overlaps the hinge"
    finally:
        page.context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Local preview origin printed by the register")
    origin = parser.parse_args().origin.rstrip("/")
    routes = ["/" + p.parent.relative_to(PUBLIC).as_posix().strip(".") for p in sorted(PUBLIC.rglob("index.html"))
              if "concepts" not in p.relative_to(PUBLIC).parts]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        try:
            for width, height in VIEWPORTS:
                check_device(browser, origin, routes, width, height)
                print(f"{width} × {height}: {len(routes)} pages passed", flush=True)
        finally:
            browser.close()
