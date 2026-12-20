"""Run after npm run build with Python Playwright. Uses an isolated SQLite database."""
import os
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect


def run(browser, base):
    page = browser.new_page()
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    assert page.request.post(base + "/api/projects", data=dict(
        title="Wetlands", category="Research", markdown="# Wetlands")).ok
    page.goto(base)
    for width in [1400, 390, 360]:
        page.set_viewport_size(dict(width=width, height=840))
        for route in ["home", "projects", "journal", "papers", "vault", "vault/growth", "friends", "finance", "career"]:
            page.goto(base + "/#" + route)
            main = page.locator("main")
            expect(main).to_be_visible()
            page.wait_for_function("() => document.querySelector('main')?.innerText.trim().length > 5")
            page.wait_for_timeout(350)
            assert main.evaluate("e => e.scrollWidth <= e.clientWidth"), (width, route)
        if width < 769:
            page.locator(".mobile-menu-btn").click()
        page.locator(".hub-entry").click()
        if width == 1400:
            page.locator(".hub-import > summary").click()
            for index, filename, content, table in [
                (1, "Lab.md", b"Sampling plan", "journal_entries"),
                (2, "Library.json", b'[{"title":"Canopy","type":"article-journal","DOI":"10.1234/example"}]', "papers")
            ]:
                file = dict(name=filename, mimeType="text/plain", buffer=content)
                picker = page.locator(".hub-file-pickers input").nth(index)
                picker.set_input_files(file)
                checkbox = page.locator(".hub-import-list input")
                expect(checkbox).to_be_checked()
                with page.expect_response(lambda r: r.url.endswith("/api/"+table) and r.request.method=="POST") as response:
                    page.locator(".hub-import button").last.click()
                assert response.value.ok
                expect(checkbox).to_have_count(0)
                picker.set_input_files(file)
                expect(checkbox).to_be_disabled()
            page.locator(".hub-import > summary").click()
        page.locator(".hub-search input").fill("Wetlands")
        if width == 1400 and os.getenv("ATRIUM_PREVIEWS"):
            page.wait_for_timeout(400)
            page.screenshot(path="docs/screenshots/hub.png")
        page.locator(".hub-row button").first.click()
        page.locator(".hub-content > .button").last.click()
        expect(page.locator(".knowledge-ai textarea")).to_be_visible()
        send = page.locator(".ai-input .primary")
        if width == 390 and os.getenv("ATRIUM_PREVIEWS"):
            page.wait_for_timeout(400)
            page.screenshot(path="docs/screenshots/assistant.png")
        send.click()
        expect(page.locator(".ai-msg.user")).to_have_count(0)
        with page.expect_request("**/api/assistant/chat") as request:
            send.click()
        payload = request.value.post_data_json
        assert payload["scoped"] and payload["sources"] == ["Wetlands"]
        reply = page.locator(".ai-msg.bot").last
        expect(reply).to_contain_text("Wetlands")
        reply.locator("button").click()
        expect(reply.locator("a")).to_be_visible()
        reply.locator("a").click()
        expect(page.locator(".knowledge-ai")).not_to_be_visible()
        assert "#journal/" in page.url
        page.reload()
        page.locator("header .search").click()
        page.locator(".cp-field input").fill("Wetlands")
        page.locator(".cp-actions button").first.click()
        expect(page.locator(".knowledge-ai textarea")).to_have_value("Wetlands")
        page.locator(".knowledge-ai .ai-head button").last.click()
        page.keyboard.press("Control+,")
        tabs = page.locator(".settings-nav button")
        expect(tabs).to_have_count(6)
        for i in range(6):
            tabs.nth(i).click()
            expect(tabs.nth(i)).to_have_attribute("aria-pressed", "true")
        page.keyboard.press("Escape")
        page.reload()
    assert not errors, errors

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        env = dict(os.environ, NODE_ENV="test", GRADOS_DATA=folder, ATRIUM_EMPTY_INIT="1", ATRIUM_CLOUD="0")
        server = subprocess.Popen(["node", "--import", "tsx", "--input-type=module", "-e",
            """import {app} from './server/index.ts';
            const s=app.listen(0,'127.0.0.1',()=>console.log(s.address().port))"""],
            env=env, stdout=subprocess.PIPE, text=True)
        try:
            base = "http://127.0.0.1:" + str(int(server.stdout.readline()))
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
            run(browser, base)
            print("Knowledge workflow passed")
        finally:
            server.terminate()
            server.wait()
