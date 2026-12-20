"""Start Vite, then run with Python Playwright. The API uses a temporary SQLite workspace."""
import os
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect


def run(browser, base):
    page = browser.new_page()
    page.set_default_timeout(3500)
    page.route("**/api/**", lambda route: route.continue_(url=base + "/api/" + route.request.url.split("/api/")[1]))
    url = os.environ.get("ATRIUM_URL", "http://localhost:5173") + "/#projects"
    response = page.request.post(base + "/api/projects", data=dict(
        title="湿地调查", category="Research", markdown="# 湿地调查\n\n## 采样\n- 河岸",
        nodeNotes={"采样":"东岸","湿地调查":"根笔记"}, progress=35))
    assert response.ok
    project = response.json()
    for i, (name, category, status) in enumerate([
        ("校园导览小程序","Engineering","active"), ("空间数据分析","Study Track","learning"),
        ("城市更新调研","Research","paused"), ("毕业设计选题","Research","completed")]):
        assert page.request.post(base+"/api/projects",data=dict(title=name, category=category,
            status=status, progress=[65,42,20,100][i], markdown="# "+name)).ok
    page.goto(url)
    link = page.locator('main a[href="#projects/' + str(project["id"]) + '"]').first
    expect(link).to_be_visible(timeout=3000)
    main = page.get_by_role("main")
    def button(name):
        return main.get_by_role("button", name=name, exact=True)
    def snapshot(name):
        page.wait_for_timeout(360)
        if os.getenv("PROJECT_PREVIEW"):
            page.screenshot(path=os.path.join(os.environ["PROJECT_PREVIEW"], name+".png"))
        assert page.evaluate("document.body.scrollWidth<=innerWidth && document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth"), name
    def saved():
        return next(x for x in page.request.get(base+"/api/projects").json() if x["id"]==project["id"])
    for width in [1280,390,360]:
        page.set_viewport_size({"width":width, "height":830})
        snapshot("proj-list-"+str(width))
    main.get_by_label("搜索项目").fill("湿地")
    link.click()
    page.get_by_text("采样",exact=True).first.click()
    main.locator(".sy-input").fill("## 水质采样")
    main.get_by_label("返回项目列表").click()
    link.click()
    expect(main.get_by_text("水质采样",exact=True)).to_be_visible()
    assert saved()["nodeNotes"]["水质采样"]=="东岸"
    button("思维导图").click()
    main.get_by_text("水质采样",exact=True).first.click()
    button("节点笔记").click()
    dialog=page.get_by_role("dialog")
    dialog.get_by_label("笔记内容 水质采样").fill("先看东岸")
    snapshot("proj-notes")
    page.keyboard.press("Escape")
    button("添加子节点").click()
    dialog.get_by_label("节点名称").fill("记录水温")
    dialog.get_by_role("button",name="确定").click()
    expect(main.get_by_text("记录水温",exact=True)).to_be_visible()
    snapshot("proj-map")
    page.set_viewport_size({"width":1280,"height":830})
    button("双栏").click()
    snapshot("proj-split")
    assert saved()["nodeNotes"]["水质采样"]=="先看东岸"
    assert "记录水温" in saved()["markdown"]
    button("项目设置").click()
    dialog.get_by_label("项目名称").fill("湿地监测")
    dialog.get_by_role("button", name="项目状态").click()
    page.locator('[role="option"][data-value="completed"]').click()
    dialog.get_by_role("button",name="保存设置").click()
    expect(dialog).to_have_count(0)
    assert saved()["progress"]==100
    assert saved()["markdown"].startswith("# 湿地监测\n\n## 水质采样")
    assert saved()["nodeNotes"]["湿地监测"]=="根笔记"
    main.get_by_label("返回项目列表").click()
    button("新建项目").click()
    dialog.get_by_label("项目名称").fill("新任务")
    dialog.get_by_role("button",name="创建并打开").click()
    expect(main.locator(".sy-h1")).to_contain_text("新任务")
    button("添加待办").click()
    main.locator(".sy-input").fill("- [ ] 提交报告")
    main.locator(".sy-input").press("Escape")
    main.get_by_role("checkbox", name="提交报告").check()
    expect(main.get_by_role("checkbox", name="提交报告")).to_be_checked()
    # Discard one write at the network boundary, then retry the same draft.
    page.route("**/api/projects/*", lambda route: route.abort(),times=1)
    expect(button("保存失败，重试")).to_be_visible()
    button("保存失败，重试").click()
    expect(main.get_by_text("已保存",exact=True)).to_be_visible()
    page.reload()
    expect(main.get_by_role("checkbox", name="提交报告")).to_be_checked()
    page.goto(url+"/"+str(project["id"])+"/n-1")
    expect(main.locator(".pm-node[aria-pressed=true]")).to_have_text("水质采样")
    page.goto(url+"/99999")
    expect(main.get_by_text("未找到该项目")).to_be_visible()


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
            print("Project workflow passed")
        finally:
            server.terminate()
            server.wait()
