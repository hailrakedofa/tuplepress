"""Local browser acceptance test. Set CHROMIUM_BIN and optionally AXE_PATH.
Run from any directory with Python Playwright; screenshots go to --out.
All exercise data are synthetic; the page is opened from file:// with networking offline.
"""
import argparse, json, os, pathlib, tempfile
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser()
parser.add_argument("--out",type=pathlib.Path,default=ROOT/".test-output")
args=parser.parse_args();args.out.mkdir(parents=True,exist_ok=True)
passed=[]; axe_results=[]; external=[]; errors=[]
def ck(name,value):
    if not value: raise AssertionError(name)
    passed.append(name)
def energy(page):
    return page.evaluate("({doc:document.documentElement.scrollWidth,win:document.documentElement.clientWidth})")
def screen(page,name): page.screenshot(path=str(args.out/(name+".png")),animations="disabled")
def audit(page,name):
    ax=os.environ.get("AXE_PATH")
    if not ax: return
    if not page.evaluate("!!window.axe"): page.add_script_tag(path=ax)
    report=page.evaluate("async()=>{let r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return {version:axe.version,hits:r.violations.map(x=>({id:x.id,targets:x.nodes.map(n=>n.target)}))}}")
    axe_results.append({"state":name,**report});ck("axe "+name+" "+str(report["hits"]),not report["hits"])
def select_entry(p,name):
    p.locator(".entry").filter(has=p.locator(".entry-main",has_text=name)).first.click()
def saved(page,selector):
    with page.expect_download() as event: page.locator(selector).click()
    d=event.value
    return d.suggested_filename,pathlib.Path(d.path()).read_text()
def import_text(p,text):
    if not p.locator("#importDlg").is_visible():p.locator("#openBtn").click()
    p.locator("#paste").fill(text);p.locator("#importBtn").click()
def configure(context):
    context.set_offline(True)
    context.on("request",lambda req:external.append(req.url) if req.url.startswith(("http:","https:","ws:","wss:")) else None)
def observed(p):
    p.on("pageerror",lambda e:errors.append(str(e)))
with sync_playwright() as pw:
    exe=os.environ.get("CHROMIUM_BIN")
    opts={"headless":True,"args":["--disable-dev-shm-usage","--disable-background-networking","--disable-component-update","--disable-crash-reporter"]}
    if exe:opts["executable_path"]=exe
    browser=pw.chromium.launch(**opts);version=browser.version
    ctx=browser.new_context(viewport={"width":1440,"height":980},accept_downloads=True)
    configure(ctx);page=ctx.new_page();observed(page);page.goto((ROOT/"index.html").as_uri())
    ck("offline file opens",page.title()=="Waypost Registry · Tuplepress")
    ck("demo label",page.locator("#sourceTag").text_content()=="Demo");ck("seven source entries",page.locator(".entry").count()==7)
    exact="record((uint32,(int32,int32),string[])[],bytes8)"
    ck("exact demo signature",page.locator("#signature").inner_text()==exact)
    ck("distinct variant message","Compare 2 overloads" in page.locator("#badges").inner_text())
    ck("all named nested fields",all(k in page.locator("#tree").inner_text() for k in ["stops","stationId","fix","north","east","callsigns","notebook"]))
    sample=[[[ "0",["0","0"],["sample"] ]],"0x0000000000000000"]
    ck("demo positional example",json.loads(page.locator("#sample").inner_text())==sample)
    ck("documents placeholder semantics","Illustrative" in page.locator("#sampleNote").inner_text())
    screen(page,"desktop");audit(page,"desktop inputs")
    p0=page.locator("#tree summary").first;p0.focus();p0.press("Enter");ck("keyboard collapses tuple",not page.locator("#tree").get_by_text("north",exact=True).is_visible());p0.press("Enter")
    ck("keyboard expands tuple",page.locator("#tree").get_by_text("north",exact=True).is_visible())
    page.locator("#arrays").select_option("0");ck("genuinely empty dynamic array",json.loads(page.locator("#sample").inner_text())==[[],"0x"+"00"*8])
    name,data=saved(page,"#saveJson");ck("download selected JSON matches visible values",json.loads(data)==[[],"0x"+"00"*8]);ck("download names direction and entry",name=="waypost-registry-01-record-inputs.json")
    page.locator("#outBtn").click();ck("return values distinct",json.loads(page.locator("#sample").inner_text())==["0","0x00000000"]);ck("not a dynamic output",page.locator("#arrays").is_disabled())
    ck("pressed direction accessible",page.locator("#outBtn").get_attribute("aria-pressed")=="true");name,data=saved(page,"#saveJson");ck("output export",name.endswith("-outputs.json") and json.loads(data)==["0","0x00000000"])
    page.locator("#compareBtn").click();ck("overload comparison opens",page.locator("#compareDlg").is_visible());audit(page,"overload comparison");page.locator("#compareDlg").screenshot(path=str(args.out/"overloads.png"),animations="disabled")
    ck("all variants shown with one selected",page.locator(".variant-row").count()==2 and page.locator(".variant-row:disabled").count()==1)
    ck("first differing argument explained","Input [0] changes from (uint32,(int32,int32),string[])[] to uint32." in page.locator("#compareRows").inner_text())
    page.locator(".variant-row:not(:disabled)").click();ck("comparison switches exactly the chosen entry",page.locator("#signature").inner_text()=="record(uint32)" and not page.locator("#compareDlg").is_visible())
    page.locator(".entry").nth(1).click();ck("second overload selectable",page.locator("#signature").inner_text()=="record(uint32)")
    page.locator("#search").fill("north");ck("search includes nested outputs",page.locator(".entry").count()==2)
    page.locator("#search").fill("unmatched-x");ck("no results view",page.locator("#blank").is_visible() and not page.locator("#sheet").is_visible());page.locator("#resetBtn").click()
    ck("clear filters restores demo",page.locator(".entry").count()==7)
    page.locator("#kind").select_option("event");ck("kind filter and source",page.locator("#entryName").inner_text()=="StationLogged" and page.locator(".entry").count()==1)
    ck("declared indexes shown",page.locator("#tree .indexed").count()==2)
    ck("no invented event outputs",not page.locator("#outBtn").is_visible())
    name,data=saved(page,"#exportBtn");ck("Markdown export includes all seven despite filter",data.count("\n## ")==7 and name=="waypost-registry-abi-guide.md");ck("full nested positions in export","[0][*][1][0]" in data)
    page.locator("#openBtn").click();audit(page,"import dialog")
    page.locator("#paste").fill("{bad");page.locator("#importBtn").click();ck("invalid input keeps modal open",page.locator("#importDlg").is_visible());ck("invalid input announces readable error","Invalid JSON" in page.locator("#importErr").inner_text());ck("invalid input preserves last valid document",page.locator("#entryName").inner_text()=="StationLogged")
    page.keyboard.press("Escape");ck("escape restores import button focus",page.evaluate("document.activeElement.id")== "openBtn")
    page.locator("#guideBtn").click();audit(page,"quick guide")
    name,data=saved(page,"#downloadDemo");ck("guide downloads real reusable fixture",name=="waypost-registry.json" and json.loads(data)==json.loads((ROOT/"examples/waypost.json").read_text()))
    page.locator("#doneGuide").click();ck("guide closes",not page.locator("#guideDlg").is_visible())
    fn=lambda name,args:{"type":"function","name":name,"inputs":args,"outputs":[]}
    large=[fn("huge",[{"type":"uint256[999999999999999999999]","name":"items"}]),fn("other",[])]
    import_text(page,json.dumps(large));ck("pasted source identified",page.locator("#sourceTag").text_content()=="Pasted")
    ck("oversize fixed array no false example","256-value" in page.locator("#sample").inner_text() and page.locator("#saveJson").is_disabled() and page.locator("#copyJson").is_disabled())
    ck("exact giant array preserved in signature","999999999999999999999" in page.locator("#signature").inner_text())
    name,data=saved(page,"#exportBtn");ck("reference export survives example limit","uint256[999999999999999999999]" in data)
    import_text(page,"[]");ck("valid empty interface",page.locator("#blank").is_visible() and not page.locator("#resetBtn").is_visible())
    ck("empty doc differs from missing search","valid" in page.locator("#blankText").inner_text())
    page.locator("#openBtn").click();page.locator("#fileBox").set_input_files({"name":"too-big.json","mimeType":"application/json","buffer":b" "*(1048577)})
    ck("over-limit files rejected prior to import","1 MiB" in page.locator("#importErr").inner_text())
    page.locator("#fileBox").set_input_files({"name":"Simple ABI.json","mimeType":"application/json","buffer":json.dumps([fn("lookupUnnamed",[{"type":"tuple","components":[{"type":"bool"},{"type":"uint64"}]}])]).encode()})
    page.locator("#importDlg").wait_for(state="hidden");ck("local file source and name",page.locator("#sourceTag").text_content()=="Local file" and page.locator("#docname").inner_text()=="Simple ABI")
    ck("unnamed fields not lost",page.locator("#tree .tname").all_text_contents()==["(unnamed)"]*3)
    ck("anonymous tuple shape",json.loads(page.locator("#sample").inner_text())==[[False,"0"]])
    import_text(page,json.dumps([fn("row"+str(i),[]) for i in range(76)]));ck("index initially paged",page.locator(".entry").count()==30)
    page.locator("#moreEntries").click();ck("next index page available",page.locator(".entry").count()==60);page.locator("#moreEntries").click()
    ck("last page no phantom next",page.locator(".entry").count()==76 and not page.locator("#moreEntries").is_visible());page.locator("#search").fill("row75");ck("paged last item searchable",page.locator("#entryName").inner_text()=="row75")
    page.locator("#openBtn").click();page.locator("#demoBtn").click();ck("restore demo",page.locator("#sourceTag").text_content()=="Demo" and page.locator("#signature").inner_text()==exact)
    # Exercise the documented manual fallback independently of a system clipboard.
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(){return Promise.reject(Error('Not allowed'))}}})")
    page.locator("#copySig").click();ck("copy refusal exposes manual fallback",page.locator("#copyDlg").is_visible() and page.locator("#copyText").input_value()==exact)
    ck("fallback actually selects all",page.locator("#copyText").evaluate("n=>n.selectionStart===0&&n.selectionEnd===n.value.length"));audit(page,"manual copy");page.keyboard.press("Escape")
    page.locator("#copyJson").click();ck("JSON copy fallback matches exported structure",json.loads(page.locator("#copyText").input_value())==sample);page.keyboard.press("Escape")
    # Also verify the successful return path with an in-page clipboard double (not a native clipboard claim).
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{async writeText(t){window.__copiedText=t;}}})")
    page.locator("#copySig").click();ck("successful clipboard return stores exact signature",page.evaluate("window.__copiedText")==exact)
    for width in [320,340,360,375,390,412,430,480,540,560,561,640,720,760,761,820,940,950,1024,1280,1440,1920]:
        page.set_viewport_size({"width":width,"height":820});g=energy(page)
        ck("no page overflow at "+str(width),g["doc"]==g["win"])
        sig=page.locator("#signature").bounding_box();block=page.locator(".plate").bounding_box()
        ck("signature inside plate at "+str(width),sig["x"]>=block["x"] and sig["x"]+sig["width"]<=block["x"]+block["width"]+1)
        ck("responsive index visibility at "+str(width),page.locator("#toggleIndex").is_visible()==(width<=760))
    page.emulate_media(media="print");ck("print hides editor controls",not page.locator(".mast-actions").is_visible());page.emulate_media(media="screen")
    ctx.close()
    mc=browser.new_context(viewport={"width":390,"height":844},device_scale_factor=1,is_mobile=True,has_touch=True,accept_downloads=True);configure(mc)
    mp=mc.new_page();observed(mp);mp.goto((ROOT/"index.html").as_uri());ck("mobile demo detail visible without index scrolling",mp.locator("#signature").bounding_box()["y"]<650)
    ck("mobile starts with collapsed index",not mp.locator("#indexBody").is_visible());screen(mp,"mobile");audit(mp,"mobile sheet")
    mp.locator("#toggleIndex").tap();ck("touch opens entries",mp.locator("#toggleIndex").get_attribute("aria-expanded")=="true" and mp.locator("#indexBody").is_visible())
    mp.locator("#kind").select_option("error");mp.locator(".entry").first.tap();ck("touch selection closes index",not mp.locator("#indexBody").is_visible() and mp.locator("#entryName").inner_text()=="UnknownStation")
    mp.locator("#openBtn").tap();mp.locator("#paste").fill("[]");mp.locator("#importBtn").tap();ck("touch import empty ABI",mp.locator("#blank").is_visible())
    mc.close();browser.close()
    ck("zero externally addressed requests",not external);ck("zero uncaught page errors",not errors)
    report={"browser":version,"checks":len(passed),"widths":22,"axe":axe_results,"externalRequests":len(external),"pageErrors":len(errors),"passed":passed}
    (args.out/"browser-results.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({k:v for k,v in report.items() if k!="passed"},indent=2))
