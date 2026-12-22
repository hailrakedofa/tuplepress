"""Optional second-engine smoke test. Uses an installed Playwright Firefox build, offline."""
import json,os,pathlib
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
seen=[];errors=[];checks=0
def check(condition):
    global checks
    assert condition
    checks+=1
with sync_playwright() as pw:
    opts={"headless":True}
    if os.environ.get("FIREFOX_BIN"):opts["executable_path"]=os.environ["FIREFOX_BIN"]
    browser=pw.firefox.launch(**opts);version=browser.version
    ctx=browser.new_context(viewport={"width":1280,"height":800},accept_downloads=True)
    ctx.set_offline(True);ctx.on("request",lambda r:seen.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)));page.goto((root/"index.html").as_uri())
    check(page.title()=="Waypost Registry · Tuplepress");check(page.locator(".entry").count()==7)
    check("record((uint32" in page.locator("#signature").text_content())
    page.locator("#compareBtn").click();check(page.locator(".variant-row").count()==2)
    page.locator(".variant-row:not(:disabled)").click();check(page.locator("#signature").text_content()=="record(uint32)")
    page.locator("#outBtn").click();check(json.loads(page.locator("#sample").text_content())==[False])
    page.locator("#search").fill("north");check(page.locator(".entry").count()==2)
    page.locator("#openBtn").click();page.locator("#paste").fill("not JSON");page.locator("#importBtn").click()
    check("Invalid JSON" in page.locator("#importErr").text_content())
    page.locator("#paste").fill('[{"type":"event","name":"Mark","inputs":[{"type":"bytes4","name":"flag","indexed":true}]}]')
    page.locator("#importBtn").click();check(page.locator("#entryName").text_content()=="Mark")
    check(page.locator("#tree .indexed").count()==1);check(not page.locator("#outBtn").is_visible())
    with page.expect_download() as e:page.locator("#exportBtn").click()
    d=e.value;check(d.suggested_filename=="pasted-interface-abi-guide.md");check("Mark(bytes4)" in pathlib.Path(d.path()).read_text())
    page.set_viewport_size({"width":360,"height":780});check(page.locator("#toggleIndex").is_visible());check(page.evaluate("document.documentElement.scrollWidth===document.documentElement.clientWidth"))
    page.locator("#openBtn").click();page.locator("#demoBtn").click();check(page.locator("#sourceTag").text_content()=="Demo")
    ctx.close();browser.close();check(not seen);check(not errors)
    print(json.dumps({"engine":"Firefox","browser":version,"checks":checks,"externalRequests":len(seen),"pageErrors":len(errors)}))
