"""Exercise the public pages against a running local preview with Chrome."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
# CSS viewport dimensions. The spanned Duo has two 540px panels and a 34px hinge.
VIEWPORTS = (
    (320, 640), (390, 844), (844, 390), (540, 720), (720, 540),
    (768, 1024), (1024, 768), (1114, 720), (720, 1114), (1440, 900), (1920, 1080),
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
            if route == "/approach":
                assert page.locator(".expedition a[href^='/journal/']:not([href='/journal/'])").count() == 4
                assert page.locator("#content.pinned").count() == 0
                page.wait_for_function("document.querySelector('.kit').style.getPropertyValue('--open') === '0deg'", timeout=2500)
                for scan in page.locator(".scan input").all():
                    scan.press("End")
                    assert scan.evaluate("el => el.parentNode.style.getPropertyValue('--split') === '100%'")
            if route == "/studio":
                donut = page.locator('.mast [data-pass="near"]')
                assert donut.evaluate("el => getComputedStyle(el).maskImage === 'none' && getComputedStyle(el).opacity === '1'"), "Stars show through donut"
                donut.locator("img").evaluate("img => img.decode()")
                assert "/studio/singularity/donut.webp" in donut.locator("img").evaluate("img => img.currentSrc")
                page.locator('.mast [data-pass="far"]').evaluate("img => img.decode()")
                if width in (390, 1440):
                    canvas = donut.locator('canvas[tabindex="0"]')
                    canvas.wait_for(state="visible")
                    canvas.focus()
                    initial = canvas.screenshot()
                    canvas.press("ArrowRight")
                    canvas.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
                    assert canvas.screenshot() != initial, "Donut did not rotate"
                    canvas.press("Home")
                    assert page.locator(".mast").evaluate("hero => hero.scrollLeft === 0 && hero.scrollTop === 0")
                if width <= 700:
                    art = donut.bounding_box()
                    assert art and art["y"] + art["height"] <= heading["y"], "Donut overlaps title"
                flight = page.locator(".flight")
                assert page.locator("#process.pinned").count() == 0, "Reduced motion pinned the page"
                flight.locator("button").last.press("Enter")
                assert flight.locator("#phase-4").is_visible()
                assert flight.locator(".assembly img").count() == 5
                flight.locator(".assembly img").evaluate_all("imgs => Promise.all(imgs.map(img => img.decode()))")
            if route in ("/approach", "/studio") and width in (390, 1440):
                page.emulate_media(reduced_motion="no-preference")
                panel = page.locator(".pinned > :is(.mission,.flight)")
                panel.wait_for(timeout=3000)
                for phase in (0, 1, 2, 3, 2, 1, 0):
                    panel.evaluate("""(el, i) => {
                        const track = el.parentElement;
                        const start = scrollY + track.getBoundingClientRect().top;
                        const length = track.offsetHeight - el.offsetHeight;
                        scrollTo({top: start + length * (i + .5) / 4, behavior: 'instant'});
                    }""", phase)
                    panel.locator("li").nth(phase).locator("p").wait_for(timeout=2500)
                    assert abs(panel.bounding_box()["y"]) < 1, "Process left viewport"
                    if route == "/studio":
                        assert panel.get_attribute("data-phase") == str(phase)
                    else:
                        assert panel.locator(".rover input").input_value() == ("94", "58", "30", "5")[phase]
                page.emulate_media(reduced_motion="reduce")
            menu = page.locator(".mobile-menu summary")
            assert menu.is_visible() or page.locator('.site-header > nav').is_visible(), route
        page.goto(origin + "/#snack-universe")
        page.evaluate("document.fonts.ready")
        edges = page.evaluate("""() => [
            '.site-header .logo', '#kicker', '#headline', '#work-heading', '#capability-heading',
            '.mix-kicker', '#home-lab-title', '.research-intro .eyebrow', '#research-title',
            '.world-intro .eyebrow', '#universe-title', '#process-title', '#clients-title',
            '#diner-title', '.footer-brand .logo'
        ].map(selector => document.querySelector(selector).getBoundingClientRect().left)""")
        assert max(edges) - min(edges) < 1, f"Homepage alignment at {width} × {height}: {edges}"
        universe = page.locator("#snack-universe")
        assert universe.locator(".world-art img").count() == 5
        broken = universe.locator("img").evaluate_all("""async images => {
            const results = await Promise.allSettled(images.map(img => img.decode()));
            return images.filter((img, i) => results[i].status === "rejected").map(img => img.src);
        }""")
        assert not broken, f"Missing map artwork at {width} × {height}: {broken}"
        assert universe.locator("button").count() == 0
        assert page.locator("h1, h2, h3, .caption strong, .feature-detail").evaluate_all(
            "items => items.every(el => el.scrollWidth <= el.clientWidth + 1)"
        ), "Homepage type overflows its container"
        sky = page.locator(".research-sky")
        sky.locator(".star-field").evaluate("img => img.decode()")
        assert sky.locator(".research-band + #snack-universe").count() == 1
        assert page.locator(".research-sky + .studio-sky + #lunar-diner").count() == 1
        assert page.locator(".studio-sky > #how-we-work + #collaborators").count() == 1
        steps = page.locator("#how-we-work li button")
        assert steps.count() == 4 and all(step.is_disabled() for step in steps.all())
        page.locator(".diner-art").scroll_into_view_if_needed()
        page.locator(".diner-art").evaluate("img => img.decode()")
        assert page.locator('.diner a[href="/contact/#content"]').is_visible()
        assert page.locator('.collab-strip a[href="/work/#partners"]').is_visible()
        assert page.locator('.footer-links a[href="/journal/"]').is_visible()
        assert page.locator(".orbit-signup input[type=email]").is_visible()
        assert page.get_by_role("button", name="Watch reel").is_visible()
        assert page.locator("dialog .dialog-body").count() == 1
        universe.scroll_into_view_if_needed()
        if width == 1440:
            universe.locator('[data-world="work"]').focus()
            page.keyboard.press("Tab")
            assert universe.get_attribute("data-preview") == "journal"
            page.keyboard.press("Escape")
            assert universe.get_attribute("data-preview") is None
            page.emulate_media(reduced_motion="no-preference")
            page.wait_for_function("() => document.querySelector('#snack-universe').classList.contains('drifting')")
            assert universe.locator("button").count() == 0
            for step in steps.all():
                step.click()
                assert step.evaluate("el => el.closest('li').getAnimations({subtree:true}).length > 0")
            logos = page.locator(".collab-logos")
            logos.scroll_into_view_if_needed()
            page.wait_for_function("""() => document.querySelector('.collab-logos')
                .getAnimations({subtree:true}).length === 8""")
            page.emulate_media(reduced_motion="reduce")
            page.wait_for_function("() => !document.querySelector('#snack-universe').classList.contains('drifting')")
            page.wait_for_function("""() => !document.querySelector('.collab-logos')
                .getAnimations({subtree:true}).length""")
        diagrams = page.locator(".research-layout button")
        assert diagrams.count() == 4
        page.wait_for_function("""() => [...document.querySelectorAll('.research-layout use')]
            .every(layer => layer.getBBox().width > 0)""")
        page.wait_for_function("() => document.querySelector('.research-layout button').disabled")
        if width in (390, 1440):
            page.emulate_media(reduced_motion="no-preference")
            page.wait_for_function("() => !document.querySelector('.research-layout button').disabled")
            for diagram in diagrams.all():
                diagram.scroll_into_view_if_needed()
                if width == 390:
                    diagram.tap()
                else:
                    diagram.press("Enter")
                assert diagram.evaluate("el => el.getAnimations({subtree:true}).length > 0")
            page.get_by_role("button", name="Use Spectrum").tap()
            assert page.locator(".mix-board output img").evaluate("el => el.getAnimations().length > 0")
            page.emulate_media(reduced_motion="reduce")
            page.wait_for_function("() => document.querySelector('.research-layout button').disabled")
            assert page.locator(".mix-board").evaluate("el => !el.getAnimations({subtree:true}).length")
        cards = page.locator("#featured-projects .card")
        assert cards.count() == 3
        for images, count in (("#featured-projects img", 3), (".mix-source img", 6)):
            art = page.locator(images)
            assert art.count() == count
            assert art.evaluate_all("""async images => {
                await Promise.all(images.map(img => { img.loading = 'eager'; return img.decode(); }));
                return images.every(img => img.naturalWidth > 0);
            }""")
        assert not page.locator('main a[href*="azimuth"]').count()
        worlds = page.locator("#snack-universe a")
        assert set(worlds.evaluate_all("items => items.map(a => a.getAttribute('href'))")) == {
            "/work/", "/journal/", "/lab/", "/studio/", "/approach/"
        }
        for name in ("Work", "Journal", "Snack Lab", "Studio", "Approach"):
            assert universe.get_by_role("link", name=name, exact=True).count() == 1
        for item in cards.all() + worlds.all():
            rect = item.bounding_box()
            assert rect and rect["x"] >= 0 and rect["x"] + rect["width"] <= width + 1
        if hinge == "vertical":
            for item in page.locator("#featured-projects .card, .capability-band li, .process-band li, "
                                     ".mix-board, .research-layout article, #snack-universe a, "
                                     ".diner-copy, .collab-logos img, .footer-links, .orbit-signup").all():
                rect = item.bounding_box()
                assert rect["x"] >= 574 or rect["x"] + rect["width"] <= 540, item.inner_text()
        if width in (390, 1440):
            universe.get_by_role("link", name="Studio", exact=True).tap()
            page.wait_for_url(origin + "/studio/")
            assert page.locator(".scene-name").text_content().startswith("Donut Singularity")
            page.go_back()
        page.locator('#snack-universe a[href="/lab/"]').tap()
        page.wait_for_url(origin + "/lab/")
        page.go_back()
        page.get_by_role("button", name="Use Portrait").tap()
        preview = page.locator(".mix-board output img")
        assert preview.get_attribute("src").endswith("/mix-portrait.webp")
        assert page.locator('.mix-source[aria-pressed="true"]').get_attribute("data-source") == "portrait"
        page.get_by_role("button", name="Use Neon").press("Enter")
        assert preview.get_attribute("src").endswith("/mix-shoe.webp")
        page.get_by_label("Color mapping").uncheck()
        assert preview.evaluate("img => img.style.getPropertyValue('--gray')") == "1"
        if width <= 700:
            for control in page.locator(".mix-settings label").all():
                assert control.bounding_box()["height"] >= 44
        page.goto(origin + "/work/")
        page.evaluate("document.fonts.ready")
        assert page.locator("[data-ring-hero] canvas.scene-art").count() == 1
        page.locator("[data-ring-hero] img").evaluate("img => img.decode()")
        for image in page.locator(".work-sky img").all():
            image.scroll_into_view_if_needed()
            image.evaluate("img => img.decode()")
        assert page.locator(".work-sky").evaluate("""sky => {
            const left = document.querySelector("[data-ring-hero] h1").getBoundingClientRect().left;
            return ["#work-title", ".project-feature", "#products-title", ".product-card"].every(selector =>
                Math.abs(sky.querySelector(selector).getBoundingClientRect().left - left) < 1);
        }""")
        worlds = ["Habitat", "Dead Hand", "Infinite Suite"]
        products = ["Ascent", "CanDo Workout", "Peel"]
        for label, titles in (("Worlds", worlds), ("Products", products), ("All", worlds + products)):
            page.locator(".filters").get_by_role("button", name=label, exact=True).click()
            visible = page.locator(".project-feature:visible h3").all_inner_texts()
            assert sorted(text.removesuffix("↗").strip() for text in visible) == sorted(titles)
        page.locator('.work-glide a[href="#product-families"]').click()
        page.wait_for_url(origin + "/work/#product-families")
        products = page.locator(".product-card")
        assert products.count() == 5, "Work collection is missing a product"
        assert products.nth(1).get_attribute("href") == "/work/smore/"
        assert products.nth(1).locator("h3").inner_text().startswith("S’more")
        assert products.locator(".spacewalker img").count() == 1
        if width >= 941 and not hinge:
            tops = products.locator("h3").evaluate_all("els => els.map(el => el.getBoundingClientRect().top)")
            assert max(tops) - min(tops) < 1, tops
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
