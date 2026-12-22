"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const replacements={CSS:read("src/styles.css").trim(),CORE:read("src/core.cjs").trim(),APP:read("src/app.js").trim(),DEMO:JSON.stringify(JSON.parse(read("examples/waypost.json"))).replace(/</g,"\\u003c")};
const html=read("src/shell.html").replace(/@@(CSS|CORE|APP|DEMO)@@/g,(_,k)=>replacements[k]);
if(process.argv.includes("--check")){let current;try{current=read("index.html")}catch{};if(html!==current){console.error("index.html differs from sources");process.exitCode=1;}else console.log("index.html matches sources");}
else{fs.writeFileSync(path.join(root,"index.html"),html);console.log("Built index.html ("+Buffer.byteLength(html)+" bytes)");}
