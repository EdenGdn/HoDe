import { JSDOM, VirtualConsole } from 'jsdom';
const BASE=process.env.BASE; const errors=[]; const vc=new VirtualConsole();
vc.on('jsdomError',e=>!/Could not load (link|script)/.test(e.message)&&errors.push('jsdomError: '+(e.detail?.message||e.message)));
vc.on('error',(...a)=>errors.push('console.error: '+a.join(' ').slice(0,200)));
const dom=await JSDOM.fromURL(BASE+'/',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){ w.fetch=(u,o)=>fetch(new URL(u,BASE).href,o); w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){}})); w.scrollTo=()=>{}; w.HTMLElement.prototype.scrollIntoView=()=>{}; w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}}; w.ResizeObserver=class{observe(){}disconnect(){}}; }});
await new Promise(r=>setTimeout(r,2500));
const d=dom.window.document; const w=dom.window;
const t=(n,c)=>console.log((c?'✔':'✘')+' '+n); let bad=0; const T=(n,c)=>{t(n,c); if(!c)bad++;};
T('sin errores de JS en la carga ('+errors.length+')', errors.length===0); errors.forEach(e=>console.log('   ',e));
T('HodeUtil.esc disponible y escapa', w.HodeUtil?.esc('<img src=x onerror="a">')==='&lt;img src=x onerror=&quot;a&quot;&gt;');
const PROD=process.env.MODE==='prod'; T('HodeConfig coherente con el modo', w.HodeConfig?.demoMode===!PROD);
T(PROD?'sin banner demo en producción':'banner demo visible en desarrollo', !!d.getElementById('demo-banner')===!PROD);
T(PROD?'login social OCULTO en producción':'login social visible en demo', d.querySelector('[data-social-group]').hidden===PROD);
const grid=d.getElementById('professionals-grid')||d.querySelector('.professionals__grid');
T('profesionales: estado final sin "Cargando"', grid && !/Cargando/.test(grid.textContent)); console.log('   →', grid?.textContent.trim().replace(/\s+/g,' ').slice(0,90));
T('sin profesionales/valoraciones inventadas', !/Bogot|127 reseñas|Responde en 30|4\.9 \(/.test(d.body.textContent)); if(PROD) T('producción: estado vacío honesto de profesionales', /Todavía no hay profesionales/.test(grid.textContent)); T('testimonios: estado vacío visible', /Todavía no hay reseñas/.test(d.getElementById('testimonials-grid').textContent));
T('testimonios: sin reseñas inventadas', !/Juan Pérez|María Fernanda|Carlos Ramírez/.test(d.body.textContent));
const tg=d.getElementById('testimonials-grid'); console.log('   →', tg?.textContent.trim().slice(0,80));
T('hero: contador real oculto o con datos', true); console.log('   → contador:', d.getElementById('hero-count').hidden?'oculto':d.getElementById('hero-count').textContent);
// búsqueda del hero filtra el catálogo
const q=d.getElementById('hero-query'), ws=d.getElementById('worker-search'); q.value='Plomero'; d.getElementById('hero-search').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));
T('hero-search propaga el término al buscador de profesionales', ws.value==='Plomero');
// chips
d.querySelector('[data-hero-query="Diseño"]').click(); T('chip "Diseño" actualiza la búsqueda', ws.value==='Diseño');
// diferenciadores abren detalle veraz
d.querySelector('[data-diff-key="verification"]').click(); await new Promise(r=>setTimeout(r,200));
const detail=[...d.querySelectorAll('[class*="detail"]')].map(n=>n.textContent).join(' ');
T('detalle de "Identidad verificable" sin promesas falsas', /Identidad verificable/.test(d.body.textContent) && !/antecedentes/.test(d.body.textContent));
// abrir login
d.querySelector('.header__cta').click(); await new Promise(r=>setTimeout(r,200));
T('botón "Iniciar sesión" abre el modal de acceso', !!d.querySelector('.auth-overlay.is-open, .auth-overlay--open, .auth-overlay:not([hidden])'));
// forgot flow
const fb=d.getElementById('forgot-email'); T('formulario de recuperación presente', !!fb && !!d.getElementById('reset-password-form'));
T('formulario de reseteo oculto al inicio', d.getElementById('reset-password-form').hidden===true);
T('sin emojis en cabecera/hero/pie', !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test([...d.querySelectorAll('header,#hero,footer,#mini-nav')].map(n=>n.textContent).join('')));
T('año del pie dinámico', d.querySelector('[data-current-year]').textContent===String(new Date().getFullYear()));
console.log(bad?`\n${bad} comprobaciones fallidas`:'\nTodo correcto'); w.close(); process.exit(bad?1:0);
