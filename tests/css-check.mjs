import { parse, walk } from 'css-tree'; import fs from 'fs'; import path from 'path';
const root='/home/claude/work/css'; let errors=0, files=0, imports=0;
const check=(file)=>{ const src=fs.readFileSync(file,'utf8'); files++;
  parse(src,{positions:true,onParseError:(e)=>{errors++;console.log('✘',path.relative(root,file),e.message,'línea',e.line)}});
  for (const m of src.matchAll(/@import\s+['"]([^'"]+)['"]/g)) { imports++; const t=path.join(path.dirname(file),m[1]); if(!fs.existsSync(t)){errors++;console.log('✘ import inexistente',m[1],'en',path.relative(root,file));} } };
check(root+'/styles.css'); for (const f of fs.readdirSync(root+'/components')) check(root+'/components/'+f); check(root+'/variables.css'); check(root+'/reset.css');
console.log(`${files} archivos CSS, ${imports} @import, ${errors} errores`);
// referencias a variables inexistentes
const defined=new Set([...fs.readFileSync(root+'/variables.css','utf8').matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m=>m[1]));
const missing={}; for (const f of ['styles.css',...fs.readdirSync(root+'/components').map(x=>'components/'+x)]) for (const m of fs.readFileSync(root+'/'+f,'utf8').matchAll(/var\((--[a-z0-9-]+)(?![a-z0-9-])/g)) if(!defined.has(m[1])) { (missing[m[1]] ||= new Set()).add(f); }
const own=new Set(); for (const f of ['styles.css',...fs.readdirSync(root+'/components').map(x=>'components/'+x)]) for (const m of fs.readFileSync(root+'/'+f,'utf8').matchAll(/(--[a-z0-9-]+)\s*:/g)) own.add(m[1]);
const truly=Object.entries(missing).filter(([k])=>!own.has(k)); console.log('variables usadas sin definir en ningún sitio:', truly.length? truly.map(([k,v])=>k+' ('+[...v].join(',')+')').join('; '):'ninguna');
process.exit(errors?1:0);
