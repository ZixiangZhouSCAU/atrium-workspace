"""Run with a local Vite server and Python Playwright. All API calls use isolated fixtures."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    data = {
        "dashboard": {"userName":"小林","activeProjects":[]},
        "profile": {"name":"小林","skills":["Python"],"education":[],"projects":[]},
        "job_applications": [
            dict(id=1, company="云岭科技", position="研发工程师", stage="prepare", archived=0, jdText="Python"),
            dict(id=2, company="山海实验室", position="算法实习生", stage="interview", interviewAt="2030-09-20", archived=0),
            dict(id=3, company="青竹", position="产品经理", stage="offer", archived=0, scores={"发展":8}),
        ],
        "offer_criteria":[dict(id=1,name="发展",weight=100)]
    }
    def respond(route):
        key = route.request.url.split("/api/")[1].split("?")[0]
        if route.request.method == "POST" and key == "job_applications":
            job = dict(route.request.post_data_json, id=4, archived=False)
            data[key].append(job)
            return route.fulfill(json=job)
        if route.request.method == "PATCH" and key.startswith("job_applications/"):
            job = next(j for j in data["job_applications"] if j["id"] == int(key.split("/")[1]))
            job.update(route.request.post_data_json)
            return route.fulfill(json=job)
        route.fulfill(json=data.get(key, []))
    page.route("**/api/**", respond)
    page.goto(os.getenv("ATRIUM_URL","http://localhost:5173") + "/#career")
    expect(page.get_by_text("下一步",exact=True).first).to_be_visible(timeout=2500)
    page.set_default_timeout(3500)
    def button(label):
        return page.get_by_role("button", name=label, exact=True).first

    for width in (1280, 390, 360):
        page.set_viewport_size({"width":width, "height":830})
        for name in ("投递跟进", "探索方向", "简历定制", "录用决策"):
            button(name).click()
            page.wait_for_timeout(200)
            if os.getenv("CAREER_PREVIEW"):
                page.screenshot(path=os.path.join(os.environ["CAREER_PREVIEW"],f"{width}-{name}.png"))
            assert page.evaluate("document.body.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth"), (width,name)
    button("投递跟进").click()
    button("查看简历").click()
    expect(page.locator(".atrium-control:visible").first).to_have_attribute("data-value", "2")
    button("投递跟进").click()
    button("添加岗位").click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("公司或实验室").fill("晨光")
    dialog.get_by_label("岗位或项目").fill("开发")
    dialog.get_by_label("岗位描述").fill("Python")
    button("保存投递").click()
    expect(page.get_by_role("button", name="更改投递阶段 晨光")).to_be_visible()
    new_stage = page.get_by_role("button", name="更改投递阶段 晨光")
    new_stage.click()
    page.locator('[role="option"][data-value="applied"]').click()
    expect(new_stage).to_have_attribute("data-value", "applied")
    new_stage.click()
    page.locator('[role="option"][data-value="interview"]').click()
    dialog.get_by_label("面试日期").fill("2030-06-01")
    button("保存投递").click()
    expect(new_stage).to_have_attribute("data-value", "interview")
    assert data["job_applications"][-1]["jdText"] == "Python"
    assert data["job_applications"][-1]["appliedAt"]
    expect(page.locator(".pipe-focus")).to_contain_text("2030-06-01")
    page.get_by_role("button", name="归档 晨光").click()
    expect(new_stage).to_have_count(0)
    page.get_by_role("button", name="已归档").click()
    page.get_by_role("button", name="恢复 晨光").click()
    page.locator(".pipe-controls").get_by_role("button", name="全部").click()
    expect(new_stage).to_have_attribute("data-value", "interview")
    button("录用决策").click()
    rating = page.get_by_label("青竹 · 产品经理 发展")
    rating.fill("9")
    rating.press("Enter")
    expect(page.get_by_label("加权分 青竹")).to_have_text("9.00")
    button("探索方向").click()
    for tool in ("分析岗位","职业路线","我的技能"):
        button(tool).click()
        assert page.evaluate("document.querySelector('main').scrollWidth <= innerWidth"), tool
    page.goto(os.getenv("ATRIUM_URL","http://localhost:5173") + "/#career/job_applications/1")
    expect(page.locator(".pipe-focus")).to_contain_text("云岭科技")
    button("定制简历").click()
    expect(page.locator(".atrium-control:visible").first).to_have_attribute("data-value", "1")
    button("按岗位匹配技能").click()
    expect(dialog.locator("textarea")).to_have_value("Python")
    page.keyboard.press("Escape")
    with page.expect_download() as download:
        button("导出网页版简历").click()
    assert download.value.suggested_filename.endswith(".html")
    data["job_applications"] = []
    page.reload()
    expect(page.locator(".career-pipeline .atrium-empty")).to_be_visible()
    print("Career workflow passed")
