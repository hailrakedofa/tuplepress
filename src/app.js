(() => {
  "use strict";
  const T=globalThis.Tuplepress, $=id=>document.getElementById(id);
  const demo=$("demoData").textContent;
  let doc,active=null,direction="inputs",limit=30,source="Demo",toastTimer,importGeneration=0;
  const mobile=matchMedia("(max-width: 760px)");
  const kindIcon={function:"ƒ",event:"≋",error:"!",constructor:"+",receive:"↓",fallback:"↳"};
  const fmt=n=>String(n).padStart(2,"0");
  function el(tag,cls,text) {const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function toast(m){clearTimeout(toastTimer);$("status").textContent=m;toastTimer=setTimeout(()=>{$("status").textContent="";},3200);}
  function compact(v,depth=0) {
    if(!Array.isArray(v))return JSON.stringify(v);
    const raw=JSON.stringify(v);
    if(!v.some(Array.isArray)&&raw.length<49)return "["+v.map(x=>JSON.stringify(x)).join(", ")+"]";
    if(!v.length)return "[]";
    return "[\n"+v.map(x=>"  ".repeat(depth+1)+compact(x,depth+1)).join(",\n")+"\n"+"  ".repeat(depth)+"]";
  }
  function save(name,text,type) {
    const url=URL.createObjectURL(new Blob([text],{type})),a=el("a");
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
  }
  function fileStem(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"interface";}
  async function copy(text){
    try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(text);toast("Copied to clipboard.");}
    catch{$("copyText").value=text;$("copyDlg").showModal();$("copyText").focus();$("copyText").select();}
  }
  function setMobile(open){$("indexPane").dataset.open=String(open);$("toggleIndex").setAttribute("aria-expanded",String(open));$("toggleIndex").textContent=open?"Hide entries":"Browse entries";}
  function rowNodes(list){
    const frag=document.createDocumentFragment();
    for(const e of list.slice(0,limit)){
      const b=el("button","entry");b.type="button";b.setAttribute("aria-pressed",String(active?.id===e.id));b.title=e.sig;
      const ico=el("span","entry-icon",kindIcon[e.kind]);ico.setAttribute("aria-hidden","true");
      const body=el("span");body.append(el("span","entry-main",e.name),el("span","entry-sub",e.variants>1?"("+e.inputs.map(T.displayType).join(", ")+")":e.kind+" · "+(e.state||("entry "+fmt(e.id+1)))));
      b.append(ico,body,el("span","sr",", canonical signature "+e.sig+", source entry "+e.id));b.addEventListener("click",()=>{
        active=e;direction="inputs";renderIndex();renderSheet();
        if(mobile.matches){setMobile(false);$("detail").focus({preventScroll:true});}
        else {const target=$("rows").querySelector('[aria-pressed="true"]');target?.focus({preventScroll:true});}
      });frag.append(b);
    }
    return frag;
  }
  function renderIndex(resetActive=false){
    const group=T.match(doc.entries,$("kind").value,$("search").value);
    if(resetActive||!group.some(e=>e.id===active?.id)){active=group[0]||null;direction="inputs";}
    $("rows").replaceChildren(rowNodes(group));$("moreEntries").hidden=group.length<=limit;
    $("moreEntries").textContent="Show "+Math.min(30,Math.max(0,group.length-limit))+" more entries";
    $("indexCount").textContent=String(doc.entries.length);
    $("matchCount").textContent=group.length===doc.entries.length ? doc.entries.length+" "+(doc.entries.length===1?"entry":"entries")+" indexed" : group.length+" of "+doc.entries.length+" entries match";
  }
  function treeNode(f,i,parentPath){
    const path=parentPath+"["+i+"]",node=el("li");
    const isGroup=f.base==="tuple";
    const host=isGroup?el("details"):node;const row=el(isGroup?"summary":"div",isGroup?"tree-row":"leaf");
    if(isGroup){host.open=true;const arrow=el("span","arrow","▸");arrow.setAttribute("aria-hidden","true");row.append(arrow);}
    const pos=el("span","pos","["+i+"]");pos.title="Position "+path;pos.setAttribute("aria-label","Position "+path);
    row.append(pos,el("span","tname",f.name||"(unnamed)"),el("code","typechip",T.displayType(f)));
    if(f.indexed===true)row.append(el("span","indexed","indexed"));else if(f.indexed===null)row.append(el("span","indexed","indexing not supplied"));
    host.append(row);
    if(isGroup){
      if(f.children.length){const ul=el("ul","kids");
        f.children.forEach((c,j)=>ul.append(treeNode(c,j,path+f.dims.map(()=>"[*]").join(""))));
        host.append(ul);
      } else host.append(el("p","entry-note","Empty tuple."));
      node.append(host);
    }
    return node;
  }
  function renderSheet(){
    $("sheet").hidden=!active;$("blank").hidden=Boolean(active);
    if(!active){$("blankText").textContent=doc.entries.length?"No entry matches this search. Try another name, field or type.":"The imported ABI is valid but contains no entries."; $("resetBtn").hidden=!doc.entries.length;return;}
    const e=active;
    $("entryNo").textContent="Entry "+fmt(e.id+1)+" / "+fmt(doc.entries.length);
    $("entryName").textContent=e.name;
    const pills=[el("span","pill accent",e.kind)];
    if(e.state)pills.push(el("span","pill",e.state));
    if(e.variants>1){const cmp=el("button","pill variant-btn","Compare "+e.variants+" overloads");cmp.id="compareBtn";cmp.type="button";cmp.setAttribute("aria-haspopup","dialog");cmp.onclick=showVariants;pills.push(cmp);}
    if(e.kind==="event" && e.anonymous!==null)pills.push(el("span","pill",e.anonymous?"anonymous event":"named event"));
    $("badges").replaceChildren(...pills);$("signature").textContent=e.sig;$("outBtn").hidden=e.kind!=="function";
    if(e.kind!=="function")direction="inputs";
    $("inBtn").textContent=(e.kind==="event"||e.kind==="error"?"Fields":"Inputs")+" · "+e.inputs.length;
    $("outBtn").textContent="Outputs · "+e.outputs.length;
    $("inBtn").setAttribute("aria-pressed",String(direction==="inputs"));$("outBtn").setAttribute("aria-pressed",String(direction==="outputs"));
    const fs=e[direction];$("tree").replaceChildren();
    if(fs.length){const ul=el("ul","kids root-list");fs.forEach((f,i)=>ul.append(treeNode(f,i,"")));$("tree").append(ul);
      const extra=e.kind==="event"?"Indexed labels describe the interface, not decoded receipt data.":e.kind==="error"?"Fields describe this error’s declared shape, not when it occurs.":"Positions start at zero. Expand a tuple to see its members.";
      $("tree").append(el("p","entry-note",extra));
    }else if(direction==="outputs")$("tree").append(el("p","entry-note","This function declares no return values."));
    else $("tree").append(el("p","entry-note","This entry declares no "+(e.kind==="event"||e.kind==="error"?"fields.":"inputs.")));
    renderExample();
  }
  function showVariants(){
    if(!active)return;
    const e=active, entries=doc.entries.filter(v=>v.name===e.name&&v.kind===e.kind);
    $("compareExact").textContent=e.sig;
    const list=el("div","variant-list");
    for(const v of entries){
      const b=el("button","variant-row");b.type="button";b.disabled=v.id===e.id;
      b.append(el("span","eyebrow","Source entry "+fmt(v.id+1)+(v.id===e.id?" · selected":"")),el("code","variant-sig",v.sig));
      const diff=T.firstInputDifference(e,v);
      const caption=v.id===e.id?"Current reference":diff?(!diff.selected? "Additional input ["+diff.index+"]: "+diff.other:!diff.other?"No input ["+diff.index+"] in this variant.": "Input ["+diff.index+"] changes from "+diff.selected+" to "+diff.other+"."):"Same input signature; separate source entry.";
      b.append(el("span","variant-diff",caption));
      if(v.id!==e.id)b.append(el("span","use-variant","Use this entry →"));
      b.onclick=()=>{
        active=v;direction="inputs";
        let matches=T.match(doc.entries,$("kind").value,$("search").value);
        if(!matches.some(x=>x.id===v.id)){$("search").value="";$("kind").value="all";matches=doc.entries;}
        const position=matches.findIndex(x=>x.id===v.id);limit=Math.max(limit,30*Math.ceil((position+1)/30));
        $("compareDlg").close();renderIndex();renderSheet();$("detail").focus({preventScroll:true});
      };
      list.append(b);
    }
    $("compareRows").replaceChildren(list);$("compareDlg").showModal();
  }
  function renderExample(){
    if(!active)return;
    const fs=active[direction],dynamic=T.flatten(fs).some(x=>x.f.dims.includes(""));
    $("arrays").disabled=!dynamic;
    const sample=T.example(fs,Number($("arrays").value));
    $("sample").textContent=sample.ok?compact(sample.value):sample.reason;
    $("copyJson").disabled=$("saveJson").disabled=!sample.ok;
    $("sampleNote").textContent=sample.ok?"Illustrative values only. Tuples use positions; integers use decimal strings.":"No partial JSON is exported. The Markdown reference is unaffected.";
  }
  function showDoc(next,label){
    doc=next;source=label;active=null;direction="inputs";limit=30;
    $("search").value="";$("kind").value="all";$("arrays").value="1";$("docname").textContent=doc.name;$("sourceTag").textContent=source;setMobile(false);renderIndex(true);renderSheet();document.title=doc.name+" · Tuplepress";
  }
  for(const k of T.kinds){const o=el("option","",k[0].toUpperCase()+k.slice(1));o.value=k;$("kind").append(o);}
  $("search").addEventListener("input",()=>{limit=30;renderIndex();renderSheet();});
  $("kind").addEventListener("change",()=>{limit=30;renderIndex();renderSheet();});
  $("moreEntries").onclick=()=>{const old=limit;limit+=30;renderIndex();$("rows").children[old]?.focus({preventScroll:true});};
  $("toggleIndex").onclick=()=>{setMobile($("indexPane").dataset.open!=="true");};
  const onResize=()=>{if(!mobile.matches)setMobile(false);};mobile.addEventListener?.("change",onResize);
  $("resetBtn").onclick=()=>{$("search").value="";$("kind").value="all";limit=30;renderIndex(true);renderSheet();};
  $("inBtn").onclick=()=>{direction="inputs";renderSheet();};$("outBtn").onclick=()=>{direction="outputs";renderSheet();};
  $("arrays").onchange=renderExample;$("copySig").onclick=()=>active&&copy(active.sig);
  $("copyJson").onclick=()=>copy($("sample").textContent);
  $("saveJson").onclick=()=>{if(active){save(fileStem(doc.name)+"-"+fmt(active.id+1)+"-"+fileStem(active.name)+"-"+direction+".json",$("sample").textContent+"\n","application/json");toast("Saved positional JSON example.");}};
  $("exportBtn").onclick=()=>{save(fileStem(doc.name)+"-abi-guide.md",T.md(doc),"text/markdown;charset=utf-8");toast("Exported the full interface as Markdown.");};
  $("openBtn").onclick=()=>{importGeneration++;$("importErr").textContent="";$("fileBox").value="";$("importDlg").showModal();};
  $("guideBtn").onclick=()=>$("guideDlg").showModal();$("doneGuide").onclick=()=>$("guideDlg").close();
  $("downloadDemo").onclick=()=>{save("waypost-registry.json",demo+"\n","application/json");};
  for(const b of document.querySelectorAll("[data-close]"))b.onclick=()=>$(b.dataset.close).close();
  for(const dlg of document.querySelectorAll("dialog"))dlg.addEventListener("click",e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();}});
  function ingest(raw,fallback,label){
    try{const next=T.parse(raw,fallback);showDoc(next,label);$("importDlg").close();$("paste").value="";$("importErr").textContent="";toast("Opened "+next.name+" locally.");}
    catch(err){$("importErr").textContent=err.message;}
  }
  $("importBtn").onclick=()=>{importGeneration++;ingest($("paste").value,"Pasted interface","Pasted");};
  $("fileBox").onchange=async()=>{const f=$("fileBox").files[0];if(!f)return;const generation=++importGeneration;
    if(f.size>T.LIMITS.bytes){$("importErr").textContent="File exceeds the 1 MiB limit.";$("fileBox").value="";return;}
    try{const raw=await f.text();if(generation===importGeneration && $("importDlg").open)ingest(raw,f.name.replace(/\.json$/i,""),"Local file");}catch{if(generation===importGeneration)$("importErr").textContent="Could not read the selected file.";}finally{if(generation===importGeneration)$("fileBox").value="";}
  };
  $("demoBtn").onclick=()=>{importGeneration++;showDoc(T.parse(demo),"Demo");$("importDlg").close();$("paste").value="";toast("Restored the Waypost demo.");};
  showDoc(T.parse(demo),"Demo");
})();
