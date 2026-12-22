"use strict";
const test=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const T=require("../src/core.cjs"),demo=JSON.parse(fs.readFileSync(path.join(__dirname,"../examples/waypost.json"),"utf8"));
const f=(type,name="",extra={})=>({type,name,...extra}),entry=(inputs=[],outputs=[],extra={})=>({type:"function",name:"x",inputs,outputs,...extra});
const parse=(v,name)=>T.parse(JSON.stringify(v),name);
const one=(p)=>parse([entry([p])]).entries[0].inputs[0];
const sig=t=>T.canonical(one(f(t)));
test("real synthetic demo distinguishes overloads without collapsing input positions",()=>{
 const d=parse(demo);a.equal(d.name,"Waypost Registry");a.equal(d.entries.length,7);a.equal(d.overloaded,1);
 a.equal(d.entries[0].sig,"record((uint32,(int32,int32),string[])[],bytes8)");a.equal(d.entries[1].sig,"record(uint32)");a.equal(d.entries[0].variants,2);
 a.deepEqual(d.entries.map(e=>e.id),[0,1,2,3,4,5,6]);a.equal(d.entries[5].sig,"constructor(address)");a.equal(d.entries[6].sig,"receive()");
});
test("root arrays, empty interfaces, artifacts, BOM, and explicit limits",()=>{
 a.equal(parse([],"Bare").name,"Bare");a.equal(parse({abi:[],contractName:"Space Kit"}).name,"Space Kit");a.equal(T.parse("\ufeff[]").entries.length,0);
 for(const v of [null,{},{"abi":"[]"},3,"",["a"]])a.throws(()=>parse(v));
 a.throws(()=>T.parse("not JSON"),/Invalid JSON/);a.throws(()=>T.parse(" ".repeat(T.LIMITS.bytes+1)),/1 MiB/);
 a.throws(()=>T.parse('"'+"🤖".repeat(280000)+'"'),/1 MiB/);a.throws(()=>parse(Array(501).fill({type:"fallback"})),/500/);
 a.throws(()=>parse([entry(Array.from({length:4001},()=>f("bool")))]),/4,000/);
});
test("canonical scalar aliases and precise fixed-point and byte widths",()=>{
 for(const [input,out] of Object.entries({uint:"uint256",int:"int256",byte:"bytes1",fixed:"fixed128x18",ufixed:"ufixed128x18","uint[2][]":"uint256[2][]",bool:"bool",uint8:"uint8",int256:"int256",bytes32:"bytes32",function:"function",fixed8x80:"fixed8x80"}))a.equal(sig(input),out);
 for(const input of ["int0","int264","uint9","uInt8","bytes0","bytes33","bytes01","uint00","address payable","fixed8x0","ufixed7x18","ufixed64x81","tuple(bytes)","address[01]","address[-1]","string[2][", "bytes["+String(1n<<256n)+"]"])a.throws(()=>sig(input),undefined,input);
});
test("array dimensions follow the JSON ABI’s inner-to-outer notation",()=>{
 const shape=t=>T.example([one(f(t))]).value[0];
 a.deepEqual(shape("bool[2][3]"),[[false,false],[false,false],[false,false]]);
 a.deepEqual(shape("string[2][]"),[["sample","sample"]]);a.deepEqual(shape("uint8[][2]"),[["0"],["0"]]);a.deepEqual(shape("bool[0][2]"),[[],[]]);
 const same=one(f("bytes4[2][]"));a.deepEqual(T.example([same],0).value,[[]]);a.throws(()=>T.example([same],2));
});
test("anonymous tuple fields and repeated component names stay positional",()=>{
 const f1=one(f("tuple[][2]","",{components:[f("uint","duplicate"),f("int","duplicate"),f("bytes2")]}));
 a.equal(T.canonical(f1),"(uint256,int256,bytes2)[][2]");a.deepEqual(T.example([f1],1).value,[[[["0","0","0x0000"]],[["0","0","0x0000"]]]]);
 a.deepEqual(T.flatten([f1]).map(x=>x.path),["[0]","[0][*][*][0]","[0][*][*][1]","[0][*][*][2]"]);
 a.deepEqual(T.example([one(f("tuple","",{components:[]}))]).value,[[]]);
});
test("events preserve declared indexing, don't guess missing flags, and don't invent outputs",()=>{
 const d=parse([{type:"event",anonymous:true,name:"Posted",inputs:[f("string","s",{indexed:true}),f("address","a",{indexed:false}),f("bool")]}]);
 const [e]=d.entries;a.deepEqual(e.inputs.map(x=>x.indexed),[true,false,null]);a.equal(e.anonymous,true);a.deepEqual(e.outputs,[]);
 const md=T.md(d);a.match(md,/Anonymous: true/);a.match(md,/not supplied/);a.match(md,/not indexed/);a.doesNotMatch(md,/### Outputs/);
 a.throws(()=>parse([{type:"event",name:"x",inputs:[],anonymous:"false"}]),/boolean|true or false/);
 a.throws(()=>parse([{type:"event",name:"x",inputs:[f("uint8","",{indexed:1})]}]),/indexed/);
});
test("strict malformed input errors identify the specific field and preserve parse transactionality",()=>{
 for(const p of [f("tuple"),f("tuple","",{components:{}}),f("string","",{components:[]}),f("uint","a-b"),f("address".repeat(90)),null])a.throws(()=>parse([entry([p])]),/entry\[0\]\.inputs\[0\]/);
 a.throws(()=>parse([{type:"function",name:"x",inputs:[]}]),/outputs/);a.throws(()=>parse([{type:"fallback",inputs:[f("bool")]}]),/cannot declare/);
 a.throws(()=>parse([{type:"error",name:"not ok",inputs:[]}]),/ABI identifier/);a.throws(()=>parse([{type:"new",name:"x"}]),/entry kind/);
 a.throws(()=>parse([entry([],[],{stateMutability:"mystery"})]),/mutability/);
});
test("supports all entry classes, explicit modern state, and qualified legacy flags",()=>{
 const d=parse([entry([],[],{constant:true}),entry([],[],{payable:false}),entry(),{type:"constructor",inputs:[],stateMutability:"payable"},{type:"receive",stateMutability:"payable"},{type:"fallback",stateMutability:"nonpayable"},{type:"error",name:"Oops",inputs:[]},{type:"event",name:"Started",inputs:[]}]);
 a.deepEqual(d.entries.map(e=>e.state),["read-only (legacy)","nonpayable",null,"payable","payable","nonpayable",null,null]);
 a.throws(()=>parse([{type:"receive",stateMutability:"view"}]),/payable/);a.throws(()=>parse([{type:"constructor",inputs:[],stateMutability:"view"}]),/mutability/);
});
test("examples report a budget instead of truncating or allocating a giant fixed array",()=>{
 for(const type of ["bool[256]","address[12][30]","uint["+String((1n<<256n)-1n)+"]"]) {const r=T.example([one(f(type))]);a.equal(r.ok,false);a.equal("value" in r,false);a.match(r.reason,/256-value/);}
 const hugeDynamic=one(f("bool[99999999][]"));a.equal(T.example([hugeDynamic]).ok,false);a.deepEqual(T.example([hugeDynamic],0),{ok:true,value:[[]]});
 a.equal(T.example([one(f("uint256[255]"))]).value[0].length,255);
});
test("depth cap combines arrays and tuple recursion; huge nested input rejected gracefully",()=>{
 const mk=(depth)=>depth?f("tuple","v",{components:[mk(depth-1)]}):f("bool");
 a.equal(T.parse(JSON.stringify([entry([mk(12)])])).entries.length,1);a.throws(()=>parse([entry([mk(17)])]),/nesting/);
 a.throws(()=>sig("bool"+"[]".repeat(17)),/dimensions/);a.throws(()=>one(f("tuple"+"[]".repeat(16),"",{components:[]})),/nesting/);
});
test("overload groups compare distinct signatures within a kind; exact duplicates stay separate",()=>{
 const e=entry([f("uint")]);const d=parse([e,e,{type:"error",name:"x",inputs:[f("bool")]},entry([f("bool")])]);a.deepEqual(d.entries.map(x=>x.variants),[2,2,1,2]);a.equal(d.overloaded,1);
 const duplicate=parse([e,e]);a.equal(duplicate.overloaded,0);a.equal(duplicate.entries.length,2);
});
test("overload comparison pinpoints the first input type or arity difference, not parameter names or outputs",()=>{
 const make=(xs,outs=[])=>parse([entry(xs.map((t,i)=>f(t,"p"+i)),outs)]).entries[0];
 const a1=make(["uint","bytes"]),b1=make(["uint256","bytes32"]);a.deepEqual(T.firstInputDifference(a1,b1),{index:1,selected:"bytes",other:"bytes32"});
 a.deepEqual(T.firstInputDifference(a1,make(["uint"])),{index:1,selected:"bytes",other:null});
 a.deepEqual(T.firstInputDifference(make([]),a1),{index:0,selected:null,other:"uint256"});
 a.equal(T.firstInputDifference(make(["uint"],[f("bool")]),make(["uint256"])),null);
});
test("search covers nested names and outputs, ANDs tokens, keeps overload groups separate",()=>{
 const d=parse(demo);a.deepEqual(T.match(d.entries,"all","NoRTH").map(e=>e.id),[0,2]);a.deepEqual(T.match(d.entries,"function","fix NOTEBOOK").map(e=>e.id),[0]);a.deepEqual(T.match(d.entries,"event","callsign").map(e=>e.id),[3]);a.equal(T.match(d.entries,"error","north").length,0);
});
test("scalar examples are JSON-safe; integers and fixed point remain strings",()=>{
 const types=["address","bool","bytes","bytes1","bytes32","function","uint256","int8","fixed128x18","string"];
 const actual=T.example(types.map(t=>one(f(t)))).value;a.deepEqual(actual,["0x"+"0".repeat(39)+"1",false,"0x","0x00","0x"+"00".repeat(32),"0x"+"00".repeat(24),"0","0","0","sample"]);a.deepEqual(JSON.parse(JSON.stringify(actual)),actual);
});
test("Markdown covers all entries and exact nested positions in source order; stable plain output",()=>{
 const d=parse(demo),m=T.md(d),tick=String.fromCharCode(96);
 a.equal(m,T.md(d));a.equal(m.split("\n").filter(l=>l.startsWith("## ")).length,7);a.match(m,/\[0\]\[\*\]\[1\]\[0\]/);a.ok(m.includes(tick+d.entries[0].sig+tick));a.ok(m.indexOf(d.entries[0].sig)<m.indexOf("record(uint32)"));a.ok(m.endsWith("\n"));
 a.match(T.md(parse([])),/no entries/);a.equal(parse({contractName:"\n# Header <img>!",abi:[]}).name,"Header img");
});
test("an independent array-shape oracle checks 780 fixed/dynamic synthetic examples",()=>{
 const parts=["","0","1","2","3"];let n=0;
 function product(i,left,out){if(!left){const t="bool"+i.map(x=>"["+x+"]").join("");const parsed=one(f(t));a.equal(T.canonical(parsed),t);for(const d of [0,1]){const expected=i.reduce((value,fixed)=>Array.from({length:fixed===""?d:Number(fixed)},()=>value),false);a.deepEqual(T.example([parsed],d).value,[expected]);out.n++;}return;}for(const p of parts)product([...i,p],left-1,out);}
 const r={n:0};for(let k=1;k<=3;k++)product([],k,r);a.equal(r.n,310);
 // Scalar integer widths, fixed bytes and mixed inner/outer lengths add 470 independent checks.
 for(const typ of ["uint8","int32","bool","bytes2","address"])for(let i=0;i<47;i++)for(let j=0;j<2;j++){const p=one(f(typ+"["+i+"]["+(j+1)+"]"));const s=T.example([p]);a.equal(s.ok,true);a.equal(s.value[0].length,j+1);a.ok(s.value[0].every(x=>x.length===i));n++;}a.equal(n+r.n,780);
});
test("performance-safe largest supported document retains every entry and all signatures",()=>{
 const many=Array.from({length:500},(_,i)=>entry([f("tuple[]","row",{components:[f("uint","count"),f("bytes1","code")]})],[f("bool","ok")],{name:"row"+i}));
 const d=parse(many,"Load test");a.equal(d.entries.length,500);a.equal(d.fieldCount,2000);a.equal(T.match(d.entries,"function","row499").length,1);a.equal(T.md(d).split("\n").filter(x=>x.startsWith("## ")).length,500);
});
test("release artifact is deterministic and has no external asset dependencies",()=>{
 const html=fs.readFileSync(path.resolve(__dirname,"../index.html"),"utf8");a.match(html,/connect-src 'none'/);a.doesNotMatch(html,/<(?:script|link|img|iframe)[^>]+(?:src|href)=["'](?:https?:)?\/\//i);a.doesNotMatch(html,/@@(APP|CSS|CORE|DEMO)@@/);
 require("node:child_process").execFileSync(process.execPath,[path.resolve(__dirname,"../scripts/build.cjs"),"--check"]);
});
