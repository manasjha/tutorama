"""Browser regression and review captures for the isolated Tutorama V2 export."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:3195")
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--axe", type=Path)
parser.add_argument("--engine", choices=("chromium", "webkit"), default="chromium")
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
shots = args.output / "screenshots"
shots.mkdir(exist_ok=True)
report = {"engine": args.engine, "checks": [], "screenshots": [], "axe": [], "errors": [], "requests_outside_preview": []}
origin = urlsplit(args.url).netloc
VIEWPORTS = [(360, 800), (390, 844), (768, 1024), (1440, 900)]


def check(condition, fact):
    assert condition, fact
    report["checks"].append(fact)


def open_page(browser, w=390, h=844, mobile=False, reduced="no-preference"):
    ctx = browser.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, reduced_motion=reduced)
    page = ctx.new_page()
    page.set_default_timeout(7000)
    page.on("pageerror", lambda error: report["errors"].append(str(error)))
    def track(request):
        if urlsplit(request.url).netloc != origin or request.method not in ("GET", "HEAD"):
            report["requests_outside_preview"].append([request.method, request.url])
    page.on("request", track)
    response = page.goto(args.url, wait_until="networkidle")
    assert response and response.status == 200
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    return ctx, page


def nav(page, label):
    page.get_by_role("navigation", name="Preview compositions").get_by_role("button", name=label, exact=True).click()
    expect(page.get_by_role("heading", level=1)).to_be_visible()


def scene(page, label):
    page.get_by_label("Preview state", exact=True).select_option(label=label)
    expect(page.get_by_role("heading", level=1)).to_be_visible()


def no_overflow(page, key):
    values = page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
    check(values[0] <= values[1] + 1, f"{key}: document fits {values[1]}px (scroll width {values[0]}px)")


def hit(locator, description):
    locator.scroll_into_view_if_needed()
    check(locator.evaluate("""el => {
      const r=el.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
      return r.height>=43.5 && y>=0 && y<innerHeight && el.contains(document.elementFromPoint(x,y));
    }"""), description)


def capture(page, width, key, full=True):
    if args.engine != "chromium":
        return
    page.evaluate("document.fonts.ready.then(() => true)")
    if width >= 768:
        page.mouse.move(width - 2, 2)
    page.evaluate("window.scrollTo(0,0)")
    page.wait_for_timeout(220)
    name = f"{width}-{key}.png"
    page.screenshot(path=shots / name, full_page=full, animations="disabled")
    report["screenshots"].append(name)


def audit(page, label):
    if not args.axe:
        return
    page.add_script_tag(path=args.axe)
    result = page.evaluate("""async ()=> {
      const result=await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']});
      return {rules:result.passes.length,version:axe.version,failures:result.violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>n.target)}))};
    }""")
    report["axe"].append({"state": label, **result})


def show_viewports(browser):
    for w, h in VIEWPORTS:
        ctx, page = open_page(browser, w, h, mobile=w < 500)
        for target, state, name in [
            ("Landing", None, "landing"), ("Onboarding", None, "onboarding"), ("Booking", None, "topics"),
            ("Booking", "Available times", "schedule"), ("Booking", "Held time", "recommendation"),
            ("Booking", "Checkout unavailable", "checkout"), ("Booking", "Confirmed class", "confirmation"),
            ("Parent home", None, "returning-home"), ("Parent home", "First-class offer", "first-home"),
        ]:
            nav(page, target)
            if state:
                scene(page, state)
            no_overflow(page, f"{w}/{name}")
            action_names = {"landing":"Get started","onboarding":"Continue","topics":"Continue to timing",
                            "schedule":"Review tutor","recommendation":"Review class","checkout":"Checkout unavailable",
                            "confirmation":"Back to parent home","returning-home":"Book another class","first-home":"Book the first class"}
            hit(page.locator("main").get_by_role("button", name=action_names[name], exact=True), f"{w}/{name}: primary action has a visible, unobscured center and 44px target")
            capture(page, w, name)
            if w in (390, 1440) and name == "landing":
                capture(page, w, "landing-viewport", False)
            if w in (390, 1440):
                audit(page, f"{w}/{name}")
        if w in (390, 1440):
            nav(page, "Landing")
            page.get_by_label("Typography").select_option("b")
            expect(page.locator(".v2")).to_have_attribute("data-font", "b")
            expect(page.get_by_role("heading", level=1)).to_have_css("font-family", re.compile(r"newsreader", re.I))
            page.evaluate("document.fonts.ready.then(()=>true)")
            font_loads = page.evaluate("""() => [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family)""")
            check(any("newsreader" in f.lower() for f in font_loads) and any("manrope" in f.lower() for f in font_loads), f"{w}: candidate B serif and sans loaded locally")
            capture(page, w, "landing-type-b")
            nav(page, "Onboarding")
            capture(page, w, "onboarding-type-b")
        ctx.close()


def interactions(browser):
    ctx, page = open_page(browser, mobile=True)
    page.keyboard.press("Tab")
    expect(page.get_by_role("link", name="Skip to preview")).to_be_focused()
    check(page.evaluate("getComputedStyle(document.activeElement).outlineWidth")== "2px", "Keyboard focus paints the scoped 2px outline")
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    nav(page, "Onboarding")
    page.get_by_role("button", name="Continue", exact=True).click()
    name = page.get_by_label("Student name")
    expect(name).to_be_focused()
    expect(name).to_have_attribute("aria-invalid", "true")
    check("setup-name-error" in (name.get_attribute("aria-describedby") or ""), "First invalid field receives focus and an associated error")
    audit(page, "onboarding validation")
    name.fill("Mira Ananya Venkataraman Srinivasan")
    page.get_by_label("Class", exact=True).select_option("8")
    page.get_by_label("School board").select_option("CBSE")
    page.get_by_role("button", name="Continue", exact=True).click()
    expect(page.get_by_role("heading", level=1)).to_have_text("What should we focus on?")
    page.get_by_role("checkbox", name="Maths").check()
    expect(page.get_by_label("Maths confidence")).to_be_visible()
    page.get_by_label("Learning goal").select_option(index=1)
    page.get_by_text("Add learning context (optional)", exact=True).click()
    page.get_by_label("What would help your child?").fill("Synthetic context")
    capture(page, 390, "onboarding-preferences")
    page.get_by_role("button", name="Back", exact=True).click()
    expect(name).to_have_value("Mira Ananya Venkataraman Srinivasan")
    page.get_by_role("button", name="Continue", exact=True).click()
    expect(page.get_by_role("checkbox", name="Maths")).to_be_checked()
    page.get_by_role("button", name="Continue", exact=True).click()
    expect(page.get_by_text("Synthetic context", exact=True)).to_be_visible()
    page.get_by_role("button", name="Open parent home").click()
    expect(page.get_by_role("heading", name="Start with one home class.")).to_be_visible()
    check(True, "Onboarding progressive controls, Back retention, review, and first-class home")

    page.get_by_role("button", name="Book the first class").click()
    page.get_by_role("button", name="Continue to timing").click()
    expect(page.get_by_label("Search topics")).to_be_focused()
    page.get_by_label("Search topics").fill("zzzz")
    expect(page.get_by_text("No topics found", exact=True)).to_be_visible()
    capture(page, 390, "no-topics")
    page.get_by_role("button", name="Clear search").click()
    page.get_by_role("checkbox", name=re.compile("Linear Equations")).check()
    page.get_by_role("checkbox", name=re.compile("Rational Numbers")).check()
    expect(page.get_by_role("checkbox", name=re.compile("Quadrilaterals"))).to_be_disabled()
    page.get_by_role("button", name="Continue to timing").click()
    page.get_by_role("button", name="Sunday, 20 December").click()
    expect(page.get_by_text("No times available", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Review tutor")).to_be_disabled()
    capture(page, 390, "unavailable-times")
    page.get_by_role("button", name="Friday, 18 December").click()
    page.get_by_role("radio", name=re.compile("5:30 pm")).check()
    page.get_by_role("button", name="Review tutor").click()
    expect(page.get_by_text("Time held", exact=True)).to_be_visible()
    page.get_by_role("button", name="Review class").click()
    expect(page.get_by_role("button", name="Checkout unavailable")).to_be_disabled()
    expect(page.get_by_text("₹199", exact=True)).to_have_count(2)
    check(True, "Topic limit, no results, availability changes, held appointment and disabled checkout")

    scene(page, "Expired hold")
    expect(page.get_by_text("Your hold has expired")).to_be_visible()
    capture(page, 390, "expired-hold")
    page.get_by_role("radio", name=re.compile("4:00 pm")).check()
    expect(page.get_by_role("button", name="Review tutor")).to_be_enabled()
    scene(page, "Slow availability and retry")
    expect(page.get_by_role("status", name="").get_by_text("Checking availability…")).to_be_visible()
    capture(page, 390, "loading")
    page.get_by_role("button", name="Retry availability").click()
    expect(page.get_by_role("button", name="Friday, 18 December")).to_be_visible()
    check(True, "Slow loading, error, retry and expired hold recovery")
    for label, title, file in [
        ("Payment pending", "Waiting for payment confirmation", "payment-pending"),
        ("Payment failed", "Payment was unsuccessful", "payment-failed"),
        ("Regular class receipt", "Checkout is currently unavailable", "regular-receipt"),
    ]:
        scene(page, label)
        expect(page.get_by_text(title, exact=True)).to_be_visible()
        capture(page, 390, file)
        audit(page, file)
    scene(page, "Payment failed")
    page.get_by_role("button", name="Check payment status").click()
    expect(page.get_by_role("button", name="Checking status…")).to_be_disabled()
    expect(page.get_by_role("button", name="Check payment status")).to_be_enabled()
    nav(page, "Parent home")
    scene(page, "Awaiting tutor")
    expect(page.get_by_text("Awaiting tutor assignment", exact=True)).to_be_visible()
    capture(page, 390, "awaiting-tutor")
    page.get_by_role("button", name="Component states").click()
    expect(page.get_by_role("button", name="Dismiss sample message")).to_be_visible()
    page.get_by_role("button", name="Dismiss sample message").click()
    expect(page.get_by_text("Status feedback")).to_have_count(0)
    audit(page, "components")
    check(True, "Payment states, busy guard, awaiting tutor and labelled icon interaction")
    ctx.close()


def reflow(browser):
    ctx, page = open_page(browser, 1440, 900, reduced="reduce")
    check(page.evaluate("getComputedStyle(document.querySelector('.v2')).getPropertyValue('--v2-speed').trim()") in ("0ms", "0s"), "Reduced motion sets V2 transition duration to 0ms")
    page.add_style_tag(content="html { zoom: 2; }")
    for target in ("Landing", "Onboarding", "Booking", "Parent home"):
        nav(page, target)
        no_overflow(page, "200% CSS zoom " + target)
    ctx.close()

    ctx, page = open_page(browser, 390, 410, mobile=True)
    nav(page, "Onboarding")
    scene(page, "Long student name")
    page.add_style_tag(content="html { font-size:125% }")
    expect(page.get_by_label("Student name")).to_have_value("Mira Ananya Venkataraman Srinivasan")
    page.get_by_label("Student name").focus()
    hit(page.get_by_role("button", name="Continue", exact=True), "Short-height keyboard proxy and 125% text: onboarding action reachable")
    no_overflow(page, "Short-height keyboard proxy")
    nav(page, "Booking")
    scene(page, "Long topic")
    page.get_by_role("checkbox", name=re.compile("multi-step word problems")).check()
    no_overflow(page, "Long topic with 125% text")
    scene(page, "Checkout unavailable")
    hit(page.get_by_role("button", name="Checkout unavailable"), "Short-height checkout action remains reachable without overlap")
    ctx.close()


try:
    with sync_playwright() as p:
        engine = getattr(p, args.engine)
        browser = engine.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"]) if args.engine == "chromium" else engine.launch()
        report["browser_version"] = browser.version
        show_viewports(browser)
        interactions(browser)
        reflow(browser)
        browser.close()
    check(not report["requests_outside_preview"], "All observed network traffic was read-only and same-origin")
    check(not report["errors"], "No uncaught browser exceptions")
    check(not any(result["failures"] for result in report["axe"]), "No axe-core violations in sampled states")
except Exception as exc:
    report["failure"] = str(exc)
    raise
finally:
    (args.output / f"playwright-{args.engine}.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"{args.engine}: {len(report['checks'])} checks, {len(report['screenshots'])} captures, {len(report['axe'])} axe samples")
