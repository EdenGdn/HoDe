import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
const URL=process.env.URL; const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:'shell'});
let pass=0,fail=0; const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'✔ ':'✘ ')+n+(c?'':'  → '+x))}; const wait=ms=>new Promise(r=>setTimeout(r,ms));
const SC='[data-stepper="pro"]';
async function open(){ const p=await b.newPage(); await p.setViewport({width:390,height:844}); p.__e=[]; p.on('pageerror',x=>p.__e.push(x.message)); await p.goto(URL,{waitUntil:'networkidle2'}).catch(()=>{}); await wait(600); await p.evaluate(()=>document.querySelector('[data-open-auth="pro"]').click()); await wait(400); return p; }
const fill=(p,n,v)=>p.evaluate((n,v)=>{const el=document.querySelector('#register-pro-form [name="'+n+'"]'); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true}));},n,v);
const next=p=>p.evaluate((sc)=>{const b=document.querySelector(sc+' .auth-stepper__panel.is-active .auth-stepper__next'); b&&b.click();},SC).then(()=>wait(300));
const step=p=>p.evaluate((sc)=>Number(document.querySelector(sc+' .auth-stepper__panel.is-active').getAttribute('data-stepper-panel')),SC);
async function fillAll(p,email){ await fill(p,'name','Pedro Pérez'); await fill(p,'email',email); await fill(p,'specialty','Plomero'); await fill(p,'experience','4'); await next(p); await fill(p,'city','San Luis Potosí'); await next(p); await fill(p,'document','ABCD1234'); await fill(p,'bio','Plomero con cuatro años de experiencia.'); await next(p); await fill(p,'password','claveSegura123'); await fill(p,'passwordConfirm','claveSegura123'); }
const click=p=>p.evaluate(()=>{const b=[...document.querySelectorAll('#register-pro-form button[type="submit"]')].find(x=>x.offsetParent!==null); b.click();});
const alertText=p=>p.evaluate(()=>{const a=document.querySelector('#register-pro-form .auth-form__alert'); return a&&!a.hidden&&a.offsetParent!==null?a.textContent.trim():'';});

// 1) primer registro OK
let p=await open(); await fillAll(p,'dup@mail.com'); await click(p); await wait(2200); ok('registro nuevo entra al panel', await p.evaluate(()=>document.body.classList.contains('is-authenticated'))); await p.close();
// 2) mismo correo otra vez → debe verse el aviso y volver al paso 1
p=await open(); await fillAll(p,'dup@mail.com'); await click(p); await wait(1800);
ok('correo repetido: vuelve al paso 1', await step(p)===1, 'paso '+await step(p));
const t=await alertText(p); ok('correo repetido: aviso visible junto al botón/formulario', /ya tiene una cuenta/.test(t), JSON.stringify(t));
ok('correo repetido: error visible en el campo correo', await p.evaluate(()=>{const e=document.querySelector('#register-pro-form [data-field-error="email"]'); return e.offsetParent!==null && /ya tiene/.test(e.textContent)}));
await p.screenshot({path:'/tmp/shot/err-dup.png'}); await p.close();
// 3) servidor lento (7 s): botón "Procesando…", aviso a los 5 s y al final entra
p=await open(); await p.setRequestInterception(true); p.on('request',r=>{ if(r.url().includes('/api/auth/register/pro')) setTimeout(()=>r.continue(),7000); else r.continue(); });
await fillAll(p,'lento@mail.com'); await click(p); await wait(1000);
ok('lento: botón deshabilitado y "Procesando…"', await p.evaluate(()=>{const b=[...document.querySelectorAll('#register-pro-form button[type="submit"]')].find(x=>x.offsetParent!==null); return b.disabled && /Procesando/.test(b.textContent)}));
await wait(5000); ok('lento: aviso "servidor despertando" a los 5 s', /despertando/.test(await alertText(p)), await alertText(p));
await wait(3500); ok('lento: al terminar entra al panel', await p.evaluate(()=>document.body.classList.contains('is-authenticated'))); await p.close();
// 4) servidor caído
p=await open(); await p.setRequestInterception(true); p.on('request',r=>{ if(r.url().includes('/api/auth/register/pro')) r.abort('failed'); else r.continue(); });
await fillAll(p,'caido@mail.com'); await click(p); await wait(1500);
ok('servidor caído: mensaje claro de conexión', /No pudimos conectar/.test(await alertText(p)), await alertText(p));
ok('servidor caído: el botón vuelve a estar disponible', await p.evaluate(()=>{const b=[...document.querySelectorAll('#register-pro-form button[type="submit"]')].find(x=>x.offsetParent!==null); return !b.disabled && /Crear cuenta/.test(b.textContent)}));
await p.close();
// 5) cabecera para el mapa
const h=await fetch(URL).then(r=>r.headers.get('referrer-policy')); ok('Referrer-Policy permite el mapa (strict-origin-when-cross-origin)', h==='strict-origin-when-cross-origin', h);
await b.close(); console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail?1:0);
