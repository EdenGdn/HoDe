const BASE = process.env.BASE;
let pass = 0, fail = 0;
const ok = (name, cond, extra='') => { (cond ? pass++ : fail++); console.log(`${cond ? '✔' : '✘'} ${name}${cond ? '' : '  → ' + extra}`); };
const call = async (path, { method='GET', token, body, headers={} } = {}) => {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type':'application/json', ...(token?{Authorization:`Bearer ${token}`}:{}), ...headers }, body: body?JSON.stringify(body):undefined });
  let json=null; try { json = await r.json(); } catch {}
  return { status:r.status, json, headers:r.headers };
};
const reg = (n, role='client') => call(`/api/auth/register/${role==='pro'?'pro':'client'}`, { method:'POST', body: role==='pro'
  ? { name:`Pro ${n}`, email:`pro${n}@t.com`, password:'password123', specialty:'Plomero', experience:3, city:'SLP', document:'ABCD1234', bio:'Plomero con experiencia real' }
  : { name:`Cli ${n}`, email:`cli${n}@t.com`, password:'password123', phone:'4441234567', city:'SLP', need:'Hogar' } });

const PROD = process.env.MODE === 'prod';
// 1 registro
const a = await reg(1); const b = await reg(2); const p = await reg(3,'pro');
ok('registro cliente 201', a.status===201, JSON.stringify(a.json));
ok('PRIMER usuario NO es admin (ya no existe "id 1")', (await call('/api/admin/users',{token:a.json.accessToken})).status===403);
ok(PROD?'el código de verificación NO viaja en la respuesta':'(dev) el código sí viaja', PROD ? a.json.verificationCode===undefined : a.json.verificationCode!==undefined);
// 2 verify email
const v = await call('/api/auth/verify-email',{method:'POST',body:{email:'cli1@t.com',code:'000000'}});
ok('código incorrecto rechazado', v.status===400);
for (let i=0;i<5;i++) await call('/api/auth/verify-email',{method:'POST',body:{email:'cli2@t.com',code:'111111'}});
ok('bloqueo tras 5 intentos fallidos', (await call('/api/auth/verify-email',{method:'POST',body:{email:'cli2@t.com',code:'111111'}})).status===429);
// 3 login genérico
const l1 = await call('/api/auth/login',{method:'POST',body:{email:'noexiste@t.com',password:'xxxxxxxx'}});
const l2 = await call('/api/auth/login',{method:'POST',body:{email:'cli1@t.com',password:'incorrecta1'}});
ok('login: mismo mensaje exista o no la cuenta', l1.json.message===l2.json.message && l1.status===401 && l2.status===401);
// 4 contratación IDOR
const workerId = (await call('/api/auth/me',{token:p.json.accessToken})).json.workerId;
const h = await call('/api/hirings',{method:'POST',token:a.json.accessToken,body:{workerId,description:'Arreglar fuga',amount:500}});
ok('cliente crea contratación', h.status===201, JSON.stringify(h.json));
const hid = h.json.id;
ok('IDOR: otro cliente NO puede cambiar el estado', (await call(`/api/hirings/${hid}/status`,{method:'PATCH',token:b.json.accessToken,body:{status:'completed'}})).status===404);
ok('el cliente dueño NO puede saltar a "completed" desde pending', (await call(`/api/hirings/${hid}/status`,{method:'PATCH',token:a.json.accessToken,body:{status:'completed'}})).status===409);
ok('el profesional dueño SÍ puede aceptar', (await call(`/api/hirings/${hid}/status`,{method:'PATCH',token:p.json.accessToken,body:{status:'active'}})).status===200);
ok('el profesional ve la contratación recibida', (await call('/api/hirings/received',{token:p.json.accessToken})).json.length===1);
ok('un profesional no puede contratar (solo clientes)', (await call('/api/hirings',{method:'POST',token:p.json.accessToken,body:{workerId,description:'x',amount:1}})).status===403);
// 5 pagos
const pay = await call('/api/hirings/payments',{method:'POST',token:a.json.accessToken,body:{hiringId:hid,method:'stripe',amount:1}});
if (PROD) ok('pagos: 501 en producción (sin pasarela real)', pay.status===501, JSON.stringify(pay.json));
else { ok('(dev) pago demo registrado con monto de la contratación, no el del navegador', pay.status===201 && pay.json.amount===500 && pay.json.demo===true, JSON.stringify(pay.json));
  ok('(dev) no se puede pagar dos veces', (await call('/api/hirings/payments',{method:'POST',token:a.json.accessToken,body:{hiringId:hid,method:'stripe'}})).status===409); }
ok('suscripción gratis bloqueada en producción', PROD ? (await call('/api/workers/me/subscription',{method:'POST',token:p.json.accessToken,body:{tier:'master'}})).status===501 : true);
// 6 social
const soc = await call('/api/auth/social',{method:'POST',body:{provider:'google'}});
ok(PROD?'login social demo: 501 en producción':'(dev) login social demo permitido', PROD ? soc.status===501 : soc.status===200);
// 7 notificaciones IDOR
const nots = await call('/api/notifications',{token:p.json.accessToken});
const nid = nots.json[0]?.id;
ok('IDOR: otro usuario NO puede marcar mi notificación', (await call(`/api/notifications/${nid}/read`,{method:'PATCH',token:a.json.accessToken})).status===404);
ok('el dueño sí puede', (await call(`/api/notifications/${nid}/read`,{method:'PATCH',token:p.json.accessToken})).status===200);
// 8 chat bidireccional
const chat = await call('/api/chats/open',{method:'POST',token:a.json.accessToken,body:{workerId}});
ok('chat abierto con mensaje de sistema (no finge ser el profesional)', chat.status===201 && chat.json.messages[0].from==='system');
ok('cliente envía mensaje', (await call(`/api/chats/${chat.json.id}/messages`,{method:'POST',token:a.json.accessToken,body:{content:'<img src=x onerror=alert(1)> Hola'}})).status===201);
ok('el profesional VE el chat en su bandeja', (await call('/api/chats',{token:p.json.accessToken})).json.some(c=>c.id===chat.json.id && c.role==='worker'));
ok('el profesional RESPONDE', (await call(`/api/chats/${chat.json.id}/messages`,{method:'POST',token:p.json.accessToken,body:{content:'Hola, claro'}})).status===201);
ok('un tercero NO puede leer el chat', (await call(`/api/chats/${chat.json.id}/messages`,{token:b.json.accessToken})).status===404);
ok('el cliente recibió notificación del mensaje del profesional', (await call('/api/notifications',{token:a.json.accessToken})).json.some(n=>n.type==='chat'));
// 8a chat iniciado por el profesional desde una solicitud
ok('profesional abre chat desde una solicitud suya', (await call('/api/chats/open-from-hiring',{method:'POST',token:p.json.accessToken,body:{hiringId:hid}})).status===201);
ok('otro profesional NO puede abrir chat de una solicitud ajena', (await call('/api/chats/open-from-hiring',{method:'POST',token:b.json.accessToken,body:{hiringId:hid}})).status===404);
ok('un cliente NO puede usar open-from-hiring', (await call('/api/chats/open-from-hiring',{method:'POST',token:a.json.accessToken,body:{hiringId:hid}})).status===404);
const inboxList=(await call('/api/chats',{token:p.json.accessToken})).json;
ok('la bandeja del profesional trae clientId y nombre del cliente', inboxList.some(c=>c.role==='worker'&&typeof c.clientId==='number'&&/Cli/.test(c.counterpartName)), JSON.stringify(inboxList[0]));
ok('el cliente NO recibe el clientId de otros', !(await call('/api/chats',{token:a.json.accessToken})).json.some(c=>'clientId' in c));
// 8b foto de perfil
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
ok('foto: formato no permitido (svg) rechazado', (await call('/api/auth/me/avatar',{method:'PUT',token:p.json.accessToken,body:{image:'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='}})).status===400);
ok('foto: PNG falso (bytes que no son PNG) rechazado', (await call('/api/auth/me/avatar',{method:'PUT',token:p.json.accessToken,body:{image:'data:image/png;base64,'+Buffer.from('<html>hola</html>').toString('base64')}})).status===400);
ok('foto: sin sesión no se puede subir', (await call('/api/auth/me/avatar',{method:'PUT',body:{image:PNG}})).status===401);
const up=await call('/api/auth/me/avatar',{method:'PUT',token:p.json.accessToken,body:{image:PNG}});
ok('foto: PNG válido aceptado', up.status===200&&up.json.version>0, JSON.stringify(up.json));
const ws=(await call('/api/workers')).json.find(w=>w.id===workerId);
ok('lista pública de profesionales trae avatarVersion y NO el binario', ws.avatarVersion===up.json.version && !JSON.stringify(ws).includes('iVBOR'));
const pic=await fetch(BASE+`/api/workers/${workerId}/avatar?v=${up.json.version}`);
ok('foto pública servida con su tipo y caché', pic.status===200 && pic.headers.get('content-type')==='image/png' && /max-age/.test(pic.headers.get('cache-control')||'') && pic.headers.get('x-content-type-options')==='nosniff');
ok('profesional sin foto: 404', (await fetch(BASE+'/api/workers/999999/avatar')).status===404);
ok('el dueño recupera su foto', (await call('/api/auth/me/avatar',{token:p.json.accessToken})).json.dataUrl===PNG);
const big='data:image/png;base64,'+Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47]),Buffer.alloc(70*1024,1)]).toString('base64');
ok('foto demasiado pesada rechazada', [413,400].includes((await call('/api/auth/me/avatar',{method:'PUT',token:a.json.accessToken,body:{image:big}})).status));
// 8c soporte
ok('soporte: sin sesión no se puede enviar', (await call('/api/support',{method:'POST',body:{subject:'otro',message:'Mensaje de prueba largo'}})).status===401);
ok('soporte: mensaje muy corto rechazado', (await call('/api/support',{method:'POST',token:a.json.accessToken,body:{subject:'otro',message:'hola'}})).status===400);
ok('soporte: asunto inventado rechazado', (await call('/api/support',{method:'POST',token:a.json.accessToken,body:{subject:'<script>',message:'Mensaje de prueba largo'}})).status===400);
const tk=await call('/api/support',{method:'POST',token:a.json.accessToken,body:{subject:'pago',message:'No puedo completar mi pago, me sale un error.'}});
ok('soporte: ticket creado con folio', tk.status===201 && tk.json.id>=1, JSON.stringify(tk.json));
ok('soporte: un usuario normal no ve los tickets', (await call('/api/admin/support',{token:a.json.accessToken})).status===403);
// 9 estáticos
for (const path of ['/backend/src/server.js','/backend/package.json','/.git/config','/backend/.env','/backend/.data/data.json','/README.md'])
  { const r = await fetch(BASE+path); const t = await r.text(); ok(`no se expone ${path}`, !t.includes('express') && !t.includes('[core]') && !t.includes('JWT') && !t.includes('passwordHash') && !t.includes('# HoDe'), `status ${r.status}`); }
ok('index.html se sirve', (await fetch(BASE+'/')).status===200);
ok('/css/styles.css se sirve', (await fetch(BASE+'/css/styles.css')).status===200);
// 10 cabeceras
const hd = (await fetch(BASE+'/')).headers;
ok('CSP presente', (hd.get('content-security-policy')||'').includes("frame-ancestors 'none'"));
ok('sin X-Powered-By', !hd.get('x-powered-by'));
const chk = await call('/api/hirings',{headers:{}});
ok('rate-limit activo (cabecera)', !!chk.headers.get('ratelimit') || !!chk.headers.get('ratelimit-policy'));
// 11 reset de contraseña
const fp = await call('/api/auth/forgot-password',{method:'POST',body:{email:'cli1@t.com'}});
if (PROD) ok('recuperar contraseña: 503 honesto si no hay correo configurado', fp.status===503, JSON.stringify(fp.json));
else { ok('(dev) forgot devuelve código', fp.status===200 && fp.json.code);
  const rs = await call('/api/auth/reset-password',{method:'POST',body:{email:'cli1@t.com',code:fp.json.code,password:'nuevaClave99'}});
  ok('(dev) reset con código válido', rs.status===200, JSON.stringify(rs.json));
  ok('(dev) login con la clave nueva', (await call('/api/auth/login',{method:'POST',body:{email:'cli1@t.com',password:'nuevaClave99'}})).status===200);
  ok('(dev) el código no se reutiliza', (await call('/api/auth/reset-password',{method:'POST',body:{email:'cli1@t.com',code:fp.json.code,password:'otraClave123'}})).status===400); }
// 12 admin real + identidad
if (process.env.ADMIN_EMAIL) {
  const ad = await call('/api/auth/login',{method:'POST',body:{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}});
  ok('admin del entorno inicia sesión', ad.status===200, JSON.stringify(ad.json));
  ok('admin accede al panel', (await call('/api/admin/users',{token:ad.json.accessToken})).status===200);
  const idr = await call('/api/auth/identity',{method:'POST',token:p.json.accessToken,body:{fullName:'Pro 3',documentId:'ABCD1234',documentType:'ine'}});
  ok('documento enmascarado en la respuesta al usuario', idr.json.documentId==='••••1234', JSON.stringify(idr.json));
  ok('usuario normal no ve la cola de revisión', (await call('/api/admin/identity',{token:p.json.accessToken})).status===403);
  const q = await call('/api/admin/identity',{token:ad.json.accessToken});
  ok('admin ve el documento completo para revisar', q.json[0]?.documentId==='ABCD1234');
  ok('admin ve el ticket de soporte', (await call('/api/admin/support',{token:ad.json.accessToken})).json.some(x=>x.subject==='Problema con pagos'&&x.email==='cli1@t.com'));
  ok('admin aprueba', (await call(`/api/admin/identity/${q.json[0].userId}/approve`,{method:'POST',token:ad.json.accessToken})).status===200);
  ok('el profesional queda verificado', (await call(`/api/workers`)).json.find(w=>w.id===workerId)?.verified===true);
}
console.log(`\n${pass} correctas, ${fail} fallidas`);
process.exit(fail?1:0);
