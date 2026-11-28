import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
const URL=process.env.URL; const MODE=process.env.MODE||'prod';
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:'shell'});
let pass=0,fail=0; const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'✔ ':'✘ ')+n+(c?'':'  → '+x))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function page(){ const p=await b.newPage(); await p.setViewport({width:390,height:844}); p.__e=[]; p.on('pageerror',x=>p.__e.push(x.message)); await p.goto(URL,{waitUntil:'networkidle2'}).catch(()=>{}); await wait(700); return p; }
const fill=(p,form,name,val)=>p.evaluate((f,n,v)=>{const el=document.querySelector('#'+f+' [name="'+n+'"]'); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));},form,name,val);
let SC='[data-stepper="pro"]';
const next=p=>p.evaluate((sc)=>{const b=document.querySelector(sc+' .auth-stepper__panel.is-active .auth-stepper__next'); b&&b.click();},SC).then(()=>wait(350));
const activeStep=p=>p.evaluate((sc)=>Number((document.querySelector(sc+' .auth-stepper__panel.is-active')||{getAttribute(){return 0}}).getAttribute('data-stepper-panel')),SC);
const errsVisible=p=>p.evaluate(()=>[...document.querySelectorAll('.auth-form__error')].filter(e=>e.offsetParent!==null&&e.textContent.trim()).map(e=>e.textContent.trim()));
const submit=(p,form)=>p.evaluate(f=>{const b=[...document.querySelectorAll('#'+f+' button[type="submit"]')].find(x=>x.offsetParent!==null); b&&b.click();},form).then(()=>wait(2200));
const logged=p=>p.evaluate(()=>document.body.classList.contains('is-authenticated') && document.getElementById('dashboard') && !document.getElementById('dashboard').className.includes('--hidden'));

// A) profesional con biografía corta → bloqueado en el paso 3 con error visible
let p=await page(); await p.evaluate(()=>document.querySelector('[data-open-auth="pro"]').click()); await wait(500);
await fill(p,'register-pro-form','name','Pedro Pérez'); await fill(p,'register-pro-form','email','pedro@mail.com'); await fill(p,'register-pro-form','specialty','Plomero'); await fill(p,'register-pro-form','experience','4'); await next(p);
await fill(p,'register-pro-form','city','SLP'); await next(p);
await fill(p,'register-pro-form','document','AB12'); await fill(p,'register-pro-form','bio','corta'); await next(p);
ok('bio corta: no avanza del paso 3', await activeStep(p)===3, 'paso '+await activeStep(p));
const e1=await errsVisible(p); ok('bio corta: se ve un mensaje claro', e1.some(t=>/al menos 10/.test(t)), JSON.stringify(e1));
// B) corregir y completar → entra directo al panel (sin correo configurado)
await fill(p,'register-pro-form','bio','Plomero con cuatro años de experiencia.'); await next(p);
ok('bio corregida: avanza al paso 4', await activeStep(p)===4);
await fill(p,'register-pro-form','password','corta7'); await fill(p,'register-pro-form','passwordConfirm','corta7'); await submit(p,'register-pro-form');
const e2=await errsVisible(p); ok('contraseña de 6 caracteres: error visible "al menos 8"', e2.some(t=>/al menos 8/.test(t)), JSON.stringify(e2));
await fill(p,'register-pro-form','password','claveSegura123'); await fill(p,'register-pro-form','passwordConfirm','claveSegura123'); await submit(p,'register-pro-form');
if(MODE==='prod'){ ok('PROFESIONAL: entra directo al panel sin pedir código', await logged(p)); }
else { ok('(dev) muestra verificación con botón "Verificar más tarde"', await p.evaluate(()=>!!document.querySelector('.auth-card--verify')&&document.querySelector('.auth-card--verify').offsetParent!==null)); await p.evaluate(()=>document.getElementById('verify-later-btn').click()); await wait(900); ok('(dev) "Verificar más tarde" lleva al panel', await logged(p)); }
ok('sin errores de JS (profesional)', p.__e.length===0, JSON.stringify(p.__e)); await p.close();

// C) cliente
SC='[data-stepper="client"]';
p=await page(); await p.evaluate(()=>document.querySelector('[data-open-auth="client"]').click()); await wait(500);
await fill(p,'register-client-form','name','Ana López'); await fill(p,'register-client-form','email','ana@mail.com'); await fill(p,'register-client-form','phone','123'); await next(p);
ok('teléfono corto: no avanza', await activeStep(p)===1, JSON.stringify(await errsVisible(p)));
await fill(p,'register-client-form','phone','4441234567'); await next(p);
await fill(p,'register-client-form','city','San Luis Potosí'); await p.evaluate(()=>{const s=document.querySelector('#register-client-form [name="need"]'); s.selectedIndex=1; s.dispatchEvent(new Event('change',{bubbles:true}));}); await next(p);
await fill(p,'register-client-form','password','claveSegura123'); await fill(p,'register-client-form','passwordConfirm','claveSegura123'); await submit(p,'register-client-form');
if(MODE==='prod') ok('CLIENTE: entra directo al panel (sin abrir otra pestaña)', await logged(p)); 
ok('sin errores de JS (cliente)', p.__e.length===0, JSON.stringify(p.__e)); await p.screenshot({path:'/tmp/shot/reg-cliente.png'}); await p.close();
await b.close(); console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail?1:0);
