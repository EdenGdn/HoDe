import { MongoClient } from 'mongodb'; import { spawn } from 'child_process';
const URI='mongodb://127.0.0.1:27117', DB='hode_test_'+Date.now(), PORT=4171, BASE='http://localhost:'+PORT;
let pass=0,fail=0; const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'✔ ':'✘ ')+n+(c?'':'  → '+x))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const start=()=>{const p=spawn('node',['src/server.js'],{cwd:new URL('..',import.meta.url).pathname,env:{...process.env,PORT:String(PORT),MONGODB_URI:URI,MONGODB_DB:DB,NODE_ENV:'development'},stdio:['ignore','pipe','pipe']}); p.out='';p.stdout.on('data',d=>p.out+=d);p.stderr.on('data',d=>p.out+=d);return p};
const stop=async(p)=>{p.kill('SIGTERM'); await new Promise(r=>p.on('exit',r));};
const call=async(path,{method='GET',token,body,cookie}={})=>{const r=await fetch(BASE+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let j=null;try{j=await r.json()}catch{};return{status:r.status,json:j,cookie:(r.headers.get('set-cookie')||'').split(';')[0]}};
const client=new MongoClient(URI); await client.connect(); const db=client.db(DB);

let s=start(); await sleep(2500);
ok('arranca con MongoDB', /Almacenamiento: MongoDB/.test(s.out), s.out.slice(0,300));
const h=await call('/health'); ok('/health informa storage=mongo y db=up', h.json.storage==='mongo'&&h.json.db==='up', JSON.stringify(h.json));
const a=await call('/api/auth/register/client',{method:'POST',body:{name:'Ana',email:'ana@t.com',password:'password123',phone:'4441234567',city:'SLP',need:'Hogar'}});
const p=await call('/api/auth/register/pro',{method:'POST',body:{name:'Pedro',email:'pedro@t.com',password:'password123',specialty:'Plomero',experience:3,city:'SLP',document:'ABCD1234',bio:'Plomero con experiencia real'}});
ok('registro cliente y profesional', a.status===201&&p.status===201);
const login=await call('/api/auth/login',{method:'POST',body:{email:'ana@t.com',password:'password123'}});
const cookie=login.cookie; ok('login entrega cookie de sesión', cookie.startsWith('hode_refresh_token='));
const workerId=(await call('/api/auth/me',{token:p.json.accessToken})).json.workerId;
const hi=await call('/api/hirings',{method:'POST',token:a.json.accessToken,body:{workerId,description:'Arreglar fuga',amount:500}});
const chat=await call('/api/chats/open',{method:'POST',token:a.json.accessToken,body:{workerId}});
await call(`/api/chats/${chat.json.id}/messages`,{method:'POST',token:a.json.accessToken,body:{content:'Hola, ¿puedes venir mañana?'}});
await sleep(900); // guardado tras petición (~300ms)
ok('users en Mongo (sin contraseña en claro)', await db.collection('users').countDocuments()===2 && !(await db.collection('users').findOne({email:'ana@t.com'})).password);
ok('worker, hiring y chat guardados', await db.collection('workers').countDocuments({userId:{$exists:true}})===1 && await db.collection('hirings').countDocuments()===1 && await db.collection('chats').countDocuments()===1);
const tokDocs=await db.collection('refreshTokens').find().toArray();
ok('sesiones guardadas con HASH (no el token), con expiresAt Date', tokDocs.length>=1 && /^[0-9a-f]{64}$/.test(tokDocs[0]._id) && tokDocs[0].expiresAt instanceof Date);
const idx=await db.collection('refreshTokens').indexes(); ok('índice TTL de sesiones creado', idx.some(i=>i.expireAfterSeconds===0));
ok('secuencias guardadas', !!(await db.collection('meta').findOne({_id:'sequences'})));

// escritura incremental: cambiar solo 1 documento
const before=await db.collection('users').findOne({email:'pedro@t.com'});
await db.collection('users').updateOne({_id:before._id},{$set:{__marca:'no-tocar'}}); // si el servidor reescribe todo, esta marca desaparece
await call('/api/hirings/'+hi.json.id+'/status',{method:'PATCH',token:p.json.accessToken,body:{status:'active'}}); await sleep(900);
ok('escritura incremental: no se reescribieron documentos sin cambios', (await db.collection('users').findOne({_id:before._id})).__marca==='no-tocar');
ok('el cambio sí se guardó', (await db.collection('hirings').findOne({_id:hi.json.id})).status==='active');

// reinicio del servidor
await stop(s); s=start(); await sleep(2500);
ok('tras reiniciar: carga datos de Mongo', /Datos cargados desde MongoDB.*2 usuarios/.test(s.out), s.out.slice(0,400));
const l2=await call('/api/auth/login',{method:'POST',body:{email:'ana@t.com',password:'password123'}}); ok('login sigue funcionando tras reiniciar', l2.status===200);
const rf=await call('/api/auth/refresh',{method:'POST',cookie}); ok('LA SESIÓN ANTERIOR SOBREVIVE al reinicio (refresh con la cookie vieja)', rf.status===200&&!!rf.json.accessToken, JSON.stringify(rf.json));
ok('chat y mensaje persistidos', (await call('/api/chats/'+chat.json.id+'/messages',{token:rf.json.accessToken})).json.some(m=>/mañana/.test(m.content)));
ok('contratación persistida con su estado', (await call('/api/hirings',{token:rf.json.accessToken})).json[0]?.status==='active');
const reg3=await call('/api/auth/register/client',{method:'POST',body:{name:'Luz',email:'luz@t.com',password:'password123',phone:'4441234567',city:'SLP',need:'Hogar'}});
ok('los IDs continúan sin colisionar tras reiniciar', reg3.json.user.id===3, JSON.stringify(reg3.json.user));
// logout revoca y se elimina de Mongo
const outTok=await call('/api/auth/logout',{method:'POST',cookie}); await sleep(900);
ok('logout revoca la sesión', (await call('/api/auth/refresh',{method:'POST',cookie})).status===401);
await stop(s); await client.db(DB).dropDatabase(); await client.close();
console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail?1:0);
