/* Tuplepress: bounded, offline ABI documentation. No encoding or execution. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Tuplepress = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  const LIMITS = Object.freeze({ bytes: 1048576, entries: 500, fields: 4000, depth: 16, exampleNodes: 256, dimensionDigits: 78 });
  const kinds = ["function","event","error","constructor","receive","fallback"];
  const states = ["pure","view","nonpayable","payable"];
  const uintMax = (1n << 256n) - 1n;
  const own = (v, k) => Object.prototype.hasOwnProperty.call(v,k);
  function fail(at, msg) { throw new Error(at + ": " + msg); }
  const obj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  function ident(v, at, optional) {
    if ((v === undefined || v === "") && optional) return "";
    if (typeof v !== "string" || v.length > 150 || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(v)) fail(at, "expected an ABI identifier" + (optional ? " or an empty field name." : "."));
    return v;
  }
  function title(v) {
    if (typeof v !== "string") return "Imported interface";
    const s=v.replace(/[^a-zA-Z0-9 $_.-]+/g," ").replace(/\s+/g," ").trim().slice(0,84);
    return s || "Imported interface";
  }
  function typeShape(v,at) {
    if (typeof v !== "string" || v.length > 220) fail(at,"expected a supported ABI type.");
    const m = /^([a-z][a-z0-9]*)(\[[0-9]*\])*$/.exec(v);
    if (!m) fail(at,"malformed ABI type.");
    let base = m[1], n;
    const dims = Array.from(v.slice(base.length).matchAll(/\[([0-9]*)\]/g), x => x[1]);
    if (dims.length > LIMITS.depth) fail(at,"too many array dimensions.");
    for (const d of dims) if (d !== "" && (!/^(0|[1-9][0-9]*)$/.test(d) || d.length > LIMITS.dimensionDigits || BigInt(d)>uintMax)) fail(at,"invalid fixed array length.");
    const ints = /^(u?int)([0-9]*)$/.exec(base);
    const fixed = /^(u?fixed)(?:([0-9]+)x([0-9]+))?$/.exec(base);
    if (ints) {
      n=ints[2] || "256";
      if (!/^[1-9][0-9]{0,2}$/.test(n) || +n < 8 || +n > 256 || +n%8) fail(at,"integer width must be 8 through 256 in steps of 8.");
      base=ints[1]+n;
    } else if (base === "byte") base="bytes1";
    else if (/^bytes[0-9]+$/.test(base)) {
      const width=base.slice(5);
      if (!/^[1-9][0-9]?$/.test(width) || +width>32) fail(at,"fixed bytes must be bytes1 through bytes32.");
    } else if (fixed) {
      const width=fixed[2] || "128", places=fixed[3] || "18";
      if (!/^[1-9][0-9]{0,2}$/.test(width)||+width>256||+width%8||!/^[1-9][0-9]?$/.test(places)||+places>80) fail(at,"invalid fixed-point precision.");
      base=fixed[1]+width+"x"+places;
    } else if (!["address","bool","bytes","string","tuple","function"].includes(base)) fail(at,"unsupported ABI type "+base+". Supply compiler ABI JSON, not Solidity source.");
    return {base,dims};
  }
  const suffix = ds => ds.map(x=>"["+x+"]").join("");
  const canonical = f => (f.base==="tuple" ? "("+f.children.map(canonical).join(",")+")" : f.base)+suffix(f.dims);
  const displayType = f => f.base+suffix(f.dims);
  function parse(text, fallbackTitle) {
    if (typeof text !== "string" || text.length > LIMITS.bytes || new TextEncoder().encode(text).length>LIMITS.bytes) throw Error("Input exceeds the 1 MiB limit.");
    let doc; try { doc=JSON.parse(text.replace(/^\uFEFF/,"")); } catch {throw Error("Invalid JSON. Paste an ABI array or a compiler artifact with an abi array.");}
    const abi=Array.isArray(doc)?doc:obj(doc)&&own(doc,"abi")?doc.abi:null;
    if (!Array.isArray(abi)) throw Error("Expected an ABI array or a compiler artifact with an abi array.");
    if (abi.length>LIMITS.entries) throw Error("At most 500 ABI entries can be indexed.");
    let nodes=0;
    function fields(list,at,depth,eventRoot) {
      if (!Array.isArray(list)) fail(at,"expected a field array (use [] for none).");
      return list.map((f,i)=>{
        const loc=at+"["+i+"]"; if (!obj(f)) fail(loc,"expected a field object.");
        if (++nodes>LIMITS.fields) fail(loc,"more than 4,000 fields.");
        const shape=typeShape(f.type,loc+".type");
        const logicalDepth=depth+shape.dims.length;
        if (logicalDepth>LIMITS.depth || (shape.base==="tuple" && logicalDepth>=LIMITS.depth)) fail(loc,"field nesting exceeds 16.");
        const name=ident(f.name,loc+".name",true);
        if (shape.base!=="tuple" && own(f,"components")) fail(loc,"only tuple fields can have components.");
        const children=shape.base==="tuple"?fields(f.components,loc+".components",logicalDepth+1,false):[];
        if (eventRoot && own(f,"indexed") && typeof f.indexed!=="boolean") fail(loc+".indexed","expected true or false.");
        return {name,...shape,children,indexed:eventRoot?(own(f,"indexed")?f.indexed:null):undefined};
      });
    }
    function noFields(e,k,at) {
      if (own(e,k) && (!Array.isArray(e[k]) || e[k].length!==0)) fail(at+"."+k,"this entry kind cannot declare "+k+".");
      return [];
    }
    const entries=abi.map((e,i)=>{
      const at="entry["+i+"]";
      if (!obj(e) || !kinds.includes(e.type)) fail(at,"unsupported or missing entry kind.");
      const kind=e.type, named=["function","event","error"].includes(kind);
      const name=named?ident(e.name,at+".name",false):kind;
      const inputs=["receive","fallback"].includes(kind)?noFields(e,"inputs",at):fields(e.inputs,at+".inputs",0,kind==="event");
      const outputs=kind==="function"?fields(e.outputs,at+".outputs",0,false):noFields(e,"outputs",at);
      const stateKind=["function","constructor","fallback","receive"].includes(kind);
      let state=null;
      if (stateKind && own(e,"stateMutability")) {
        if (!states.includes(e.stateMutability)) fail(at+".stateMutability","unknown mutability.");
        if (kind==="receive" && e.stateMutability!=="payable") fail(at,"receive must be payable.");
        if ((kind==="constructor"||kind==="fallback") && ["view","pure"].includes(e.stateMutability)) fail(at,"invalid mutability for "+kind+".");
        state=e.stateMutability;
      } else if (stateKind) {
        if (own(e,"constant") && typeof e.constant!=="boolean" || own(e,"payable") && typeof e.payable!=="boolean") fail(at,"legacy mutability flags must be boolean.");
        if (e.constant===true) state="read-only (legacy)";
        else if (e.payable===true) state="payable";
        else if (e.payable===false) state="nonpayable";
      }
      if(kind==="event" && own(e,"anonymous") && typeof e.anonymous!=="boolean") fail(at+".anonymous","expected true or false.");
      const sig=name+"("+inputs.map(canonical).join(",")+")";
      return { id:i,kind,name,sig,inputs,outputs,state,anonymous:kind==="event"?(own(e,"anonymous")?e.anonymous:null):undefined };
    });
    const groups = new Map();
    for (const e of entries) { const k=e.kind+":"+e.name;if(!groups.has(k))groups.set(k,new Set());groups.get(k).add(e.sig); }
    let overloaded=0; for(const set of groups.values())if(set.size>1)overloaded++;
    for (const e of entries) {e.variants=groups.get(e.kind+":"+e.name).size; const words=[e.name,e.kind,e.sig];const walk=fs=>fs.forEach(f=>{words.push(f.name,displayType(f));walk(f.children)});walk(e.inputs);walk(e.outputs);e.search=words.join(" ").toLowerCase();}
    return {name:title(!Array.isArray(doc) && obj(doc) && typeof doc.contractName==="string"?doc.contractName:fallbackTitle),entries,fieldCount:nodes,overloaded};
  }
  function example(fs, dynamicCount=1) {
    if (![0,1].includes(dynamicCount)) throw Error("Dynamic array example size must be 0 or 1.");
    let seen=0;
    function value(f,dim) {
      if (++seen>LIMITS.exampleNodes) throw Error("Example exceeds the 256-value preview budget. The field reference is complete.");
      if (dim>=0) {
        const d=f.dims[dim],n=d===""?BigInt(dynamicCount):BigInt(d);
        if(n>BigInt(LIMITS.exampleNodes-seen)) throw Error("Fixed array exceeds the 256-value preview budget. The field reference is complete.");
        return Array.from({length:Number(n)},()=>value(f,dim-1));
      }
      if (f.base==="tuple")return f.children.map(c=>value(c,c.dims.length-1));
      if (/^u?(int|fixed)/.test(f.base))return "0";
      if (f.base==="bool")return false;
      if (f.base==="address")return "0x"+"0".repeat(39)+"1";
      if (f.base==="string")return "sample";
      if (f.base==="function")return "0x"+"0".repeat(48);
      if (f.base==="bytes")return "0x";
      return "0x"+"00".repeat(Number(f.base.slice(5)));
    }
    try {return {ok:true,value:fs.map(f=>value(f,f.dims.length-1))};}catch(e){return {ok:false,reason:e.message};}
  }
  function flatten(fs) {
    const rows=[];
    const visit=(list,prefix,level)=>list.forEach((f,i)=>{
      const path=prefix+"["+i+"]";
      rows.push({f,path,level});
      if(f.children.length) visit(f.children,path+f.dims.map(()=>"[*]").join(""),level+1);
    });
    visit(fs,"",0);return rows;
  }
  function firstInputDifference(left,right) {
    for (let i=0;i<Math.max(left.inputs.length,right.inputs.length);i++) {
      const selected=left.inputs[i]?canonical(left.inputs[i]):null, other=right.inputs[i]?canonical(right.inputs[i]):null;
      if (selected!==other) return {index:i,selected,other};
    }
    return null;
  }
  function match(es,kind,query) {
    const terms=String(query||"").toLowerCase().trim().split(/\s+/).filter(Boolean);
    return es.filter(e=>(kind==="all"||e.kind===kind) && terms.every(t=>e.search.includes(t)));
  }
  function md(doc) {
    const q=String.fromCharCode(96);const wrap=t=>q+t+q;
    const lines=["# "+doc.name+" — ABI field guide","","Generated locally with Tuplepress. This is a positional interface reference, not a statement about implementation or deployed behavior.",""];
    if (!doc.entries.length) lines.push("This interface declares no entries.","");
    for (const e of doc.entries) {
      lines.push("## "+e.kind+" "+wrap(e.sig),"","Source entry: "+e.id+" (zero-based)."+(e.state?" Mutability: "+e.state+".":"")+(e.kind==="event"&&e.anonymous!==null?" Anonymous: "+e.anonymous+".":""),"");
      for (const [key,fs] of [["Inputs",e.inputs],["Outputs",e.outputs]]) {
        if (key==="Outputs" && e.kind!=="function")continue;
        lines.push("### "+key,"");
        if (!fs.length){lines.push("None.","");continue}
        lines.push("| Position | Name | ABI type | Indexing |","| --- | --- | --- | --- |");
        for (const {f,path} of flatten(fs))lines.push("| "+wrap(path)+" | "+(f.name?wrap(f.name):"(unnamed)")+" | "+wrap(displayType(f))+" | "+(f.indexed===true?"indexed":f.indexed===false?"not indexed":f.indexed===null?"not supplied":"—")+" |");
        lines.push("");
      }
    }
    lines.push("Positions use zero-based tuple indexes. [*] traverses an array element; printed array dimensions remain exact.","");
    return lines.join("\n");
  }
  return {LIMITS,kinds,parse,canonical,displayType,flatten,example,firstInputDifference,match,md};
});
