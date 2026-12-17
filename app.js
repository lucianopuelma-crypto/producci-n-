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
  { id: 'C2', nombre: 'Máquina C2', capacidad: 35, unidad: 'cajas', cls: '' },
  { id: 'M',  nombre: 'Máquina M',  capacidad: 60, unidad: 'bobinas', cls: 'm' }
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
let registros = [], pallets = [];
let ver = '';                 // filtro de usuario (solo director)
let histTab = 'pallets', modoDia = 'cajas', ultimaCarga = null;

function toast(t, ms) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), ms || 2400); }
function estado(t, cls) { const e = $('estado'); e.textContent = t || ''; e.className = cls || ''; }

/* ---------- Modal ---------- */
function abrirModal(html) { $('m-box').innerHTML = html; $('modal').classList.add('on'); }
function cerrarModal() { $('modal').classList.remove('on'); $('m-box').innerHTML = ''; }
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrarModal(); });
addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
function confirmar(texto, ok) {
  return new Promise(res => {
    abrirModal('<p style="font-size:17px;margin:0 0 16px"></p><div class="acc"><button class="btn" id="m-si" type="button"></button><button class="btn s" id="m-no" type="button">Cancelar</button></div>');
    $('m-box').querySelector('p').textContent = texto; $('m-si').textContent = ok || 'Aceptar';
    $('m-si').onclick = () => { cerrarModal(); res(true); };
    $('m-no').onclick = () => { cerrarModal(); res(false); };
  });
}

/* ---------- Datos visibles según filtro ---------- */
const visR = () => registros.filter(r => !ver || r.autor_email === ver);
const visP = () => pallets.filter(p => !ver || p.autor_email === ver);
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
      traer('registros', 'user_id,autor_email,fecha,b,c,d,rb,rc,rd,ro', 'fecha'),
      traer('pallets', 'id,user_id,autor_email,maquina,unidades,completo,fecha,creado', 'creado')
    ]);
    registros = r.map(x => ({ ...x, fecha: String(x.fecha).slice(0, 10), b: +x.b || 0, c: +x.c || 0, d: +x.d || 0, rb: +x.rb || 0, rc: +x.rc || 0, rd: +x.rd || 0, ro: +x.ro || 0 }));
    pallets = p.map(x => ({ ...x, fecha: String(x.fecha).slice(0, 10), unidades: +x.unidades || 0 }));
    ultimaCarga = new Date();
    llenarFiltro(); render();
    estado('Actualizado ' + ultimaCarga.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }));
  } catch (err) { console.error(err); estado('No se pudieron cargar los datos: ' + errTxt(err), 'err'); }
}
function llenarFiltro() {
  $('barra').hidden = !isDir;
  if (!isDir) { ver = ''; return; }
  const us = [...new Set([...registros, ...pallets].map(x => x.autor_email).filter(Boolean))].sort();
  const sel = $('ver');
  sel.innerHTML = '<option value="">Todo el equipo</option>' + us.map(u => '<option value="' + esc(u) + '">' + esc(quien(u)) + (u === me.email ? ' (yo)' : '') + '</option>').join('');
  sel.value = us.includes(ver) ? ver : '';
  ver = sel.value;
}
$('ver').addEventListener('change', e => { ver = e.target.value; render(); });

/* ---------- Navegación ---------- */
const VIEWS = ['inicio', 'registrar', 'cajas', 'papel', 'historial', 'estadisticas'];
function show(id) {
  ['login', 'inicio', 'registrar', 'dia', 'historial', 'estadisticas'].forEach(x => $('v-' + x).classList.toggle('on', x === id));
}
function route() {
  if (!me) { show('login'); document.body.classList.add('out'); return; }
  document.body.classList.remove('out');
  const h = location.hash.slice(1), v = VIEWS.includes(h) ? h : 'inicio';
  const nav = (v === 'cajas' || v === 'papel') ? 'registrar' : v;
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === nav));
  if (v === 'cajas' || v === 'papel') { modoDia = v; abrirDia(); show('dia'); }
  else show(v);
  scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------- Pallets ---------- */
async function insertarPallet(m, unidades, completo, fechaSel) {
  const row = { user_id: me.id, autor_email: me.email, maquina: m.id, unidades, completo };
  row.fecha = fechaSel || hoyStr();
  const { data, error } = await sb.from('pallets').insert(row).select('id,user_id,autor_email,maquina,unidades,completo,fecha,creado').single();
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
    try { await insertarPallet(m, m.capacidad, true); toast('✓ Pallet ' + m.id + ' registrado (' + m.capacidad + ' ' + m.unidad + ')'); }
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
    try { await insertarPallet(m, u, u >= m.capacidad, fe); cerrarModal(); toast('✓ Guardado: ' + u + ' ' + m.unidad + ' en ' + m.id); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
  };
}
function listaPallets(list, conFecha) {
  if (!list.length) return '<p class="vacio">Sin pallets registrados.</p>';
  return '<ul class="items">' + list.map(p => {
    const m = maq(p.maquina);
    return '<li><span class="tag ' + esc(p.maquina) + '">' + esc(p.maquina) + '</span>' +
      '<span class="t"><b class="num">' + f(p.unidades) + ' ' + esc(m.unidad) + '</b>' + (p.completo ? '' : ' <span class="tag inc">incompleto</span>') +
      '<small>' + (conFecha ? esc(fecha(p.fecha)) + ' · ' : '') + esc(hora(p.creado)) + (isDir ? ' · ' + esc(quien(p.autor_email)) : '') + '</small></span>' +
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
  const row = { user_id: me.id, autor_email: me.email, fecha: d, ...r, produccion_m2: prod(r), recuperado_m2: rec(r), actualizado: new Date().toISOString() };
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
  $('yo').innerHTML = esc(quien(me.email)) + (isDir ? ' <b>Director</b>' : '');
  const quienVe = isDir ? (ver ? quien(ver) : 'todo el equipo') : '';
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

  renderHist(); renderStats();
}

/* ---------- Historial ---------- */
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  histTab = t.dataset.t; document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === t)); renderHist();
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
    const H = ['Fecha', ...MAQUINAS.flatMap(m => [m.id + ' pallets', m.id + ' ' + m.unidad])];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(d => '<tr class="cl" tabindex="0" data-dia="' + esc(d.fecha) + '"><td data-l="Fecha">' + esc(fecha(d.fecha)) + '</td>' +
        MAQUINAS.map(m => { const x = d.p[m.id]; return '<td data-l="' + esc(m.id) + ' pallets" class="num">' + x.pal + (x.inc ? ' + ' + x.inc + ' inc.' : '') + '</td><td data-l="' + esc(m.id + ' ' + m.unidad) + '" class="num"><b>' + f(x.uni) + '</b></td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
  } else {
    $('h-ayuda').textContent = isDir ? 'Toca uno de tus registros para editarlo.' : 'Toca un registro para editarlo.';
    const rs = visR().filter(r => enMes(r.fecha)).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0);
    if (!rs.length) { $('hist').innerHTML = '<p class="vacio">Aún no hay registros de cajas o papel.</p>'; return; }
    const H = ['Fecha', ...(isDir ? ['Usuario'] : []), 'Cajas B', 'Cajas C', 'Cajas D', 'Producción m²', 'Recuperado m²'];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rs.map(r => '<tr' + (r.user_id === me.id ? ' class="cl" tabindex="0" data-edit="' + esc(r.fecha) + '"' : '') + '><td data-l="Fecha">' + esc(fecha(r.fecha)) + '</td>' + (isDir ? '<td data-l="Usuario">' + esc(quien(r.autor_email)) + '</td>' : '') +
        '<td data-l="Cajas B" class="num">' + f(r.b) + '</td><td data-l="Cajas C" class="num">' + f(r.c) + '</td><td data-l="Cajas D" class="num">' + f(r.d) + '</td><td data-l="Producción m²" class="num"><b>' + f(prod(r)) + '</b></td><td data-l="Recuperado m²" class="num">' + f(rec(r)) + '</td></tr>').join('') + '</tbody></table>';
  }
}
function abrirDetalleDia(fe) {
  const list = visP().filter(p => p.fecha === fe), res = resumenP(list);
  abrirModal('<h3>' + esc(fecha(fe)) + '</h3>' + MAQUINAS.map(m => '<p><span class="tag ' + m.id + '">' + m.id + '</span> <b class="num">' + f(res[m.id].uni) + ' ' + m.unidad + '</b> · ' + esc(txtRes(m, res[m.id])) + '</p>').join('') +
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
const SERIES = () => [...MAQUINAS.map(m => ({ id: m.id, nom: m.nombre + ' (' + m.unidad + ')', val: d => d.p[m.id].uni })),
  { id: 'prod', nom: 'Cajas B/C/D (m²)', val: d => d.prod }, { id: 'rec', nom: 'Papel recuperado (m²)', val: d => d.rec }];
$('s-serie').addEventListener('change', renderStats);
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
  const H = [label, 'Días', ...MAQUINAS.flatMap(m => [m.id + ' ' + m.unidad, m.id + ' prom./día']), 'Cajas m²', 'Recuperado m²'];
  return '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    gs.map(g => '<tr><td data-l="' + esc(H[0]) + '">' + esc(nom(g.k)) + '</td><td data-l="Días" class="num">' + g.dias + '</td>' +
      MAQUINAS.map(m => '<td data-l="' + esc(m.id + ' ' + m.unidad) + '" class="num"><b>' + f(g.u[m.id]) + '</b></td><td data-l="' + esc(m.id) + ' prom./día" class="num">' + f(g.u[m.id] / g.dias) + '</td>').join('') +
      '<td data-l="Cajas m²" class="num">' + f(g.prod) + '</td><td data-l="Recuperado m²" class="num">' + f(g.rec) + '</td></tr>').join('') + '</tbody></table>';
}
function renderStats() {
  const dias = porDia(), sel = $('s-serie'), S = SERIES();
  if (!sel.options.length) sel.innerHTML = S.map(s => '<option value="' + s.id + '">' + esc(s.nom) + '</option>').join('');
  const mk = hoyStr().slice(0, 7), mesD = dias.filter(d => d.fecha.startsWith(mk));
  const tot = (list, fn) => list.reduce((s, d) => s + fn(d), 0);
  const diasCon = (list, fn) => list.filter(d => fn(d) > 0).length;
  $('s-kp').innerHTML = MAQUINAS.map(m => {
    const fn = d => d.p[m.id].uni, t = tot(dias, fn), n = diasCon(dias, fn), pal = tot(dias, d => d.p[m.id].pal);
    return '<div class="k' + (m.cls ? ' g' : '') + '"><small>' + esc(m.nombre) + ' · acumulado</small><b class="num">' + f(t) + '</b><i>' + m.unidad + ' · ' + f(pal) + ' pallets · prom. ' + (n ? f(t / n) : '—') + ' por día · este mes ' + f(tot(mesD, fn)) + '</i></div>';
  }).join('') +
    '<div class="k a"><small>Cajas B / C / D · acumulado</small><b class="num">' + f(tot(dias, d => d.prod)) + '</b><i>m² · prom. ' + (diasCon(dias, d => d.prod) ? f(tot(dias, d => d.prod) / diasCon(dias, d => d.prod)) : '—') + ' por día</i></div>' +
    '<div class="k r"><small>Papel recuperado · acumulado</small><b class="num">' + f(tot(dias, d => d.rec)) + '</b><i>m² · prom. ' + (diasCon(dias, d => d.rec) ? f(tot(dias, d => d.rec) / diasCon(dias, d => d.rec)) : '—') + ' por día</i></div>';

  const s = S.find(x => x.id === sel.value) || S[0];
  const last = dias.filter(d => s.val(d) > 0).slice(0, 30).reverse(), mx = Math.max(1, ...last.map(s.val));
  $('chart').innerHTML = last.map(d => '<div style="height:' + Math.max(1, s.val(d) / mx * 100) + '%" data-t="' + esc(fecha(d.fecha)) + ': ' + f(s.val(d)) + '" tabindex="0"></div>').join('');
  $('chart').querySelectorAll('div').forEach(b => { const fn = () => $('tip').textContent = b.dataset.t; b.addEventListener('mouseenter', fn); b.addEventListener('click', fn); b.addEventListener('focus', fn); });
  $('cx1').textContent = last[0] ? fecha(last[0].fecha) : ''; $('cx2').textContent = last.length > 1 ? fecha(last[last.length - 1].fecha) : '';
  $('tip').textContent = last.length ? 'Toca una barra para ver el detalle.' : 'Aún no hay datos para este gráfico.';

  /* Por trabajador (solo director, mes actual) */
  if (isDir && !ver) {
    const us = new Map();
    const get = u => { if (!us.has(u)) us.set(u, { u, prod: 0, rec: 0, x: Object.fromEntries(MAQUINAS.map(m => [m.id, 0])) }); return us.get(u); };
    pallets.filter(p => p.fecha.startsWith(mk)).forEach(p => { const o = get(p.autor_email); o.x[p.maquina] = (o.x[p.maquina] || 0) + p.unidades; });
    registros.filter(r => r.fecha.startsWith(mk)).forEach(r => { const o = get(r.autor_email); o.prod += prod(r); o.rec += rec(r); });
    const rows = [...us.values()].sort((a, b) => quien(a.u).localeCompare(quien(b.u)));
    const H = ['Trabajador', ...MAQUINAS.map(m => m.id + ' ' + m.unidad), 'Cajas m²', 'Recuperado m²'];
    $('s-trab').innerHTML = '<h3>Por trabajador · ' + esc(mesNom(mk).toLowerCase()) + '</h3>' + (rows.length ? '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(o => '<tr><td data-l="Trabajador">' + esc(quien(o.u)) + '</td>' + MAQUINAS.map(m => '<td data-l="' + esc(m.id + ' ' + m.unidad) + '" class="num"><b>' + f(o.x[m.id]) + '</b></td>').join('') + '<td data-l="Cajas m²" class="num">' + f(o.prod) + '</td><td data-l="Recuperado m²" class="num">' + f(o.rec) + '</td></tr>').join('') + '</tbody></table>' : '<p class="vacio">Sin datos este mes.</p>');
  } else $('s-trab').innerHTML = '';

  $('sem').innerHTML = tablaGrupos(agrupar(dias, lunes), 'Semana', k => 'Semana del ' + pd(k).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' }));
  $('mes').innerHTML = tablaGrupos(agrupar(dias, x => x.slice(0, 7)), 'Mes', mesNom);
}

/* ---------- Excel ---------- */
function bajar(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function cargarXLSX() { return window.XLSX ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
$('xls').addEventListener('click', async () => {
  const b = $('xls'); b.disabled = true; b.textContent = 'Preparando…';
  try {
    await cargarXLSX();
    const dias = porDia().reverse();
    const resumen = dias.map(d => { const o = { 'Fecha': d.fecha }; MAQUINAS.forEach(m => { o[m.id + ' pallets completos'] = d.p[m.id].pal; o[m.id + ' pallets incompletos'] = d.p[m.id].inc; o[m.id + ' ' + m.unidad] = d.p[m.id].uni; }); o['Cajas B'] = d.b; o['Cajas C'] = d.c; o['Cajas D'] = d.d; o['Producción cajas m²'] = d.prod; o['Papel recuperado m²'] = d.rec; return o; });
    const det = [...visP()].reverse().map(p => ({ 'Fecha': p.fecha, 'Hora': hora(p.creado), 'Máquina': p.maquina, 'Unidades': p.unidades, 'Unidad': maq(p.maquina).unidad, 'Tipo': p.completo ? 'Completo' : 'Incompleto', 'Usuario': p.autor_email || '' }));
    const dia = [...visR()].sort((a, b) => a.fecha < b.fecha ? -1 : 1).map(r => ({ 'Fecha': r.fecha, 'Usuario': r.autor_email || '', 'Cajas B': r.b, 'Cajas C': r.c, 'Cajas D': r.d, 'Producción m²': prod(r), 'Rollos recuperados B': r.rb, 'Rollos recuperados C': r.rc, 'Rollos recuperados D': r.rd, 'Otros recuperado m²': r.ro, 'Papel recuperado m²': rec(r) }));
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
  registros = []; pallets = []; isDir = false; ver = '';
  $('salir').hidden = !me;
  if (!me) { $('yo').textContent = ''; $('barra').hidden = true; estado(''); route(); return; }
  try { const { data } = await sb.rpc('es_director'); isDir = data === true; } catch (e) { isDir = false; }
  route(); render(); await cargar();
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && me) cargar(true); });
setInterval(() => { if (me && document.visibilityState === 'visible' && !$('modal').classList.contains('on')) cargar(true); }, 60000);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
