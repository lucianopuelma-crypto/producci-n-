/* =============================================================
   Control de producción v2
   - Pallets por máquina: C2 (35 cajas) y M (60 bobinas)
   - Registro diario: cajas B/C/D (50/80/90 m²) y papel recuperado
   - Trabajador ve lo suyo; director ve todo el equipo
   ============================================================= */
(function () {
'use strict';

/* ---------- Configuración de máquinas (editar aquí si cambian) ---------- */
const MAQUINAS = [
  { id: 'C2', nombre: 'Calandra 2', capacidad: 35, unidad: 'cajas', cls: '' },
  { id: 'M',  nombre: 'Emerson',    capacidad: 60, unidad: 'bobinas', cls: 'm' }
];
const M2 = { b: 50, c: 80, d: 90 };       // m² por caja
const RM2 = { rb: 10, rc: 20, rd: 30 };   // m² por rollo recuperado
const FIELDS = ['b', 'c', 'd', 'rb', 'rc', 'rd', 'ro'];

/* ---------- Utilidades ---------- */
const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const f = n => nf.format(n || 0);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const hoyStr = () => dstr(new Date());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fecha = s => pd(s).toLocaleDateString('es-CL', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const hora = iso => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
const mesNom = k => { const [y, m] = k.split('-').map(Number); const t = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const lunes = s => { const d = pd(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dstr(d); };
const num = v => { const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; };
const prod = r => (r.b || 0) * M2.b + (r.c || 0) * M2.c + (r.d || 0) * M2.d;
const rec = r => (r.rb || 0) * RM2.rb + (r.rc || 0) * RM2.rc + (r.rd || 0) * RM2.rd + (r.ro || 0);
const quien = e => e ? String(e).split('@')[0] : '—';
const maq = id => MAQUINAS.find(m => m.id === id) || { id, nombre: 'Máquina ' + id, capacidad: 1, unidad: 'unidades', cls: '' };
const errTxt = err => (err && (err.message || err.error_description || err.details || err.hint)) || String(err);

/* ---------- Estado ---------- */
const CFG = window.APP_CONFIG || {};
let sb = null, me = null, isDir = false;
const perf = new Map();   // user_id -> nombre
let registros = [], pallets = [];
let ver = '';                 // filtro de usuario (solo director)
let histTab = 'pallets', modoDia = 'cajas', ultimaCarga = null;

function toast(t, ms) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), ms || 2400); }
function estado(t, cls) { const e = $('estado'); e.textContent = t || ''; e.className = cls || ''; }

/* ---------- Modal ---------- */
function abrirModal(html) { $('m-box').innerHTML = html; $('modal').classList.add('on'); }
function cerrarModal() { $('modal').classList.remove('on'); $('m-box').innerHTML = ''; }
$('modal').addEventListener('click', e => { if (e.target.id === 'modal' && !nombreObligatorio) cerrarModal(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !nombreObligatorio) cerrarModal(); });
function confirmar(texto, ok) {
  return new Promise(res => {
    abrirModal('<p style="font-size:17px;margin:0 0 16px"></p><div class="acc"><button class="btn" id="m-si" type="button"></button><button class="btn s" id="m-no" type="button">Cancelar</button></div>');
    $('m-box').querySelector('p').textContent = texto; $('m-si').textContent = ok || 'Aceptar';
    $('m-si').onclick = () => { cerrarModal(); res(true); };
    $('m-no').onclick = () => { cerrarModal(); res(false); };
  });
}

/* ---------- Datos visibles según filtro ---------- */
const visR = () => registros.filter(r => !ver || r.user_id === ver);
const visP = () => pallets.filter(p => !ver || p.user_id === ver);
const nombreDe = x => (x && (perf.get(x.user_id) || x.autor_nombre || quien(x.autor_email))) || '—';
const nombreId = id => perf.get(id) || (([...registros, ...pallets].find(x => x.user_id === id)) ? nombreDe([...registros, ...pallets].find(x => x.user_id === id)) : '—');
const puedeEditarP = p => isDir || (p.user_id === me.id && dstr(new Date(p.creado)) === hoyStr());

/* Resumen de pallets: {C2:{pal,uni,inc}, M:{...}} */
function resumenP(list) {
  const o = {}; MAQUINAS.forEach(m => o[m.id] = { pal: 0, uni: 0, inc: 0, sueltas: 0 });
  list.forEach(p => { const x = o[p.maquina] || (o[p.maquina] = { pal: 0, uni: 0, inc: 0, sueltas: 0 }); x.uni += p.unidades; if (p.completo) x.pal++; else { x.inc++; x.sueltas += p.unidades; } });
  return o;
}
const txtRes = (m, x) => x.pal + (x.pal === 1 ? ' pallet' : ' pallets') + (x.sueltas ? ' + ' + f(x.sueltas) + ' ' + m.unidad + ' sueltas' : '');

/* ---------- Carga ---------- */
async function traer(tabla, cols, orden) {
  const out = []; let from = 0; const step = 1000;
  for (;;) {
    const { data, error } = await sb.from(tabla).select(cols).order(orden, { ascending: false }).range(from, from + step - 1);
    if (error) throw error;
    out.push(...data); if (data.length < step) break; from += step;
  }
  return out;
}
async function cargar(silencioso) {
  if (!me) return;
  if (!silencioso) estado('Cargando…');
  try {
    const [r, p] = await Promise.all([
      traer('registros', 'user_id,autor_email,autor_nombre,fecha,b,c,d,rb,rc,rd,ro', 'fecha'),
      traer('pallets', 'id,user_id,autor_email,autor_nombre,maquina,unidades,completo,fecha,creado', 'creado'),
      traer('perfiles', 'user_id,email,nombre', 'user_id').then(ps => { perf.clear(); ps.forEach(x => perf.set(x.user_id, x.nombre)); })
    ]);
    registros = r.map(x => ({ ...x, fecha: String(x.fecha).slice(0, 10), b: +x.b || 0, c: +x.c || 0, d: +x.d || 0, rb: +x.rb || 0, rc: +x.rc || 0, rd: +x.rd || 0, ro: +x.ro || 0 }));
    pallets = p.map(x => ({ ...x, fecha: String(x.fecha).slice(0, 10), unidades: +x.unidades || 0 }));
    ultimaCarga = new Date();
    if (perf.get(me.id)) me.nombre = perf.get(me.id);
    llenarFiltro(); render();
    if (!perf.get(me.id)) pedirNombre(true);
    estado('Actualizado ' + ultimaCarga.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }));
  } catch (err) { console.error(err); estado('No se pudieron cargar los datos: ' + errTxt(err), 'err'); }
}
function llenarFiltro() {
  $('barra').hidden = !isDir;
  if (!isDir) { ver = ''; return; }
  const us = [...new Set([...registros, ...pallets].map(x => x.user_id).concat([...perf.keys()]).filter(Boolean))].sort((a, b) => nombreId(a).localeCompare(nombreId(b)));
  const sel = $('ver');
  sel.innerHTML = '<option value="">Todo el equipo</option>' + us.map(u => '<option value="' + esc(u) + '">' + esc(nombreId(u)) + (u === me.id ? ' (yo)' : '') + '</option>').join('');
  sel.value = us.includes(ver) ? ver : '';
  ver = sel.value;
}
$('ver').addEventListener('change', e => { ver = e.target.value; render(); });

/* ---------- Navegación ---------- */
const VIEWS = ['inicio', 'registrar', 'cajas', 'papel', 'itinerario', 'historial', 'estadisticas'];
function show(id) {
  ['login', 'inicio', 'registrar', 'dia', 'itinerario', 'historial', 'estadisticas'].forEach(x => $('v-' + x).classList.toggle('on', x === id));
}
function route() {
  if (!me) { show('login'); document.body.classList.add('out'); return; }
  document.body.classList.remove('out');
  const h = location.hash.slice(1), v = VIEWS.includes(h) ? h : 'inicio';
  const nav = (v === 'cajas' || v === 'papel') ? 'registrar' : v;
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === nav));
  $('barra').hidden = !isDir || v === 'itinerario';
  if (v === 'cajas' || v === 'papel') { modoDia = v; abrirDia(); show('dia'); }
  else show(v);
  scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------- Pallets ---------- */
async function insertarPallet(m, unidades, completo, fechaSel) {
  const row = { user_id: me.id, autor_email: me.email, autor_nombre: me.nombre || null, maquina: m.id, unidades, completo };
  row.fecha = fechaSel || hoyStr();
  const { data, error } = await sb.from('pallets').insert(row).select('id,user_id,autor_email,autor_nombre,maquina,unidades,completo,fecha,creado').single();
  if (error) throw error;
  pallets.unshift({ ...data, fecha: String(data.fecha).slice(0, 10), unidades: +data.unidades });
  render();
}
function renderMaquinas() {
  const hoy = hoyStr(), propios = pallets.filter(p => p.user_id === me.id && p.fecha === hoy);
  const res = resumenP(propios);
  $('maqs').innerHTML = MAQUINAS.map(m => {
    const x = res[m.id];
    return '<div class="maq ' + m.cls + '"><h4>' + esc(m.nombre) + '</h4><p class="sub">Pallet completo = ' + m.capacidad + ' ' + m.unidad + '</p>' +
      '<p class="cnt">Tus registros de hoy<b class="num">' + f(x.uni) + ' ' + m.unidad + '</b>' + esc(txtRes(m, x)) + '</p>' +
      '<button class="btn plus" type="button" data-plus="' + m.id + '">+1 pallet completo</button>' +
      '<button class="btn s" type="button" data-inc="' + m.id + '">Pallet incompleto u otra fecha…</button></div>';
  }).join('');
}
$('maqs').addEventListener('click', async e => {
  const bp = e.target.closest('[data-plus]'), bi = e.target.closest('[data-inc]');
  if (bp) {
    const m = maq(bp.dataset.plus); bp.disabled = true;
    try { await insertarPallet(m, m.capacidad, true); toast('✓ Pallet ' + m.nombre + ' registrado (' + m.capacidad + ' ' + m.unidad + ')'); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
    finally { setTimeout(() => { const b = document.querySelector('[data-plus="' + m.id + '"]'); if (b) b.disabled = false; }, 1200); }
  }
  if (bi) formIncompleto(maq(bi.dataset.inc));
});
function formIncompleto(m) {
  abrirModal('<h3>' + esc(m.nombre) + '</h3><form id="finc">' +
    '<div class="row"><label for="i-u">Cantidad de ' + m.unidad + '<small>Pallet completo = ' + m.capacidad + '</small></label><input type="number" id="i-u" min="1" step="1" inputmode="numeric" required></div>' +
    '<div class="row"><label for="i-f">Fecha</label><input type="date" id="i-f" required></div>' +
    '<p class="mut">Si pones ' + m.capacidad + ' o más, se guarda como pallet completo.</p>' +
    '<div class="acc"><button class="btn" type="submit">Guardar</button><button class="btn s" type="button" id="i-x">Cancelar</button></div></form>');
  $('i-f').value = hoyStr(); $('i-f').max = hoyStr(); $('i-u').focus();
  $('i-x').onclick = cerrarModal;
  $('finc').onsubmit = async ev => {
    ev.preventDefault();
    const u = Math.floor(num($('i-u').value)), fe = $('i-f').value;
    if (!u) { toast('Escribe la cantidad'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fe)) { toast('Elige una fecha'); return; }
    try { await insertarPallet(m, u, u >= m.capacidad, fe); cerrarModal(); toast('✓ Guardado: ' + u + ' ' + m.unidad + ' en ' + m.nombre); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
  };
}
function listaPallets(list, conFecha) {
  if (!list.length) return '<p class="vacio">Sin pallets registrados.</p>';
  return '<ul class="items">' + list.map(p => {
    const m = maq(p.maquina);
    return '<li><span class="tag ' + esc(p.maquina) + '">' + esc(m.nombre) + '</span>' +
      '<span class="t"><b class="num">' + f(p.unidades) + ' ' + esc(m.unidad) + '</b>' + (p.completo ? '' : ' <span class="tag inc">incompleto</span>') +
      '<small>' + (conFecha ? esc(fecha(p.fecha)) + ' · ' : '') + esc(hora(p.creado)) + ' · ' + esc(nombreDe(p)) + '</small></span>' +
      (puedeEditarP(p) ? '<button class="del" type="button" data-del="' + esc(p.id) + '">Borrar</button>' : '') + '</li>';
  }).join('') + '</ul>';
}
async function borrarPallet(id) {
  const p = pallets.find(x => String(x.id) === String(id)); if (!p) return;
  const m = maq(p.maquina);
  if (!await confirmar('¿Borrar ' + p.unidades + ' ' + m.unidad + ' de ' + m.nombre + ' (' + fecha(p.fecha) + ' ' + hora(p.creado) + ')?', 'Borrar')) return;
  const { error } = await sb.from('pallets').delete().eq('id', p.id);
  if (error) { toast('No se pudo borrar: ' + errTxt(error), 8000); return; }
  pallets = pallets.filter(x => x !== p); render(); toast('Registro borrado');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) borrarPallet(b.dataset.del); });

/* ---------- Registro diario (cajas / papel) ---------- */
const propio = fe => registros.find(r => r.user_id === me.id && r.fecha === fe);
function leer() { const r = {}; FIELDS.forEach(k => r[k] = num($('f-' + k).value)); ['b', 'c', 'd'].forEach(k => r[k] = Math.floor(r[k])); return r; }
function calc() { const r = leer(); $('f-prod').textContent = f(prod(r)); $('f-rec').textContent = f(rec(r)); }
function llenar(r) { FIELDS.forEach(k => $('f-' + k).value = r ? (r[k] || 0) : 0); calc(); }
function abrirDia() {
  $('g-cajas').hidden = modoDia !== 'cajas'; $('g-papel').hidden = modoDia !== 'papel';
  $('f-tit').textContent = modoDia === 'cajas' ? 'Cajas B / C / D' : 'Papel recuperado';
  if (!$('f-fecha').value) $('f-fecha').value = hoyStr();
  onFecha();
}
function onFecha() {
  const d = $('f-fecha').value, r = propio(d);
  llenar(r);
  $('aviso').style.display = r ? 'block' : 'none';
  if (r) $('aviso').textContent = 'Ya tienes datos para ' + fecha(d) + '. Al guardar se actualizan, no se duplican.';
  $('guardar').textContent = r ? 'Guardar cambios' : 'Guardar';
}
FIELDS.forEach(k => { $('f-' + k).addEventListener('input', calc); $('f-' + k).addEventListener('focus', e => e.target.select()); });
$('f-fecha').addEventListener('change', onFecha);
$('frm').addEventListener('submit', async e => {
  e.preventDefault();
  const d = $('f-fecha').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Elige una fecha'); return; }
  const r = leer(), existia = !!propio(d);
  const row = { user_id: me.id, autor_email: me.email, autor_nombre: me.nombre || null, fecha: d, ...r, produccion_m2: prod(r), recuperado_m2: rec(r), actualizado: new Date().toISOString() };
  const b = $('guardar'); b.disabled = true;
  try {
    const { error } = await sb.from('registros').upsert(row, { onConflict: 'user_id,fecha' });
    if (error) throw error;
    registros = registros.filter(x => !(x.user_id === me.id && x.fecha === d)); registros.push({ ...row });
    render(); onFecha(); toast(existia ? '✓ Datos actualizados' : '✓ Guardado');
  } catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 9000); }
  finally { b.disabled = false; }
});

/* ---------- Agregados por día ---------- */
function porDia() {
  const g = new Map();
  const get = fe => { if (!g.has(fe)) g.set(fe, { fecha: fe, prod: 0, rec: 0, b: 0, c: 0, d: 0, p: resumenP([]) }); return g.get(fe); };
  visR().forEach(r => { const o = get(r.fecha); o.prod += prod(r); o.rec += rec(r); o.b += r.b; o.c += r.c; o.d += r.d; });
  const byF = new Map(); visP().forEach(p => { if (!byF.has(p.fecha)) byF.set(p.fecha, []); byF.get(p.fecha).push(p); });
  byF.forEach((list, fe) => { get(fe).p = resumenP(list); });
  return [...g.values()].sort((a, b) => a.fecha < b.fecha ? 1 : -1);
}

/* ---------- Render ---------- */
function render() {
  if (!me) return;
  const hoy = hoyStr();
  $('yo').innerHTML = '<button type="button" class="lnk" id="mi-nombre" title="Cambiar mi nombre">' + esc(me.nombre || quien(me.email)) + '</button>' + (isDir ? ' <b>Director</b>' : '');
  const quienVe = isDir ? (ver ? nombreId(ver) : 'todo el equipo') : '';
  $('hoy-t').textContent = 'Hoy, ' + fecha(hoy) + (isDir ? ' · ' + quienVe : '');

  /* Inicio */
  const pHoy = resumenP(visP().filter(p => p.fecha === hoy));
  const rHoy = visR().filter(r => r.fecha === hoy);
  const prodHoy = rHoy.reduce((s, r) => s + prod(r), 0), recHoy = rHoy.reduce((s, r) => s + rec(r), 0);
  $('hoy-kp').innerHTML = MAQUINAS.map(m => '<div class="k' + (m.cls ? ' g' : '') + '"><small>' + esc(m.nombre) + '</small><b class="num">' + f(pHoy[m.id].uni) + '</b><i>' + m.unidad + ' · ' + esc(txtRes(m, pHoy[m.id])) + '</i></div>').join('') +
    '<div class="k a"><small>Cajas B / C / D</small><b class="num">' + (rHoy.length ? f(prodHoy) : '—') + '</b><i>m² producidos</i></div>' +
    '<div class="k r"><small>Papel recuperado</small><b class="num">' + (rHoy.length ? f(recHoy) : '—') + '</b><i>m²</i></div>';
  $('ult').innerHTML = listaPallets(visP().slice(0, 8), true);

  /* Registrar */
  renderMaquinas();
  const hoyL = (isDir ? visP() : pallets.filter(p => p.user_id === me.id)).filter(p => p.fecha === hoy);
  $('hoy-lista-t').textContent = isDir ? 'Pallets anotados hoy (' + quienVe + ')' : 'Tus pallets de hoy';
  $('hoy-lista').innerHTML = listaPallets(hoyL, false) + (isDir ? '' : '<p class="mut">Puedes borrar lo que anotaste hoy. Después, solo el director puede corregir.</p>');

  renderHist(); renderStats(); renderGraf();
}

/* ---------- Historial ---------- */
document.querySelectorAll('#h-tabs .tab').forEach(t => t.addEventListener('click', () => {
  histTab = t.dataset.t; document.querySelectorAll('#h-tabs .tab').forEach(x => x.classList.toggle('on', x === t)); renderHist();
}));
$('h-mes').addEventListener('change', renderHist);
function renderHist() {
  const dias = porDia();
  const sel = $('h-mes'), cur = sel.value, meses = [...new Set(dias.map(d => d.fecha.slice(0, 7)))];
  sel.innerHTML = '<option value="">Todos</option>' + meses.map(m => '<option value="' + esc(m) + '">' + esc(mesNom(m)) + '</option>').join('');
  sel.value = meses.includes(cur) ? cur : '';
  const mk = sel.value, enMes = fe => !mk || fe.startsWith(mk);
  if (histTab === 'pallets') {
    $('h-ayuda').textContent = 'Toca un día para ver cada pallet.';
    const rows = dias.filter(d => enMes(d.fecha) && MAQUINAS.some(m => d.p[m.id].uni));
    if (!rows.length) { $('hist').innerHTML = '<p class="vacio">Aún no hay pallets registrados.</p>'; return; }
    const H = ['Fecha', ...MAQUINAS.flatMap(m => [m.nombre + ' pallets', m.nombre + ' ' + m.unidad])];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(d => '<tr class="cl" tabindex="0" data-dia="' + esc(d.fecha) + '"><td data-l="Fecha">' + esc(fecha(d.fecha)) + '</td>' +
        MAQUINAS.map(m => { const x = d.p[m.id]; return '<td data-l="' + esc(m.nombre) + ' pallets" class="num">' + x.pal + (x.inc ? ' + ' + x.inc + ' inc.' : '') + '</td><td data-l="' + esc(m.nombre + ' ' + m.unidad) + '" class="num"><b>' + f(x.uni) + '</b></td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
  } else {
    $('h-ayuda').textContent = isDir ? 'Toca uno de tus registros para editarlo.' : 'Toca un registro para editarlo.';
    const rs = visR().filter(r => enMes(r.fecha)).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0);
    if (!rs.length) { $('hist').innerHTML = '<p class="vacio">Aún no hay registros de cajas o papel.</p>'; return; }
    const H = ['Fecha', 'Registrado por', 'Cajas B', 'Cajas C', 'Cajas D', 'Producción m²', 'Recuperado m²'];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rs.map(r => '<tr' + (r.user_id === me.id ? ' class="cl" tabindex="0" data-edit="' + esc(r.fecha) + '"' : '') + '><td data-l="Fecha">' + esc(fecha(r.fecha)) + '</td>' + '<td data-l="Registrado por">' + esc(nombreDe(r)) + '</td>' +
        '<td data-l="Cajas B" class="num">' + f(r.b) + '</td><td data-l="Cajas C" class="num">' + f(r.c) + '</td><td data-l="Cajas D" class="num">' + f(r.d) + '</td><td data-l="Producción m²" class="num"><b>' + f(prod(r)) + '</b></td><td data-l="Recuperado m²" class="num">' + f(rec(r)) + '</td></tr>').join('') + '</tbody></table>';
  }
}
function abrirDetalleDia(fe) {
  const list = visP().filter(p => p.fecha === fe), res = resumenP(list);
  abrirModal('<h3>' + esc(fecha(fe)) + '</h3>' + MAQUINAS.map(m => '<p><span class="tag ' + m.id + '">' + esc(m.nombre) + '</span> <b class="num">' + f(res[m.id].uni) + ' ' + m.unidad + '</b> · ' + esc(txtRes(m, res[m.id])) + '</p>').join('') +
    listaPallets(list, false) + '<div class="acc"><button class="btn s" type="button" id="d-x">Cerrar</button></div>');
  $('d-x').onclick = cerrarModal;
}
$('hist').addEventListener('click', e => {
  const d = e.target.closest('[data-dia]'), ed = e.target.closest('[data-edit]');
  if (d) abrirDetalleDia(d.dataset.dia);
  if (ed) { $('f-fecha').value = ed.dataset.edit; location.hash = 'cajas'; }
});
$('hist').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.click(); });

/* ---------- Estadísticas ---------- */
function agrupar(dias, keyFn) {
  const g = new Map();
  dias.forEach(d => {
    const k = keyFn(d.fecha);
    const o = g.get(k) || { k, dias: 0, prod: 0, rec: 0, u: Object.fromEntries(MAQUINAS.map(m => [m.id, 0])), pal: Object.fromEntries(MAQUINAS.map(m => [m.id, 0])) };
    o.dias++; o.prod += d.prod; o.rec += d.rec; MAQUINAS.forEach(m => { o.u[m.id] += d.p[m.id].uni; o.pal[m.id] += d.p[m.id].pal; });
    g.set(k, o);
  });
  return [...g.values()].sort((a, b) => a.k < b.k ? 1 : -1);
}
function tablaGrupos(gs, label, nom) {
  if (!gs.length) return '<p class="vacio">Sin datos.</p>';
  const H = [label, 'Días', ...MAQUINAS.flatMap(m => [m.nombre + ' ' + m.unidad, m.nombre + ' prom./día']), 'Cajas m²', 'Recuperado m²'];
  return '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    gs.map(g => '<tr><td data-l="' + esc(H[0]) + '">' + esc(nom(g.k)) + '</td><td data-l="Días" class="num">' + g.dias + '</td>' +
      MAQUINAS.map(m => '<td data-l="' + esc(m.nombre + ' ' + m.unidad) + '" class="num"><b>' + f(g.u[m.id]) + '</b></td><td data-l="' + esc(m.nombre) + ' prom./día" class="num">' + f(g.u[m.id] / g.dias) + '</td>').join('') +
      '<td data-l="Cajas m²" class="num">' + f(g.prod) + '</td><td data-l="Recuperado m²" class="num">' + f(g.rec) + '</td></tr>').join('') + '</tbody></table>';
}
function renderStats() {
  const dias = porDia();
  const mk = hoyStr().slice(0, 7), mesD = dias.filter(d => d.fecha.startsWith(mk));
  const tot = (list, fn) => list.reduce((s, d) => s + fn(d), 0);
  const diasCon = (list, fn) => list.filter(d => fn(d) > 0).length;
  $('s-kp').innerHTML = MAQUINAS.map(m => {
    const fn = d => d.p[m.id].uni, t = tot(dias, fn), n = diasCon(dias, fn), pal = tot(dias, d => d.p[m.id].pal);
    return '<div class="k' + (m.cls ? ' g' : '') + '"><small>' + esc(m.nombre) + ' · acumulado</small><b class="num">' + f(t) + '</b><i>' + m.unidad + ' · ' + f(pal) + ' pallets · prom. ' + (n ? f(t / n) : '—') + ' por día · este mes ' + f(tot(mesD, fn)) + '</i></div>';
  }).join('') +
    '<div class="k a"><small>Cajas B / C / D · acumulado</small><b class="num">' + f(tot(dias, d => d.prod)) + '</b><i>m² · prom. ' + (diasCon(dias, d => d.prod) ? f(tot(dias, d => d.prod) / diasCon(dias, d => d.prod)) : '—') + ' por día</i></div>' +
    '<div class="k r"><small>Papel recuperado · acumulado</small><b class="num">' + f(tot(dias, d => d.rec)) + '</b><i>m² · prom. ' + (diasCon(dias, d => d.rec) ? f(tot(dias, d => d.rec) / diasCon(dias, d => d.rec)) : '—') + ' por día</i></div>';

  /* Por trabajador (solo director, mes actual) */
  if (isDir && !ver) {
    const us = new Map();
    const get = u => { if (!us.has(u)) us.set(u, { u, prod: 0, rec: 0, x: Object.fromEntries(MAQUINAS.map(m => [m.id, 0])) }); return us.get(u); };
    pallets.filter(p => p.fecha.startsWith(mk)).forEach(p => { const o = get(p.user_id); o.x[p.maquina] = (o.x[p.maquina] || 0) + p.unidades; });
    registros.filter(r => r.fecha.startsWith(mk)).forEach(r => { const o = get(r.user_id); o.prod += prod(r); o.rec += rec(r); });
    const rows = [...us.values()].sort((a, b) => nombreId(a.u).localeCompare(nombreId(b.u)));
    const H = ['Trabajador', ...MAQUINAS.map(m => m.nombre + ' ' + m.unidad), 'Cajas m²', 'Recuperado m²'];
    $('s-trab').innerHTML = '<h3>Por trabajador · ' + esc(mesNom(mk).toLowerCase()) + '</h3>' + (rows.length ? '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(o => '<tr><td data-l="Trabajador">' + esc(nombreId(o.u)) + '</td>' + MAQUINAS.map(m => '<td data-l="' + esc(m.nombre + ' ' + m.unidad) + '" class="num"><b>' + f(o.x[m.id]) + '</b></td>').join('') + '<td data-l="Cajas m²" class="num">' + f(o.prod) + '</td><td data-l="Recuperado m²" class="num">' + f(o.rec) + '</td></tr>').join('') + '</tbody></table>' : '<p class="vacio">Sin datos este mes.</p>');
  } else $('s-trab').innerHTML = '';

  $('sem').innerHTML = tablaGrupos(agrupar(dias, lunes), 'Semana', k => 'Semana del ' + pd(k).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' }));
  $('mes').innerHTML = tablaGrupos(agrupar(dias, x => x.slice(0, 7)), 'Mes', mesNom);
}


/* ---------- Gráfico del historial ---------- */
const GSERIES = [
  ...MAQUINAS.map((m, i) => ({ id: m.id, nom: m.nombre + ' (' + m.unidad + ')', col: i ? 'var(--d)' : 'var(--b)', val: d => d.p[m.id].uni })),
  { id: 'prod', nom: 'Cajas B/C/D (m²)', col: 'var(--c)', val: d => d.prod },
  { id: 'rec', nom: 'Papel recuperado (m²)', col: 'var(--red)', val: d => d.rec }
];
let gPer = 'dia';
$('g-serie').innerHTML = '<option value="todas">Todas juntas</option>' + GSERIES.map(g => '<option value="' + g.id + '">' + esc(g.nom) + '</option>').join('');
$('g-serie').addEventListener('change', renderGraf);
document.querySelectorAll('#g-per .tab').forEach(t => t.addEventListener('click', () => {
  gPer = t.dataset.p; document.querySelectorAll('#g-per .tab').forEach(x => x.classList.toggle('on', x === t)); renderGraf();
}));
function periodos() {
  const hoy = new Date(), out = [];
  if (gPer === 'dia') { for (let i = 29; i >= 0; i--) { const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i); out.push({ k: dstr(d), lab: pad(d.getDate()) + '/' + pad(d.getMonth() + 1), largo: fecha(dstr(d)) }); } }
  else if (gPer === 'mes') { for (let i = 11; i >= 0; i--) { const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1), k = d.getFullYear() + '-' + pad(d.getMonth() + 1); out.push({ k, lab: d.toLocaleDateString('es-CL', { month: 'short' }).replace('.', '').slice(0, 3), largo: mesNom(k) }); } }
  else { const ys = [...registros, ...pallets].map(x => +x.fecha.slice(0, 4)).filter(Boolean); const y0 = Math.min(hoy.getFullYear(), ...ys); for (let y = y0; y <= hoy.getFullYear(); y++) out.push({ k: String(y), lab: String(y), largo: 'Año ' + y }); }
  return out;
}
const kPer = fe => gPer === 'dia' ? fe : gPer === 'mes' ? fe.slice(0, 7) : fe.slice(0, 4);
function barras(serie, pers, sumas, alto) {
  const vals = pers.map(p => sumas.get(p.k) ? serie.val(sumas.get(p.k)) : 0), mx = Math.max(1, ...vals), pocos = pers.length <= 12;
  const lab = (p, i) => pocos || i % 5 === 4 || i === pers.length - 1 ? esc(p.lab) : '';
  return '<div class="gch" style="height:' + alto + 'px">' + pers.map((p, i) => '<div class="col" tabindex="0" data-t="' + esc(p.largo + ': ' + f(vals[i]) + ' ' + serie.nom.replace(/^.*\(|\)$/g, '')) + '">' +
    (pocos && vals[i] ? '<span class="v num">' + f(vals[i]) + '</span>' : '') + '<div class="bar" style="height:' + (vals[i] ? Math.max(2, vals[i] / mx * 100) : 0) + '%;background:' + serie.col + '"></div></div>').join('') + '</div>' +
    '<div class="gx">' + pers.map((p, i) => '<span>' + lab(p, i) + '</span>').join('') + '</div>' +
    '<p class="gt">Total: <b class="num">' + f(vals.reduce((a, b) => a + b, 0)) + '</b> ' + esc(serie.nom.replace(/^.*\(|\)$/g, '')) + '</p>';
}
function renderGraf() {
  if (!me) return;
  const pers = periodos(), sumas = new Map();
  porDia().forEach(d => {
    const k = kPer(d.fecha); let o = sumas.get(k);
    if (!o) { o = { prod: 0, rec: 0, p: resumenP([]) }; sumas.set(k, o); }
    o.prod += d.prod; o.rec += d.rec; MAQUINAS.forEach(m => { o.p[m.id].uni += d.p[m.id].uni; o.p[m.id].pal += d.p[m.id].pal; });
  });
  const sel = $('g-serie').value;
  const lista = sel === 'todas' ? GSERIES : GSERIES.filter(g => g.id === sel);
  $('graf').innerHTML = lista.map(g => (sel === 'todas' ? '<h4 class="gh"><span class="dot" style="background:' + g.col + '"></span>' + esc(g.nom) + '</h4>' : '') + barras(g, pers, sumas, sel === 'todas' ? 110 : 220)).join('');
  $('g-tip').textContent = 'Toca una barra para ver su valor.' + (isDir ? ' Muestra: ' + (ver ? nombreId(ver) : 'todo el equipo') + '.' : '');
}
$('graf').addEventListener('click', e => { const c = e.target.closest('.col'); if (c) $('g-tip').textContent = c.dataset.t; });
$('graf').addEventListener('focusin', e => { const c = e.target.closest('.col'); if (c) $('g-tip').textContent = c.dataset.t; });
$('graf').addEventListener('mouseover', e => { const c = e.target.closest('.col'); if (c) $('g-tip').textContent = c.dataset.t; });

/* ---------- Nombre del trabajador ---------- */
let nombreObligatorio = false;
function pedirNombre(obligatorio) {
  nombreObligatorio = obligatorio;
  abrirModal('<h3>' + (obligatorio ? '¿Cómo te llamas?' : 'Cambiar mi nombre') + '</h3><form id="fnom">' +
    '<p class="mut">Tu nombre aparece en cada pallet y registro que anotes, para que se sepa quién lo hizo.</p>' +
    '<label for="n-nom">Nombre y apellido</label><input type="text" id="n-nom" maxlength="60" autocomplete="name" required style="width:100%;font-size:20px;padding:10px 12px;min-height:52px;border:2px solid var(--line);border-radius:12px;background:var(--bg);margin:6px 0 4px">' +
    '<div class="acc"><button class="btn" type="submit">Guardar</button>' + (obligatorio ? '' : '<button class="btn s" type="button" id="n-x">Cancelar</button>') + '</div><p class="err" id="n-err"></p></form>');
  $('n-nom').value = me.nombre || ''; $('n-nom').focus();
  if (!obligatorio) $('n-x').onclick = cerrarModal;
  $('fnom').onsubmit = async ev => {
    ev.preventDefault();
    const n = $('n-nom').value.trim().replace(/\s+/g, ' ');
    if (n.length < 2) { $('n-err').textContent = 'Escribe tu nombre.'; return; }
    const { error } = await sb.from('perfiles').upsert({ user_id: me.id, email: me.email, nombre: n, actualizado: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) { $('n-err').textContent = 'No se pudo guardar: ' + errTxt(error); return; }
    me.nombre = n; perf.set(me.id, n); nombreObligatorio = false; cerrarModal(); llenarFiltro(); render(); renderItin(); toast('✓ Nombre guardado');
  };
}
document.addEventListener('click', e => { if (e.target.closest('#mi-nombre')) pedirNombre(false); });

/* ---------- Itinerario ---------- */
const BLOQUES = [
  { lab: 'Mañana', desde: 0, hasta: 750 },
  { lab: '12:30–13:00', desde: 750, hasta: 780 },
  { lab: '13:00–13:30', desde: 780, hasta: 810 },
  { lab: '13:30–14:00', desde: 810, hasta: 840 },
  { lab: 'Tarde', desde: 840, hasta: 1440 }
];
let canItin = false, personal = [], tareas = [], itin = new Map(), itFecha = hoyStr();
const tarea = id => tareas.find(t => t.id === id);
const normTxt = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const esAlm = t => !!t && normTxt(t.nombre) === 'almuerzo';
const colorOk = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#e3e3e3';
function txtColor(hex) { const n = parseInt(colorOk(hex).slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff'; }
const estiloT = t => 'background:' + colorOk(t.color) + ';color:' + txtColor(t.color);

async function cargarCatalogos() {
  const [p, t] = await Promise.all([
    sb.from('personal').select('id,nombre,orden,activo').order('orden'),
    sb.from('tareas').select('id,nombre,color,orden,activo').order('orden')
  ]);
  if (p.error) throw p.error; if (t.error) throw t.error;
  personal = p.data.map(x => ({ ...x, id: +x.id })); tareas = t.data.map(x => ({ ...x, id: +x.id }));
}
async function cargarItin(rapido) {
  if (!me) return;
  try {
    if (!rapido || !personal.length) await cargarCatalogos();
    const f0 = itFecha;
    const { data, error } = await sb.from('itinerario').select('personal_id,bloque,tarea_id').eq('fecha', f0);
    if (error) throw error;
    if (f0 !== itFecha) return;
    itin = new Map(data.filter(x => x.tarea_id != null).map(x => [(+x.personal_id) + '|' + (+x.bloque), +x.tarea_id]));
    renderItin();
  } catch (err) { console.error(err); $('it-grid').innerHTML = '<p class="err">No se pudo cargar el itinerario: ' + esc(errTxt(err)) + '</p>'; }
}
function bloqueAhora() { if (itFecha !== hoyStr()) return -1; const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return BLOQUES.findIndex(b => m >= b.desde && m < b.hasta); }
function miPersonal() { const n = normTxt(me && me.nombre); return n ? personal.find(p => normTxt(p.nombre) === n) : null; }
function celHtml(pid, b) {
  const t = tarea(itin.get(pid + '|' + b));
  const cls = !t ? 'cel vac' : esAlm(t) ? 'cel alm' : 'cel';
  const st = t && !esAlm(t) ? ' style="' + estiloT(t) + '"' : '';
  const txt = t ? esc(t.nombre) : (canItin ? '+' : '');
  return canItin ? '<button type="button" class="' + cls + '"' + st + ' data-cel="' + pid + '|' + b + '" aria-label="' + esc(BLOQUES[b].lab) + '">' + txt + '</button>' : '<div class="' + cls + '"' + st + '>' + txt + '</div>';
}
function renderItin() {
  if (!me) return;
  $('it-fecha').value = itFecha;
  $('it-tools').hidden = !canItin;
  const conDatos = new Set([...itin.keys()].map(k => +k.split('|')[0]));
  const filas = personal.filter(p => p.activo || conDatos.has(p.id)), ahora = bloqueAhora(), yo = miPersonal();
  $('it-ayuda').textContent = canItin ? 'Toca una celda para asignar la tarea.' : (itin.size ? '' : 'Todavía no hay itinerario para este día.');
  $('it-mio').innerHTML = yo ? '<div class="mio"><h4>Tu día · ' + esc(fecha(itFecha)) + '</h4><div class="bl">' + BLOQUES.map((b, i) => { const t = tarea(itin.get(yo.id + '|' + i)); return '<div' + (i === ahora ? ' style="font-weight:800"' : '') + '><small>' + b.lab + (i === ahora ? ' · ahora' : '') + '</small>' + (t ? esc(t.nombre) : '—') + '</div>'; }).join('') + '</div></div>' : '';
  if (!filas.length) { $('it-grid').innerHTML = '<p class="vacio">No hay personal cargado.</p>'; return; }
  $('it-grid').innerHTML = '<table class="it"><thead><tr><th class="n">Personal</th>' + BLOQUES.map((b, i) => '<th' + (i === ahora ? ' class="now"' : '') + '>' + b.lab + '</th>').join('') + '</tr></thead><tbody>' +
    filas.map(p => '<tr' + (yo && yo.id === p.id ? ' class="yo"' : '') + '><td class="n">' + esc(p.nombre) + '</td>' + BLOQUES.map((b, i) => '<td' + (i === ahora ? ' class="now"' : '') + '>' + celHtml(p.id, i) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}
$('it-grid').addEventListener('click', e => { const c = e.target.closest('[data-cel]'); if (c && canItin) editarCelda(c.dataset.cel); });
function editarCelda(key) {
  const [pid, b] = key.split('|').map(Number), p = personal.find(x => x.id === pid), actual = itin.get(key);
  abrirModal('<h3>' + esc(p.nombre) + '</h3><p class="mut">' + esc(fecha(itFecha)) + ' · ' + BLOQUES[b].lab + '</p><div class="chips">' +
    tareas.filter(t => t.activo).map(t => '<button type="button" class="chip' + (t.id === actual ? ' sel' : '') + '" data-t="' + t.id + '" style="' + estiloT(t) + (esAlm(t) ? ';border-color:var(--line)' : '') + '">' + esc(t.nombre) + '</button>').join('') +
    '<button type="button" class="chip" data-t="" style="border-color:var(--line);background:var(--bg);color:var(--ink)">Vacío</button></div>' +
    '<label class="chk"><input type="checkbox" id="c-fila"> Aplicar a todo el día de esta persona (sin tocar el almuerzo)</label>' +
    '<div class="acc"><button class="btn s" type="button" id="c-x">Cancelar</button></div>');
  $('c-x').onclick = cerrarModal;
  $('m-box').querySelectorAll('[data-t]').forEach(btn => btn.onclick = async () => {
    const tid = btn.dataset.t ? Number(btn.dataset.t) : null, fila = $('c-fila').checked;
    const bls = fila ? BLOQUES.map((_, i) => i).filter(i => i === b || !esAlm(tarea(itin.get(pid + '|' + i)))) : [b];
    cerrarModal();
    try { await guardarCeldas(bls.map(i => ({ pid, b: i, tid }))); toast('✓ Itinerario actualizado'); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
  });
}
async function guardarCeldas(cs) {
  const up = cs.filter(c => c.tid).map(c => ({ fecha: itFecha, personal_id: c.pid, bloque: c.b, tarea_id: c.tid, actualizado: new Date().toISOString() }));
  if (up.length) { const { error } = await sb.from('itinerario').upsert(up, { onConflict: 'fecha,personal_id,bloque' }); if (error) throw error; }
  for (const c of cs.filter(c => !c.tid)) { const { error } = await sb.from('itinerario').delete().eq('fecha', itFecha).eq('personal_id', c.pid).eq('bloque', c.b); if (error) throw error; }
  cs.forEach(c => { const k = c.pid + '|' + c.b; if (c.tid) itin.set(k, c.tid); else itin.delete(k); });
  renderItin();
}
function moverDia(n) { const d = pd(itFecha); d.setDate(d.getDate() + n); itFecha = dstr(d); itin = new Map(); renderItin(); cargarItin(true); }
$('it-prev').addEventListener('click', () => moverDia(-1));
$('it-next').addEventListener('click', () => moverDia(1));
$('it-hoy').addEventListener('click', () => { itFecha = hoyStr(); itin = new Map(); renderItin(); cargarItin(true); });
$('it-fecha').addEventListener('change', e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { itFecha = e.target.value; itin = new Map(); renderItin(); cargarItin(true); } });
$('it-copiar').addEventListener('click', async () => {
  try {
    const { data: prev, error } = await sb.from('itinerario').select('fecha').lt('fecha', itFecha).order('fecha', { ascending: false }).limit(1);
    if (error) throw error;
    if (!prev.length) { toast('No hay un día anterior con itinerario'); return; }
    const pf = String(prev[0].fecha).slice(0, 10);
    if (!await confirmar('¿Copiar el itinerario del ' + fecha(pf) + ' al ' + fecha(itFecha) + '?' + (itin.size ? ' Se reemplaza lo que ya hay en este día.' : ''), 'Copiar')) return;
    const { data, error: e2 } = await sb.from('itinerario').select('personal_id,bloque,tarea_id').eq('fecha', pf);
    if (e2) throw e2;
    const rows = data.filter(x => x.tarea_id != null).map(x => ({ fecha: itFecha, personal_id: +x.personal_id, bloque: +x.bloque, tarea_id: +x.tarea_id }));
    const { error: e3 } = await sb.from('itinerario').delete().eq('fecha', itFecha); if (e3) throw e3;
    if (rows.length) { const { error: e4 } = await sb.from('itinerario').insert(rows); if (e4) throw e4; }
    itin = new Map(rows.map(x => [x.personal_id + '|' + x.bloque, x.tarea_id])); renderItin(); toast('✓ Itinerario copiado');
  } catch (err) { console.error(err); toast('No se pudo copiar: ' + errTxt(err), 8000); }
});
$('it-personal').addEventListener('click', () => gestionar('personal'));
$('it-tareas').addEventListener('click', () => gestionar('tareas'));
function gestionar(tipo) {
  const esT = tipo === 'tareas', todos = esT ? tareas : personal, list = todos.filter(x => x.activo);
  abrirModal('<h3>' + (esT ? 'Tareas' : 'Personal') + '</h3><p class="mut">' + (esT ? 'Cambia nombres o colores, quita tareas o agrega nuevas.' : 'Cambia nombres, quita personas o agrega nuevas. Quitar a alguien no borra sus días anteriores.') + '</p><div id="g-list">' +
    list.map(x => '<div class="mrow" data-id="' + x.id + '"><input type="text" value="' + esc(x.nombre) + '" maxlength="60" aria-label="Nombre">' + (esT ? '<input type="color" value="' + colorOk(x.color) + '" aria-label="Color">' : '') + '<button class="del" type="button" data-quitar="' + x.id + '">Quitar</button></div>').join('') +
    '</div><div class="mrow"><input type="text" id="g-nuevo" maxlength="60" placeholder="' + (esT ? 'Nueva tarea' : 'Nombre y apellido') + '">' + (esT ? '<input type="color" id="g-col" value="#86aee6" aria-label="Color">' : '') + '<button class="btn" type="button" id="g-add" style="min-height:44px;padding:8px 14px">Agregar</button></div>' +
    '<div class="acc"><button class="btn" type="button" id="g-ok">Guardar cambios</button><button class="btn s" type="button" id="g-x">Cerrar</button></div>');
  $('g-x').onclick = cerrarModal;
  $('g-add').onclick = async () => {
    const n = $('g-nuevo').value.trim().replace(/\s+/g, ' ');
    if (n.length < 2) { toast('Escribe un nombre'); return; }
    const ex = todos.find(x => normTxt(x.nombre) === normTxt(n)), orden = Math.max(0, ...todos.map(x => x.orden || 0)) + 1;
    const q = ex ? sb.from(tipo).update(esT ? { activo: true, color: $('g-col').value } : { activo: true }).eq('id', ex.id)
                 : sb.from(tipo).insert(esT ? { nombre: n, color: $('g-col').value, orden } : { nombre: n, orden });
    const { error } = await q;
    if (error) { toast('No se pudo agregar: ' + errTxt(error), 8000); return; }
    await cargarCatalogos(); renderItin(); gestionar(tipo); toast('✓ Agregado');
  };
  $('m-box').querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
    const x = todos.find(y => y.id === Number(b.dataset.quitar));
    const ok = await confirmar('¿Quitar "' + x.nombre + '"? Ya no aparecerá en los días nuevos; los días anteriores no cambian.', 'Quitar');
    if (ok) { const { error } = await sb.from(tipo).update({ activo: false }).eq('id', x.id); if (error) { toast('No se pudo quitar: ' + errTxt(error), 8000); return; } await cargarCatalogos(); renderItin(); }
    gestionar(tipo);
  });
  $('g-ok').onclick = async () => {
    const cambios = [...$('g-list').querySelectorAll('.mrow')].map(r => {
      const x = todos.find(y => y.id === Number(r.dataset.id)), ins = r.querySelectorAll('input');
      return { x, nombre: ins[0].value.trim().replace(/\s+/g, ' '), color: esT ? ins[1].value : null };
    }).filter(c => c.x && c.nombre.length >= 2 && (c.nombre !== c.x.nombre || (esT && c.color.toLowerCase() !== colorOk(c.x.color).toLowerCase())));
    try {
      for (const c of cambios) { const { error } = await sb.from(tipo).update(esT ? { nombre: c.nombre, color: c.color } : { nombre: c.nombre }).eq('id', c.x.id); if (error) throw error; }
      await cargarCatalogos(); renderItin(); cerrarModal(); toast(cambios.length ? '✓ Cambios guardados' : 'Sin cambios');
    } catch (err) { toast('No se pudo guardar: ' + errTxt(err), 8000); }
  };
}
$('it-xls').addEventListener('click', async () => {
  const b = $('it-xls'); b.disabled = true;
  try {
    await cargarXLSX();
    const conDatos = new Set([...itin.keys()].map(k => +k.split('|')[0]));
    const rows = personal.filter(p => p.activo || conDatos.has(p.id)).map(p => { const o = { 'Personal': p.nombre }; BLOQUES.forEach((bl, i) => { const t = tarea(itin.get(p.id + '|' + i)); o[bl.lab] = t ? t.nombre : ''; }); return o; });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Itinerario ' + itFecha);
    bajar(new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'itinerario_' + itFecha + '.xlsx');
  } catch (err) { console.error(err); toast('No se pudo generar el Excel: ' + errTxt(err), 8000); }
  finally { b.disabled = false; }
});

/* ---------- Excel ---------- */
function bajar(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function cargarXLSX() { return window.XLSX ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
$('xls').addEventListener('click', async () => {
  const b = $('xls'); b.disabled = true; b.textContent = 'Preparando…';
  try {
    await cargarXLSX();
    const dias = porDia().reverse();
    const resumen = dias.map(d => { const o = { 'Fecha': d.fecha }; MAQUINAS.forEach(m => { o[m.nombre + ' pallets completos'] = d.p[m.id].pal; o[m.nombre + ' pallets incompletos'] = d.p[m.id].inc; o[m.nombre + ' ' + m.unidad] = d.p[m.id].uni; }); o['Cajas B'] = d.b; o['Cajas C'] = d.c; o['Cajas D'] = d.d; o['Producción cajas m²'] = d.prod; o['Papel recuperado m²'] = d.rec; return o; });
    const det = [...visP()].reverse().map(p => ({ 'Fecha': p.fecha, 'Hora': hora(p.creado), 'Máquina': maq(p.maquina).nombre, 'Unidades': p.unidades, 'Unidad': maq(p.maquina).unidad, 'Tipo': p.completo ? 'Completo' : 'Incompleto', 'Trabajador': nombreDe(p), 'Correo': p.autor_email || '' }));
    const dia = [...visR()].sort((a, b) => a.fecha < b.fecha ? -1 : 1).map(r => ({ 'Fecha': r.fecha, 'Trabajador': nombreDe(r), 'Correo': r.autor_email || '', 'Cajas B': r.b, 'Cajas C': r.c, 'Cajas D': r.d, 'Producción m²': prod(r), 'Rollos recuperados B': r.rb, 'Rollos recuperados C': r.rc, 'Rollos recuperados D': r.rd, 'Otros recuperado m²': r.ro, 'Papel recuperado m²': rec(r) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumen), 'Resumen diario');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(det), 'Pallets');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dia), 'Cajas y papel');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    bajar(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'produccion_' + hoyStr() + '.xlsx');
  } catch (err) { console.error(err); toast('No se pudo generar el Excel: ' + errTxt(err), 8000); }
  finally { b.disabled = false; b.textContent = 'Exportar a Excel'; }
});

/* ---------- Sesión ---------- */
$('flogin').addEventListener('submit', async e => {
  e.preventDefault();
  $('l-err').textContent = ''; $('l-btn').disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: $('l-email').value.trim(), password: $('l-pass').value });
  $('l-btn').disabled = false;
  if (error) { $('l-err').textContent = 'Correo o contraseña incorrectos.'; return; }
  $('l-pass').value = '';
});
$('salir').addEventListener('click', async () => { await sb.auth.signOut(); });

async function entrar(session) {
  const nuevo = session ? session.user : null;
  if ((nuevo && nuevo.id) === (me && me.id)) return;
  me = nuevo ? { id: nuevo.id, email: (nuevo.email || '').toLowerCase() } : null;
  registros = []; pallets = []; isDir = false; canItin = false; personal = []; tareas = []; itin = new Map(); ver = ''; perf.clear(); nombreObligatorio = false; cerrarModal();
  $('salir').hidden = !me;
  if (!me) { $('yo').textContent = ''; $('barra').hidden = true; estado(''); route(); return; }
  try { const { data } = await sb.rpc('es_director'); isDir = data === true; } catch (e) { isDir = false; }
  try { const { data } = await sb.rpc('puede_itinerario'); canItin = data === true; } catch (e) { canItin = false; }
  itFecha = hoyStr();
  route(); render(); await cargar(); await cargarItin();
}

async function start() {
  if (!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY)) { estado('Falta configurar config.js (ver LEEME).', 'err'); return; }
  if (!window.supabase) { estado('No se pudo cargar la conexión. Revisa tu internet y recarga.', 'err'); return; }
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const { data } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((_ev, session) => { setTimeout(() => entrar(session), 0); });
  if (data.session) await entrar(data.session); else route();
}
start();

/* Mantener al día: al volver a la app y cada 60 s */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && me) { cargar(true); cargarItin(true); } });
setInterval(() => { if (me && document.visibilityState === 'visible' && !$('modal').classList.contains('on')) { cargar(true); cargarItin(true); } }, 60000);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
