import fs from 'node:fs'
import {build} from 'esbuild-wasm'
const read=f=>fs.readFileSync(f,'utf8')
const files=['worker.mjs','client.mjs','panel.html','notes.css','drizzle/0000_passkeys.sql','local.mjs','build.mjs','links.js','package.json','index.html']
const js=(await build({entryPoints:['client.mjs'],bundle:true,write:false,minify:true})).outputFiles[0].text
const assets={'/':[read('index.html'),'text/html'],'/links.js':[read('links.js'),'text/javascript'],'/notes.css':[read('notes.css'),'text/css'],'/client.js':[js,'text/javascript'],'/source':[files.map(f=>'===== '+f+' =====\n'+read(f)).join('\n\n'),'text/plain']}
await build({entryPoints:['worker.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/server/index.js',plugins:[{name:'files',setup(b){b.onResolve({filter:/assets\.json$/},()=>({path:'assets',namespace:'inline'}));b.onLoad({filter:/.*/,namespace:'inline'},()=>({contents:JSON.stringify(assets),loader:'json'}))}}]})
