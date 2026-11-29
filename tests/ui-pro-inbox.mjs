import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
const B=process.env.BASE; let pass=0,fail=0; const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'✔ ':'✘ ')+n+(c?'':'  → '+x))}; const wait=ms=>new Promise(r=>setTimeout(r,ms));
const api=async(p,{method='GET',token,body}={})=>{const r=await fetch(B+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>null)}};
// --- datos
const C=await api('/api/auth/register/client',{method:'POST',body:{name:'Lucía Hernández',email:'lucia@e2e.mx',password:'claveSegura123',phone:'4441234567',city:'San Luis Potosí',need:'Hogar'}});
const P=await api('/api/auth/register/pro',{method:'POST',body:{name:'Mateo Ortiz',email:'mateo@e2e.mx',password:'claveSegura123',specialty:'Electricista',experience:6,city:'San Luis Potosí',document:'ABCD1234',bio:'Instalaciones eléctricas residenciales.'}});
const wid=(await api('/api/auth/me',{token:P.j.accessToken})).j.workerId;
const hi=await api('/api/hirings',{method:'POST',token:C.j.accessToken,body:{workerId:wid,description:'Revisión de tablero eléctrico',amount:1800}});
const ch=await api('/api/chats/open',{method:'POST',token:C.j.accessToken,body:{workerId:wid}});
await api(`/api/chats/${ch.j.id}/messages`,{method:'POST',token:C.j.accessToken,body:{content:'Hola Mateo, ¿puedes venir el jueves por la tarde?'}});
// --- navegador (profesional)
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:'shell'});
const p=await b.newPage(); await p.setViewport({width:390,height:844}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.evaluateOnNewDocument((s)=>{localStorage.setItem('hode_session',JSON.stringify(s.user));localStorage.setItem('hode_access_token',s.token);},{user:P.j.user,token:P.j.accessToken});
await p.goto(B+'/',{waitUntil:'networkidle2'}).catch(()=>{}); await wait(1800);
const tabs=()=>p.evaluate(()=>[...document.querySelectorAll('.dash-tab')].map(t=>t.textContent.trim().replace(/\s+/g,' ')));
let t=await tabs(); ok('pestañas del profesional incluyen Mensajes y Solicitudes', t.some(x=>/^Mensajes/.test(x))&&t.some(x=>/^Solicitudes/.test(x)), t.join('|'));
ok('contador de mensajes sin leer = 1', t.some(x=>/^Mensajes ?1$/.test(x)), t.join('|'));
ok('contador de solicitudes pendientes = 1', t.some(x=>/^Solicitudes ?1$/.test(x)), t.join('|'));
// mini-nav "Mensajes" del profesional → su bandeja
await p.evaluate(()=>document.querySelector('[data-mini-target="messages"]').click()); await wait(700);
ok('barra inferior "Mensajes" abre la bandeja del profesional', await p.evaluate(()=>document.querySelector('.dash-tab.is-active').textContent.includes('Mensajes')));
ok('la lista muestra la conversación del cliente, marcada como no leída', await p.evaluate(()=>{const i=document.querySelector('.inbox__item'); return i && /Lucía/.test(i.textContent) && i.classList.contains('is-unread')}));
await p.screenshot({path:'/tmp/shot/inbox-lista.png'});
await p.evaluate(()=>document.querySelector('.inbox__item').click()); await wait(900);
ok('móvil: al abrir la conversación se oculta la lista', await p.evaluate(()=>document.getElementById('inbox-list-pane').offsetParent===null && document.getElementById('inbox-thread').offsetParent!==null));
ok('se ve el mensaje del cliente', await p.evaluate(()=>/jueves por la tarde/.test(document.getElementById('inbox-messages').textContent)));
t=await tabs(); ok('al leerla, el contador de Mensajes desaparece', !t.some(x=>/^Mensajes ?\d/.test(x)), t.join('|'));
await p.screenshot({path:'/tmp/shot/inbox-hilo.png'});
// responder
await p.type('#inbox-input','Claro, el jueves a las 4 pm me queda bien.'); await p.click('#inbox-form button[type="submit"]'); await wait(1200);
ok('la respuesta aparece como mensaje propio', await p.evaluate(()=>[...document.querySelectorAll('.inbox__bubble.is-own')].some(x=>/4 pm/.test(x.textContent))));
const msgs=(await api(`/api/chats/${ch.j.id}/messages`,{token:C.j.accessToken})).j;
ok('EL CLIENTE RECIBE la respuesta real del profesional', msgs.some(m=>m.from==='worker'&&/4 pm/.test(m.content)));
const cn=(await api('/api/notifications',{token:C.j.accessToken})).j; ok('el cliente recibe notificación del mensaje', cn.some(n=>n.type==='chat'&&/Mateo/.test(n.body)));
// volver a la lista
await p.evaluate(()=>document.getElementById('inbox-back').click()); await wait(300);
ok('"Volver" regresa a la lista', await p.evaluate(()=>document.getElementById('inbox-list-pane').offsetParent!==null));
// solicitudes
await p.evaluate(()=>document.getElementById('dash-tab-requests').click()); await wait(900);
ok('la solicitud pendiente aparece con cliente, descripción y monto', await p.evaluate(()=>{const r=document.querySelector('.request--pending'); return r && /Lucía/.test(r.textContent) && /tablero/.test(r.textContent) && /1,800/.test(r.textContent) && /Aceptar/.test(r.textContent)}));
await p.screenshot({path:'/tmp/shot/inbox-solicitudes.png'});
await p.evaluate(()=>document.querySelector('[data-act="accept"]').click()); await wait(1200);
ok('aceptar la solicitud la deja "En curso"', await p.evaluate(()=>!!document.querySelector('.request--active') && /En curso/.test(document.querySelector('.request--active').textContent)));
const hs=(await api('/api/hirings',{token:C.j.accessToken})).j; ok('EL CLIENTE VE la contratación activa', hs[0].status==='active', hs[0].status);
const cn2=(await api('/api/notifications',{token:C.j.accessToken})).j; ok('el cliente recibe aviso del cambio de estado', cn2.some(n=>n.type==='hiring'&&/active/.test(n.body)));
t=await tabs(); ok('el contador de Solicitudes desaparece', !t.some(x=>/^Solicitudes ?\d/.test(x)), t.join('|'));
// escribir al cliente desde la solicitud
await p.evaluate(()=>document.querySelector('[data-act="chat"]').click()); await wait(1500);
ok('"Escribir al cliente" abre la conversación en Mensajes', await p.evaluate(()=>document.querySelector('.dash-tab.is-active').textContent.includes('Mensajes') && document.getElementById('inbox-thread').offsetParent!==null && /Lucía/.test(document.getElementById('inbox-thread-title').textContent)));
// mensaje nuevo del cliente → aparece solo (sondeo)
await api(`/api/chats/${ch.j.id}/messages`,{method:'POST',token:C.j.accessToken,body:{content:'Perfecto, te espero. Gracias.'}});
await wait(9500);
ok('mensaje nuevo del cliente aparece solo (sin recargar)', await p.evaluate(()=>/Perfecto, te espero/.test(document.getElementById('inbox-messages').textContent)));
// notificación de mensaje lleva a la bandeja
await p.evaluate(()=>{document.getElementById('dash-tab-requests').click();}); await wait(400);
await p.evaluate(()=>window.dispatchEvent(new CustomEvent('hode:notificationOpen',{detail:{type:'chat'}}))); await wait(500);
ok('tocar una notificación de chat lleva a Mensajes', await p.evaluate(()=>document.querySelector('.dash-tab.is-active').textContent.includes('Mensajes')));
ok('sin errores de JS', errs.length===0, JSON.stringify(errs));
await b.close(); console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail?1:0);
