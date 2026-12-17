/* =============================================================
   Control de producción — lógica de la aplicación
   Reglas fijas: B = 50 m²/caja (5×10), C = 80 m²/caja (4×20),
   D = 90 m²/caja (3×30). Papel recuperado en m²: rollo B 10,
   C 20, D 30, más "otros m²". Sin porcentajes ni pérdidas.
   Un registro por fecha.
   ============================================================= */
(function () {
'use strict';

const M2 = { b: 50, c: 80, d: 90 };          // m² por caja
const RM2 = { rb: 10, rc: 20, rd: 30 };      // m² por rollo recuperado
const FIELDS = ['b', 'c', 'd', 'rb', 'rc', 'rd', 'ro'];

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const f = n => nf.format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const hoyStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fecha = s => pd(s).toLocaleDateString('es-CL', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const mesNom = k => { const [y, m] = k.split('-').map(Number); const t = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const lunes = s => { const d = pd(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const num = v => { const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; };
const prod = r => (r.b || 0) * M2.b + (r.c || 0) * M2.c + (r.d || 0) * M2.d;
const rec = r => (r.rb || 0) * RM2.rb + (r.rc || 0) * RM2.rc + (r.rd || 0) * RM2.rd + (r.ro || 0);
const norm = r => { const o = { fecha: String(r.fecha).slice(0, 10) }; FIELDS.forEach(k => o[k] = num(r[k])); ['b', 'c', 'd'].forEach(k => o[k] = Math.floor(o[k])); return o; };
const validFecha = s => /^\d{4}-\d{2}-\d{2}$/.test(s);

/* ---------------- Almacenamiento ---------------- */
const CFG = window.APP_CONFIG || {};
const CLOUD = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);
let sb = null, user = null;

const Local = {
  KEY: 'produccion_registros_v1',
  read() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}'); } catch (e) { return {}; } },
  write(o) { localStorage.setItem(this.KEY, JSON.stringify(o)); },
  async load() { return Object.values(this.read()).map(norm); },
  async save(r) { const o = this.read(); o[r.fecha] = r; this.write(o); },
  async saveMany(list) { const o = this.read(); list.forEach(r => o[r.fecha] = r); this.write(o); },
  async remove(fe) { const o = this.read(); delete o[fe]; this.write(o); }
};

const Cloud = {
  row(r) { return { user_id: user.id, fecha: r.fecha, b: r.b, c: r.c, d: r.d, rb: r.rb, rc: r.rc, rd: r.rd, ro: r.ro, produccion_m2: prod(r), recuperado_m2: rec(r), actualizado: new Date().toISOString() }; },
  async load() {
    const out = []; let from = 0; const step = 1000;
    for (;;) {
      const { data, error } = await sb.from('registros').select('fecha,b,c,d,rb,rc,rd,ro').order('fecha', { ascending: false }).range(from, from + step - 1);
      if (error) throw error;
      out.push(...data.map(norm));
      if (data.length < step) break;
      from += step;
    }
    return out;
  },
  async save(r) { const { error } = await sb.from('registros').upsert(this.row(r), { onConflict: 'user_id,fecha' }); if (error) throw error; },
  async saveMany(list) { for (let i = 0; i < list.length; i += 500) { const { error } = await sb.from('registros').upsert(list.slice(i, i + 500).map(r => this.row(r)), { onConflict: 'user_id,fecha' }); if (error) throw error; } },
  async remove(fe) { const { error } = await sb.from('registros').delete().eq('fecha', fe); if (error) throw error; }
};
const Store = CLOUD ? Cloud : Local;

/* ---------------- Estado ---------------- */
let byDate = new Map(), recs = [], loadedDate = null;

function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), 2400); }
function estado(t, cls) { const e = $('estado'); e.textContent = t || ''; e.className = cls || ''; }
function confirmar(texto, ok) {
  return new Promise(res => {
    $('m-txt').textContent = texto; $('m-si').textContent = ok || 'Aceptar';
    $('modal').classList.add('on'); $('m-no').focus();
    const fin = v => { $('modal').classList.remove('on'); $('m-si').onclick = $('m-no').onclick = null; res(v); };
    $('m-si').onclick = () => fin(true); $('m-no').onclick = () => fin(false);
  });
}

/* ---------------- Navegación ---------------- */
const VIEWS = ['inicio', 'registrar', 'historial', 'estadisticas'];
function show(v) {
  ['login', ...VIEWS].forEach(x => $('v-' + x).classList.toggle('on', x === v));
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
}
function route() {
  if (CLOUD && !user) { show('login'); document.body.classList.add('out'); return; }
  document.body.classList.remove('out');
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
  show(v);
  if (v === 'registrar') { if (!$('f-fecha').value) $('f-fecha').value = hoyStr(); onFecha(); }
  scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------------- Formulario ---------------- */
function leer() { const r = {}; FIELDS.forEach(k => r[k] = num($('f-' + k).value)); ['b', 'c', 'd'].forEach(k => r[k] = Math.floor(r[k])); return r; }
function calc() { const r = leer(); $('f-prod').textContent = f(prod(r)); $('f-rec').textContent = f(rec(r)); }
function llenar(r) { FIELDS.forEach(k => $('f-' + k).value = r ? (r[k] || 0) : 0); calc(); }
function onFecha() {
  const d = $('f-fecha').value, r = byDate.get(d);
  if (r) {
    llenar(r); loadedDate = d;
    $('aviso').style.display = 'block';
    $('aviso').textContent = 'Ya existe un registro para ' + fecha(d) + '. Lo estás editando: al guardar se reemplaza, no se duplica.';
    $('guardar').textContent = 'Guardar cambios'; $('borrar').hidden = false; $('f-tit').textContent = 'Editar registro';
  } else {
    if (loadedDate) llenar(null);
    loadedDate = null; $('aviso').style.display = 'none';
    $('guardar').textContent = 'Guardar registro'; $('borrar').hidden = true; $('f-tit').textContent = 'Registrar producción';
  }
}
FIELDS.forEach(k => { $('f-' + k).addEventListener('input', calc); $('f-' + k).addEventListener('focus', e => e.target.select()); });
$('f-fecha').addEventListener('change', onFecha);
$('limpiar').addEventListener('click', () => { llenar(null); loadedDate = null; $('f-fecha').value = hoyStr(); onFecha(); });
function abrir(d) { $('f-fecha').value = d; onFecha(); location.hash = 'registrar'; }
$('ir-hoy').addEventListener('click', () => abrir(hoyStr()));

$('frm').addEventListener('submit', async e => {
  e.preventDefault();
  const d = $('f-fecha').value;
  if (!validFecha(d)) { toast('Elige una fecha'); return; }
  const r = { fecha: d, ...leer() }, existia = byDate.has(d);
  const b = $('guardar'); b.disabled = true;
  try { await Store.save(r); byDate.set(d, r); render(); toast(existia ? 'Registro actualizado' : 'Registro guardado'); onFecha(); }
  catch (err) { console.error(err); toast('No se pudo guardar. Revisa tu conexión.'); }
  finally { b.disabled = false; }
});

$('borrar').addEventListener('click', async () => {
  const d = $('f-fecha').value;
  if (!await confirmar('¿Eliminar el registro de ' + fecha(d) + '? Esta acción no se puede deshacer.', 'Eliminar')) return;
  try { await Store.remove(d); byDate.delete(d); loadedDate = d; render(); onFecha(); toast('Registro eliminado'); }
  catch (err) { console.error(err); toast('No se pudo eliminar'); }
});

/* ---------------- Tablas ---------------- */
function tablaRegistros(list) {
  if (!list.length) return '<p class="vacio">Aún no hay registros.</p>';
  return '<table class="stack"><thead><tr><th>Fecha</th><th>Cajas B</th><th>Cajas C</th><th>Cajas D</th><th>Producción m²</th><th>Recuperado m²</th></tr></thead><tbody>' +
    list.map(r => '<tr class="cl" data-d="' + esc(r.fecha) + '" tabindex="0"><td data-l="Fecha">' + esc(fecha(r.fecha)) + '</td><td data-l="Cajas B" class="num">' + f(r.b) + '</td><td data-l="Cajas C" class="num">' + f(r.c) + '</td><td data-l="Cajas D" class="num">' + f(r.d) + '</td><td data-l="Producción m²" class="num"><b>' + f(prod(r)) + '</b></td><td data-l="Recuperado m²" class="num">' + f(rec(r)) + '</td></tr>').join('') + '</tbody></table>';
}
function clicks(el) { el.querySelectorAll('tr.cl').forEach(tr => { tr.addEventListener('click', () => abrir(tr.dataset.d)); tr.addEventListener('keydown', e => { if (e.key === 'Enter') abrir(tr.dataset.d); }); }); }
function agrupar(keyFn) {
  const g = new Map();
  recs.forEach(r => { const k = keyFn(r.fecha); const o = g.get(k) || { k, dias: 0, p: 0, r: 0 }; o.dias++; o.p += prod(r); o.r += rec(r); g.set(k, o); });
  return [...g.values()].sort((a, b) => a.k < b.k ? 1 : -1);
}
function tablaGrupos(gs, label, nom) {
  if (!gs.length) return '<p class="vacio">Sin datos.</p>';
  const H = [label, 'Días', 'Producción m²', 'Promedio diario m²', 'Recuperado m²', 'Prom. recuperado m²'];
  return '<table class="stack"><thead><tr>' + H.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    gs.map(g => '<tr><td data-l="' + H[0] + '">' + esc(nom(g.k)) + '</td><td data-l="' + H[1] + '" class="num">' + g.dias + '</td><td data-l="' + H[2] + '" class="num"><b>' + f(g.p) + '</b></td><td data-l="' + H[3] + '" class="num">' + f(g.p / g.dias) + '</td><td data-l="' + H[4] + '" class="num">' + f(g.r) + '</td><td data-l="' + H[5] + '" class="num">' + f(g.r / g.dias) + '</td></tr>').join('') + '</tbody></table>';
}

/* ---------------- Render ---------------- */
function render() {
  recs = [...byDate.values()].sort((a, b) => a.fecha < b.fecha ? 1 : -1);
  const hoy = hoyStr(), rh = byDate.get(hoy);
  const totP = recs.reduce((s, r) => s + prod(r), 0), totR = recs.reduce((s, r) => s + rec(r), 0), n = recs.length;
  $('hoy-t').textContent = 'Hoy, ' + fecha(hoy);
  $('d-prod').textContent = rh ? f(prod(rh)) + ' m²' : '—';
  $('d-det').textContent = rh ? 'B ' + f(rh.b) + ' · C ' + f(rh.c) + ' · D ' + f(rh.d) + ' cajas' : 'Sin registro para hoy';
  $('d-rec').textContent = rh ? f(rec(rh)) : '—';
  $('d-acum').textContent = f(totP);
  $('d-dias').textContent = 'm² en ' + n + (n === 1 ? ' día registrado' : ' días registrados');
  const mk = hoy.slice(0, 7);
  $('d-mes').textContent = f(recs.filter(r => r.fecha.startsWith(mk)).reduce((s, r) => s + prod(r), 0));
  $('d-mes-i').textContent = 'm² en ' + mesNom(mk).toLowerCase();
  $('ir-hoy').textContent = rh ? 'Editar el registro de hoy' : 'Registrar producción de hoy';
  $('ult').innerHTML = tablaRegistros(recs.slice(0, 5)); clicks($('ult'));

  const sel = $('h-mes'), cur = sel.value, meses = [...new Set(recs.map(r => r.fecha.slice(0, 7)))];
  sel.innerHTML = '<option value="">Todos</option>' + meses.map(m => '<option value="' + esc(m) + '">' + esc(mesNom(m)) + '</option>').join('');
  sel.value = meses.includes(cur) ? cur : '';
  renderHist();

  $('s-acum').textContent = f(totP); $('s-rec').textContent = f(totR);
  $('s-prom').textContent = n ? f(totP / n) : '—'; $('s-promr').textContent = n ? f(totR / n) : '—';
  $('s-dias').textContent = 'm² por día registrado (' + n + ' días)';
  const last = recs.slice(0, 30).reverse(), mx = Math.max(1, ...last.map(prod));
  $('chart').innerHTML = last.map(r => '<div style="height:' + Math.max(1, prod(r) / mx * 100) + '%" data-t="' + esc(fecha(r.fecha)) + ': ' + f(prod(r)) + ' m²" tabindex="0"></div>').join('');
  $('chart').querySelectorAll('div').forEach(b => { const s = () => $('tip').textContent = b.dataset.t; b.addEventListener('mouseenter', s); b.addEventListener('click', s); b.addEventListener('focus', s); });
  $('cx1').textContent = last[0] ? fecha(last[0].fecha) : ''; $('cx2').textContent = last.length > 1 ? fecha(last[last.length - 1].fecha) : '';
  $('tip').textContent = last.length ? 'Toca una barra para ver el detalle.' : 'Aún no hay registros.';
  $('sem').innerHTML = tablaGrupos(agrupar(lunes), 'Semana', k => 'Semana del ' + pd(k).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' }));
  $('mes').innerHTML = tablaGrupos(agrupar(s => s.slice(0, 7)), 'Mes', mesNom);
}
function renderHist() { const m = $('h-mes').value; $('hist').innerHTML = tablaRegistros(m ? recs.filter(r => r.fecha.startsWith(m)) : recs); clicks($('hist')); }
$('h-mes').addEventListener('change', renderHist);

/* ---------------- Exportar / respaldo ---------------- */
function bajar(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function cargarXLSX() { return window.XLSX ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }

$('xls').addEventListener('click', async () => {
  const b = $('xls'); b.disabled = true; b.textContent = 'Preparando…';
  try {
    await cargarXLSX();
    const asc = [...recs].reverse();
    const rows = asc.map(r => ({ 'Fecha': r.fecha, 'Cajas B': r.b, 'Cajas C': r.c, 'Cajas D': r.d, 'Producción B m²': r.b * 50, 'Producción C m²': r.c * 80, 'Producción D m²': r.d * 90, 'Producción total m²': prod(r), 'Rollos recuperados B': r.rb, 'Rollos recuperados C': r.rc, 'Rollos recuperados D': r.rd, 'Otros recuperado m²': r.ro, 'Papel recuperado m²': rec(r) }));
    const g = (fn, lab) => agrupar(fn).reverse().map(x => ({ [lab]: x.k, 'Días registrados': x.dias, 'Producción m²': x.p, 'Promedio diario m²': Math.round(x.p / x.dias * 10) / 10, 'Recuperado m²': x.r }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Registros');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(g(lunes, 'Semana (lunes)')), 'Por semana');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(g(s => s.slice(0, 7), 'Mes')), 'Por mes');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    bajar(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'produccion_' + hoyStr() + '.xlsx');
  } catch (err) { console.error(err); toast('No se pudo generar el Excel (¿sin internet?)'); }
  finally { b.disabled = false; b.textContent = 'Exportar a Excel'; }
});

$('bak').addEventListener('click', () => {
  const data = { app: 'control-produccion', version: 1, exportado: new Date().toISOString(), registros: [...recs].reverse() };
  bajar(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'respaldo_produccion_' + hoyStr() + '.json');
});

$('imp').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    const list = (Array.isArray(j) ? j : j.registros || []).filter(r => r && validFecha(String(r.fecha).slice(0, 10))).map(norm);
    if (!list.length) { toast('El archivo no tiene registros válidos'); return; }
    const rep = list.filter(r => byDate.has(r.fecha)).length;
    if (!await confirmar('Se importarán ' + list.length + ' registros.' + (rep ? ' ' + rep + ' fechas ya existen y se reemplazarán.' : ''), 'Importar')) return;
    await Store.saveMany(list);
    list.forEach(r => byDate.set(r.fecha, r)); render(); toast('Respaldo importado');
  } catch (err) { console.error(err); toast('No se pudo leer el respaldo'); }
});

/* ---------------- Inicio de sesión ---------------- */
async function cargar() {
  estado('Cargando registros…');
  try { const list = await Store.load(); byDate = new Map(list.map(r => [r.fecha, r])); render(); estado(CLOUD ? '' : 'Modo local: los datos se guardan solo en este navegador. Para usar la nube, completa config.js (ver LEEME).', CLOUD ? '' : 'warn'); }
  catch (err) { console.error(err); estado('No se pudieron cargar los registros. Revisa tu conexión y recarga la página.', 'err'); }
}

$('flogin').addEventListener('submit', async e => {
  e.preventDefault();
  $('l-err').textContent = ''; $('l-btn').disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: $('l-email').value.trim(), password: $('l-pass').value });
  $('l-btn').disabled = false;
  if (error) { $('l-err').textContent = 'Correo o contraseña incorrectos.'; return; }
  $('l-pass').value = '';
});
$('salir').addEventListener('click', async () => { await sb.auth.signOut(); });

async function start() {
  $('f-fecha').value = hoyStr(); calc(); render();
  if (!CLOUD) {
    if ((CFG.SUPABASE_URL || CFG.SUPABASE_ANON_KEY) && !window.supabase) estado('No se pudo cargar Supabase (¿sin internet?).', 'err');
    route(); await cargar(); return;
  }
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const { data } = await sb.auth.getSession();
  user = data.session ? data.session.user : null;
  sb.auth.onAuthStateChange((_ev, session) => {
    const antes = user && user.id; user = session ? session.user : null;
    $('salir').hidden = !user;
    if ((user && user.id) !== antes) { byDate = new Map(); render(); route(); if (user) cargar(); else estado(''); }
  });
  $('salir').hidden = !user;
  route();
  if (user) await cargar();
}
start();

/* PWA: funciona sin conexión para abrir la app (los datos requieren internet en modo nube) */
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
