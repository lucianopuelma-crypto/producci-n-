/* =============================================================
   Control de producción v4
   - Pallets por máquina con pedido, tipo de papel y medida
   - Papel recuperado: cajas B/C/D (50/80/90 m²)
   - Asignación diaria + calendario con feriados de Chile
   - Roles: trabajador, supervisor, director (admin)
   ============================================================= */
(function () {
'use strict';

/* ---------- Configuración ---------- */
const MAQUINAS = [
  { id: 'C2', nombre: 'Calandra 2', capacidad: 35, unidad: 'cajas', cls: '', col: 'var(--b)' },
  { id: 'M',  nombre: 'Emerson',    capacidad: 60, unidad: 'bobinas', cls: 'm', col: 'var(--d)' }
];
const M2 = { b: 50, c: 80, d: 90 };   // m² por caja de papel recuperado
const BLOQUES = [
  { lab: 'Mañana', desde: 0, hasta: 750 },
  { lab: '12:30–13:00', desde: 750, hasta: 780 },
  { lab: '13:00–13:30', desde: 780, hasta: 810 },
  { lab: '13:30–14:00', desde: 810, hasta: 840 },
  { lab: 'Tarde', desde: 840, hasta: 1440 }
];
const TIPOS_FECHA = [
  { id: 'Feriado', col: '#e6261f' }, { id: 'Mantención programada', col: '#00a05a' },
  { id: 'Auditoría / visita', col: '#0a5cff' }, { id: 'Capacitación', col: '#8e44ad' },
  { id: 'Cumpleaños', col: '#e84393' }, { id: 'Despacho importante', col: '#e08e00' }, { id: 'Otro', col: '#7f8c8d' }
];
const ROLES = { trabajador: 'Trabajador', supervisor: 'Supervisor', director: 'Director' };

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
const fechaLarga = s => { const t = pd(s).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const hora = iso => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
const mesNom = k => { const [y, m] = k.split('-').map(Number); const t = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const lunes = s => { const d = pd(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dstr(d); };
const num = v => { const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; };
const m2 = r => (r.b || 0) * M2.b + (r.c || 0) * M2.c + (r.d || 0) * M2.d;
const quien = e => e ? String(e).split('@')[0] : '—';
const maq = id => MAQUINAS.find(m => m.id === id) || { id, nombre: 'Máquina ' + id, capacidad: 1, unidad: 'unidades', cls: '', col: 'var(--mut)' };
const errTxt = err => (err && (err.message || err.error_description || err.details || err.hint)) || String(err);
const normTxt = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpio = s => String(s || '').trim().replace(/\s+/g, ' ');
const colorOk = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#e3e3e3';
function txtColor(hex) { const n = parseInt(colorOk(hex).slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff'; }
const estiloC = c => 'background:color-mix(in srgb,' + colorOk(c) + ' 45%,#fff);color:#1f2b2a';
const IC = {
  maqC: '<path d="M3 15h14v4H3z"/><circle cx="7" cy="11" r="3"/><circle cx="14" cy="11" r="3"/><path d="M17 15l4-3v7h-4"/><path d="M5 19v2M15 19v2"/>',
  maqM: '<rect x="3" y="7" width="12" height="9" rx="2"/><circle cx="18.5" cy="11.5" r="2.5"/><path d="M15 11.5h1M6 16v3M12 16v3M3 19h16"/><path d="M6 10h6"/>',
  rec: '<path d="M7 19H4.8a1.8 1.8 0 0 1-1.6-2.7l1.9-3.3"/><path d="M11 19h8.2a1.8 1.8 0 0 0 1.6-2.7l-1.2-2"/><path d="M14 16l-3 3 3 3"/><path d="M8.3 5.7l1.1-1.9a1.8 1.8 0 0 1 3.1 0l1.2 2.1"/><path d="M5.5 12.8L4.4 8.7 8.5 9.8"/><path d="M18.6 9.9l1.1 4.1-4.1-1.1"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  alerta: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 18h.01"/>'
};
const ico = (k, cls) => '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>';
const icoMaq = m => ico(m.id === 'M' ? 'maqM' : 'maqC');
const animar = (id, ms) => { const e = $(id); if (!e) return; e.classList.remove('anim'); void e.offsetWidth; e.classList.add('anim'); clearTimeout(e._an); e._an = setTimeout(() => e.classList.remove('anim'), ms || 1400); };
const iniciales = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
function kCard(cls, icon, titulo, grande, sub, href) {
  return '<' + (href ? 'a href="' + href + '"' : 'div') + ' class="k ' + cls + '"><span class="ic">' + icon + '</span><span class="kt"><small>' + titulo + '</small><b class="num">' + grande + '</b>' + (sub ? '<i>' + sub + '</i>' : '') + '</span>' + (href ? ico('chev', 'chev') : '') + '</' + (href ? 'a' : 'div') + '>';
}

/* ---------- Feriados nacionales de Chile (cálculo automático, validado con 2026 y 2027) ---------- */
function solsticioJunio(y) {
  const Y = (y - 2000) / 1000;
  const JDE0 = 2451716.56767 + 365241.62603 * Y + 0.00325 * Y * Y + 0.00888 * Y ** 3 - 0.00030 * Y ** 4;
  const T = (JDE0 - 2451545.0) / 36525, W = (35999.373 * T - 2.47) * Math.PI / 180;
  const dl = 1 + 0.0334 * Math.cos(W) + 0.0007 * Math.cos(2 * W);
  const A = [485,203,199,182,156,136,77,74,70,58,52,50,45,44,29,18,17,16,14,12,12,12,9,8];
  const B = [324.96,337.23,342.08,27.85,73.14,171.52,222.54,296.72,243.58,119.81,297.17,21.02,247.54,325.15,60.93,155.12,288.79,198.04,199.76,95.39,287.11,320.81,227.73,15.45];
  const C = [1934.136,32964.467,20.186,445267.112,45036.886,22518.443,65928.934,3034.906,9037.513,33718.147,150.678,2281.226,29929.562,31555.956,4443.417,67555.328,4562.452,62894.029,31436.921,14577.848,31931.756,34777.259,1222.114,16859.074];
  let S = 0; for (let i = 0; i < 24; i++) S += A[i] * Math.cos((B[i] + C[i] * T) * Math.PI / 180);
  const JDE = JDE0 + 0.00001 * S / dl;
  const d = new Date((JDE - 2440587.5) * 86400000 - 70000 - 4 * 3600000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f2 = Math.floor((b + 8) / 25), g = Math.floor((b - f2 + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
const ferCache = new Map();
function feriadosCL(y) {
  if (ferCache.has(y)) return ferCache.get(y);
  const DIA = 86400000, out = [], iso = t => new Date(t).toISOString().slice(0, 10);
  const add = (t, nombre, irr) => out.push({ fecha: iso(t), nombre, irrenunciable: !!irr });
  const F = (m, d) => Date.UTC(y, m - 1, d), dow = t => new Date(t).getUTCDay();
  const aLunes = t => { const w = dow(t); return w === 2 ? t - DIA : w === 3 ? t - 2 * DIA : w === 4 ? t + 4 * DIA : w === 5 ? t + 3 * DIA : t; };
  add(F(1, 1), 'Año Nuevo', true);
  if (dow(F(1, 1)) === 0) add(F(1, 2), 'Feriado adicional de Año Nuevo');
  const P = pascua(y); add(P - 2 * DIA, 'Viernes Santo'); add(P - DIA, 'Sábado Santo');
  add(F(5, 1), 'Día del Trabajo', true); add(F(5, 21), 'Día de las Glorias Navales');
  add(solsticioJunio(y), 'Día Nacional de los Pueblos Indígenas');
  add(aLunes(F(6, 29)), 'San Pedro y San Pablo');
  add(F(7, 16), 'Día de la Virgen del Carmen'); add(F(8, 15), 'Asunción de la Virgen');
  const s18 = dow(F(9, 18));
  if (s18 === 2 || s18 === 6) add(F(9, 17), 'Feriado adicional de Fiestas Patrias');
  add(F(9, 18), 'Independencia Nacional', true); add(F(9, 19), 'Día de las Glorias del Ejército', true);
  if (s18 === 3) add(F(9, 20), 'Feriado adicional de Fiestas Patrias');
  add(aLunes(F(10, 12)), 'Encuentro de Dos Mundos');
  const o31 = dow(F(10, 31));
  add(o31 === 2 ? F(10, 27) : o31 === 3 ? F(11, 2) : F(10, 31), 'Día de las Iglesias Evangélicas y Protestantes');
  add(F(11, 1), 'Día de Todos los Santos'); add(F(12, 8), 'Inmaculada Concepción'); add(F(12, 25), 'Navidad', true);
  out.sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  ferCache.set(y, out); return out;
}
const feriadoDe = fe => feriadosCL(+fe.slice(0, 4)).find(x => x.fecha === fe);

/* ---------- Estado ---------- */
const CFG = window.APP_CONFIG || {};
let sb = null, me = null, rol = null, isDir = false, canItin = false;
let vales = [], cierres = [];
const cierreDelDia = fe => cierres.find(c => c.fecha === fe && c.maquina === 'C2') || null;
const perfAv = new Map();
let avVer = Date.now();
let registros = [], pallets = [], ordenes = [], fechas = [], accesos = [];
let personal = [], tareas = [], itin = new Map(), itFecha = hoyStr(), itinHoy = new Map();
const perf = new Map();
let ver = '', histTab = 'pallets', gPer = 'dia', calMes = hoyStr().slice(0, 7), nombreObligatorio = false;

function toast(t, ms) { const e = $('toast'); e.textContent = t; e.classList.remove('acc-t'); e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), ms || 4000); }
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

/* ---------- Nombres ---------- */
const visR = () => registros.filter(r => !ver || r.user_id === ver);
const visP = () => pallets.filter(p => !ver || p.user_id === ver);
const nombreDe = x => (x && (perf.get(x.user_id) || x.autor_nombre || quien(x.autor_email))) || '—';
function nombreId(id) { if (perf.get(id)) return perf.get(id); const x = [...registros, ...pallets].find(y => y.user_id === id); return x ? nombreDe(x) : '—'; }
const puedeEditarP = p => isDir || (p.user_id === me.id && dstr(new Date(p.creado)) === hoyStr());

/* ---------- Carga ---------- */
let despachos = [], lineas = [], auditoriaRows = [];
function auditar(tabla, registro, accion, detalle) {
  if (!sb || !me) return;
  sb.from('auditoria').insert({ tabla, registro: String(registro ?? ''), accion, detalle: detalle || null }).then(() => {}, () => {});
}
function m2Pallet(p) {
  const o = ordenes.find(z => z.id === p.orden_id); if (!o) return 0;
  return Math.round(p.unidades * (o.m2_unidad || 0) * (o.maquina === 'M' ? 1 : (o.und_caja || 1)) * 100) / 100;
}
function cierreHoy() {
  const hoy = hoyStr(), ps = pallets.filter(p => p.fecha === hoy);
  if (!ps.length) return '<div class="seguir"><b>Cierre de hoy</b><small>Aún no hay pallets registrados hoy.</small></div>';
  const grupos = new Map();
  ps.forEach(p => { const k = p.maquina + '|' + (p.orden_id || ''); if (!grupos.has(k)) grupos.set(k, { maquina: p.maquina, oid: p.orden_id, pal: 0, uni: 0, m2: 0 }); const g = grupos.get(k); g.pal++; g.uni += p.unidades; g.m2 += m2Pallet(p); });
  return '<div class="seguir"><b>Cierre de hoy</b><div class="seguir-b" style="display:block">' + [...grupos.values()].map(g => {
    const o = ordenes.find(z => z.id === g.oid);
    return '<div>' + esc(maq(g.maquina).nombre) + (o ? ' · Pedido ' + esc(o.pedido) : '') + ': <b>' + g.pal + ' pallet' + (g.pal === 1 ? '' : 's') + '</b> · ' + f(g.uni) + ' ' + esc(maq(g.maquina).unidad) + ' · ' + f(Math.round(g.m2 * 100) / 100) + ' m²</div>';
  }).join('') + '</div></div>';
}
function alertasPedidos() {
  const hoy = new Date(); const out = [];
  ordenes.filter(o => !o.terminado).forEach(o => {
    const ps = pallets.filter(p => p.orden_id === o.id);
    const ult = ps.length ? ps.map(p => p.fecha).sort().pop() : null;
    const dias = ult ? Math.floor((hoy - new Date(ult + 'T12:00:00')) / 86400000) : null;
    if (dias === null || dias >= 3) out.push('<div>Pedido <b>' + esc(o.pedido) + '</b> (' + esc(maq(o.maquina).nombre) + '): ' + (dias === null ? 'sin pallets registrados' : 'sin movimiento hace ' + dias + ' días') + '</div>');
  });
  return out.length ? '<div class="aviso-dia"><b>Pedidos sin movimiento</b>' + out.join('') + '</div>' : '';
}
function exportarCSV(nombre, cols, filas) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const txt = '\uFEFF' + [cols.map(q).join(';')].concat(filas.map(r => r.map(q).join(';'))).join('\r\n');
  const url = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function exportarPedidos() {
  const rows = resumenPedidos().map(x => { const oid = x.key.startsWith('o') ? +x.key.slice(1) : null, st = oid != null ? stockOrden(oid) : { ent: x.r.uni, sal: 0, queda: x.r.uni };
    return [x.pedido, maq(x.maquina).nombre, x.tipo_papel || '', x.medida || '', dstr(new Date(x.ini)), x.fin ? 'Terminado' : 'En curso', x.r.pal, x.r.uni, st.sal, st.queda]; });
  exportarCSV('pedidos.csv', ['Pedido', 'Máquina', 'Tipo de papel', 'Medida', 'Inicio', 'Estado', 'Pallets', 'Total producido', 'Salió', 'En bodega'], rows);
}
function exportarPallets() {
  const rows = pallets.map(p => { const o = ordenes.find(z => z.id === p.orden_id); return [p.fecha, maq(p.maquina).nombre, o ? o.pedido : (p.pedido || ''), o ? (o.codigo_producto || '') : '', p.unidades, p.completo ? 'Completo' : 'Incompleto', m2Pallet(p), p.autor_email || '']; });
  exportarCSV('pallets.csv', ['Fecha', 'Máquina', 'Pedido', 'Código', 'Unidades', 'Estado', 'm²', 'Registrado por'], rows);
}
function stockOrden(oid) {
  const ent = pallets.filter(p => p.orden_id === oid).reduce((s, p) => s + p.unidades, 0);
  const sal = lineas.filter(l => l.orden_id === oid).reduce((s, l) => s + l.unidades, 0);
  return { ent, sal, queda: ent - sal };
}
async function traer(tabla, cols, orden, asc) {
  const out = []; let from = 0; const step = 1000;
  for (;;) {
    let q = sb.from(tabla).select(cols);
    if (orden) q = q.order(orden, { ascending: !!asc });
    const { data, error } = await q.range(from, from + step - 1);
    if (error) throw error;
    out.push(...data); if (data.length < step) break; from += step;
  }
  return out;
}
async function cargar(silencioso) {
  if (!me || !rol) return;
  if (!silencioso) estado('Cargando…');
  try {
    const [r, p, o, fe, pe, ta, pf, vt, dsp, dl, ci] = await Promise.all([
      traer('registros', 'user_id,autor_email,autor_nombre,fecha,b,c,d', 'fecha'),
      traer('pallets', 'id,user_id,autor_email,autor_nombre,maquina,unidades,completo,fecha,creado,orden_id,pedido,tipo_papel,medida', 'creado'),
      traer('ordenes', 'id,maquina,pedido,tipo_papel,medida,codigo_producto,cliente,m2_unidad,und_caja,iniciado,iniciado_por,terminado', 'iniciado'),
      traer('fechas', 'id,fecha,tipo,titulo,notas', 'fecha', true),
      traer('personal', 'id,nombre,orden,activo,email,cargo,telefono,turno,fecha_ingreso,notas', 'orden', true),
      traer('tareas', 'id,nombre,color,orden,activo', 'orden', true),
      traer('perfiles', 'user_id,email,nombre,avatar_path', 'user_id', true),
      traer('vales', 'id,numero,tipo,fecha,maquina,orden_id,pallet_id,cliente,codigo_producto,pedido,tipo_papel,medida,unidades,m2_unidad,und_caja,total_m2,cortador,creado', 'creado').catch(() => []),
      traer('despachos', 'id,fecha,orden_id,cliente,camion,creado,creado_email', 'creado').catch(() => []),
      traer('despacho_lineas', 'id,despacho_id,orden_id,maquina,modo,pallet_id,unidades,m2', 'id').catch(() => []),
      traer('cierres_dia', 'id,fecha,maquina,cerrado_email,creado', 'creado').catch(() => [])
    ]);
    cierres = ci.map(x => ({ ...x, id: +x.id, fecha: String(x.fecha).slice(0, 10) }));
    registros = r.map(x => ({ ...x, fecha: String(x.fecha).slice(0, 10), b: +x.b || 0, c: +x.c || 0, d: +x.d || 0 }));
    pallets = p.map(x => ({ ...x, fecha: String(x.fecha).slice(0, 10), unidades: +x.unidades || 0 }));
    ordenes = o.map(x => ({ ...x, id: +x.id }));
    vales = vt.map(normVale);
    despachos = dsp.map(x => ({ ...x, id: +x.id, orden_id: +x.orden_id }));
    lineas = dl.map(x => ({ ...x, id: +x.id, despacho_id: +x.despacho_id, orden_id: +x.orden_id, pallet_id: x.pallet_id == null ? null : +x.pallet_id, unidades: +x.unidades || 0, m2: +x.m2 || 0 }));
    fechas = fe.map(x => ({ ...x, id: +x.id, fecha: String(x.fecha).slice(0, 10) }));
    personal = pe.map(x => ({ ...x, id: +x.id }));
    tareas = ta.map(x => ({ ...x, id: +x.id }));
    perf.clear(); pf.forEach(x => perf.set(x.user_id, x.nombre)); perfAv.clear(); pf.forEach(x => perfAv.set(x.user_id, x.avatar_path || null));
    if (isDir) accesos = await traer('accesos', 'email,rol,activo,creado', 'email', true);
    auditoriaRows = isDir ? await traer('auditoria', 'creado,email,tabla,registro,accion,detalle', 'creado').catch(() => []) : [];
    await cargarItinHoy();
    if (perf.get(me.id)) me.nombre = perf.get(me.id);
    else await autoNombre();
    llenarFiltro(); render();
    estado('Actualizado ' + new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }));
  } catch (err) { console.error(err); estado('No se pudieron cargar los datos: ' + errTxt(err), 'err'); }
}
async function autoNombre() {
  const yo = miPersonal();
  const n = (yo && yo.nombre) || limpio(me.meta && me.meta.nombre);
  if (n && n.length >= 2) {
    const { error } = await sb.from('perfiles').upsert({ user_id: me.id, email: me.email, nombre: n, actualizado: new Date().toISOString() }, { onConflict: 'user_id' });
    if (!error) { me.nombre = n; perf.set(me.id, n); return; }
  }
  setTimeout(() => { if (!perf.get(me.id) && !$('modal').classList.contains('on')) pedirNombre(true); }, 0);
}
function llenarFiltro() {
  if (!isDir) { ver = ''; $('barra').hidden = true; return; }
  const us = [...new Set([...registros, ...pallets].map(x => x.user_id).concat([...perf.keys()]).filter(Boolean))].sort((a, b) => nombreId(a).localeCompare(nombreId(b)));
  const sel = $('ver');
  sel.innerHTML = '<option value="">Todo el equipo</option>' + us.map(u => '<option value="' + esc(u) + '">' + esc(nombreId(u)) + (u === me.id ? ' (yo)' : '') + '</option>').join('');
  sel.value = us.includes(ver) ? ver : ''; ver = sel.value;
}
$('ver').addEventListener('change', e => { ver = e.target.value; render(); });

/* ---------- Navegación ---------- */
const VIEWS = ['inicio', 'registrar', 'papel', 'asignaciones', 'historial', 'estadisticas', 'cuenta', 'equipo', 'stock'];
const SECS = ['login', 'sinacceso', ...VIEWS];
function show(id) { SECS.forEach(x => $('v-' + x).classList.toggle('on', x === id)); }
function route() {
  if (!me) { show('login'); document.body.classList.add('out'); $('barra').hidden = true; return; }
  if (!rol) { show('sinacceso'); document.body.classList.add('out'); $('barra').hidden = true; return; }
  document.body.classList.remove('out');
  let v = location.hash.slice(1);
  if (v === 'itinerario') v = 'asignaciones';
  if (!VIEWS.includes(v) || (v === 'equipo' && !isDir)) v = 'inicio';
  /* Vista simple: el trabajador no necesita historial, estadísticas ni la grilla (ya ve su asignación en Inicio) */
  document.body.classList.toggle('trab', rol === 'trabajador');
  if (rol === 'trabajador' && ['historial', 'estadisticas', 'stock'].includes(v)) v = 'inicio';
  if (v === 'stock' && !canItin) v = 'inicio';
  /* Trabajador: en Asignaciones solo ve el calendario (feriados y fechas), no la grilla */
  const esTrab = rol === 'trabajador';
  document.querySelector('nav a[data-v="asignaciones"]').lastChild.textContent = esTrab ? 'Calendario' : 'Asignaciones';
  if (v === 'asignaciones' && esTrab) { $('a-dia').hidden = true; $('a-cal').hidden = false; }
  const nav = v === 'papel' ? 'registrar' : v;
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === nav));
  $('barra').hidden = !isDir || !['inicio', 'registrar', 'historial', 'estadisticas'].includes(v);
  if (v === 'papel') abrirPapel();
  if (v === 'equipo') renderEquipo();
  if (v === 'cuenta') renderCuenta();
  show(v); scrollTo(0, 0);
  if (v === 'historial') animar('graf', 1600);
  if (v === 'inicio') animar('mi-asig', 900);
}
addEventListener('hashchange', route);

/* =============================================================
   PRODUCCIÓN POR MÁQUINA
   ============================================================= */
const ordenActiva = mid => ordenes.find(o => o.maquina === mid && !o.terminado);
function resumenP(list) {
  const o = {}; MAQUINAS.forEach(m => o[m.id] = { pal: 0, uni: 0, inc: 0, sueltas: 0 });
  list.forEach(p => { const x = o[p.maquina] || (o[p.maquina] = { pal: 0, uni: 0, inc: 0, sueltas: 0 }); x.uni += p.unidades; if (p.completo) x.pal++; else { x.inc++; x.sueltas += p.unidades; } });
  return o;
}
const txtRes = (m, x) => x.pal + (x.pal === 1 ? ' pallet' : ' pallets') + (x.sueltas ? ' + ' + f(x.sueltas) + ' ' + m.unidad + ' sueltas' : '');
const txtOrden = o => 'Pedido ' + o.pedido + (o.tipo_papel ? ' · ' + o.tipo_papel : '') + (o.medida ? ' · ' + o.medida : '');

function renderMaquinas() {
  const hoy = hoyStr();
  $('maqs').innerHTML = MAQUINAS.map(m => {
    const o = ordenActiva(m.id);
    const rO = resumenP(o ? pallets.filter(p => p.orden_id === o.id) : [])[m.id], rH = resumenP(pallets.filter(p => p.user_id === me.id && p.fecha === hoy))[m.id];
    const cab = '<div class="mh"><span class="ic">' + icoMaq(m) + '</span><span><h4>' + esc(m.nombre) + '</h4><p class="sub">pallet = ' + m.capacidad + ' ' + m.unidad + '</p></span></div>';
    if (!o) return '<div class="maq ' + m.cls + '">' + cab + '<div class="mb"><div class="ord">' + ico('layers') + '<span class="t"><b>Sin pedido en curso</b><small>Antes de producir, indica el pedido, el tipo de papel y la medida.</small></span></div>' +
      '<button class="btn plus" type="button" data-ini="' + m.id + '">' + ico('play') + ' Iniciar producción</button></div></div>';
    return '<div class="maq ' + m.cls + '">' + cab + '<div class="mb">' +
      '<div class="ord">' + ico('layers') + '<span class="t"><b>' + esc(txtOrden(o)) + '</b><small>Iniciado ' + esc(fecha(dstr(new Date(o.iniciado)))) + ' ' + esc(hora(o.iniciado)) + (o.iniciado_por ? ' · ' + esc(quien(o.iniciado_por)) : '') + '</small><small>' + (isDir ? 'Total del pedido: ' : 'Tus pallets en este pedido: ') + '<b class="num">' + f(rO.uni) + ' ' + m.unidad + '</b> (' + esc(txtRes(m, rO)) + ')</small></span></div>' +
      '<p class="cnt">Tus registros de hoy: <b class="num">' + f(rH.uni) + ' ' + m.unidad + '</b> · ' + esc(txtRes(m, rH)) + '</p>' +
      '<button class="btn plus" type="button" data-plus="' + m.id + '">' + ico('plus') + ' 1 pallet completo</button>' +
      '<div class="tri"><button class="btn s" type="button" data-inc="' + m.id + '">' + ico('box') + 'Pallet incompleto</button><button class="btn s" type="button" data-ini="' + m.id + '">' + ico('swap') + 'Cambiar pedido</button><button class="btn s" type="button" data-fin="' + m.id + '">' + ico('check') + 'Terminar pedido</button></div></div></div>';
  }).join('');
}
$('maqs').addEventListener('click', async e => {
  const bp = e.target.closest('[data-plus]'), bi = e.target.closest('[data-inc]'), bo = e.target.closest('[data-ini]'), bf = e.target.closest('[data-fin]');
  if (bp) {
    const m = maq(bp.dataset.plus); bp.disabled = true;
    try { const p = await insertarPallet(m, m.capacidad, true); toastDeshacer('✓ Pallet ' + m.nombre + ' registrado (' + m.capacidad + ' ' + m.unidad + ')', () => deshacerPallet(p)); celebrar(m, '+' + m.capacidad + ' ' + m.unidad); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
    finally { setTimeout(() => { const b = document.querySelector('[data-plus="' + m.id + '"]'); if (b) b.disabled = false; }, 1200); }
  }
  if (bi) formIncompleto(maq(bi.dataset.inc));
  if (bo) formOrden(maq(bo.dataset.ini));
  if (bf) terminarOrden(maq(bf.dataset.fin));
});
async function insertarPallet(m, unidades, completo, fechaSel) {
  if (m.id === 'C2' && cierreDelDia(fechaSel || hoyStr())) throw new Error('El día de la Calandra 2 ya está finalizado. Pide a supervisor o director que lo reanude.');
  const o = ordenActiva(m.id);
  const row = { user_id: me.id, autor_email: me.email, autor_nombre: me.nombre || null, maquina: m.id, unidades, completo, fecha: fechaSel || hoyStr(),
    orden_id: o ? o.id : null, pedido: o ? o.pedido : null, tipo_papel: o ? o.tipo_papel : null, medida: o ? o.medida : null };
  const { data, error } = await sb.from('pallets').insert(row).select('id,user_id,autor_email,autor_nombre,maquina,unidades,completo,fecha,creado,orden_id,pedido,tipo_papel,medida').single();
  if (error) throw error;
  const nuevo = { ...data, fecha: String(data.fecha).slice(0, 10), unidades: +data.unidades };
  pallets.unshift(nuevo);
  render();
  return nuevo;
}
/* Aviso con botón "Deshacer" durante 10 segundos (para toques sin querer) */
function toastDeshacer(txt, fn) {
  const e = $('toast'); e.innerHTML = ''; const s = document.createElement('span'); s.textContent = txt;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'tbtn'; b.textContent = 'Deshacer';
  b.onclick = () => { e.classList.remove('on', 'acc-t'); fn(); };
  e.append(s, b); e.classList.add('on', 'acc-t'); clearTimeout(toast.h);
  toast.h = setTimeout(() => e.classList.remove('on', 'acc-t'), 10000);
}
async function deshacerPallet(p) {
  const { error } = await sb.from('pallets').delete().eq('id', p.id);
  if (error) { toast('No se pudo deshacer: ' + errTxt(error), 8000); return; }
  pallets = pallets.filter(x => x !== p); render(); toast('Deshecho');
}
function celebrar(m, txt) {
  const b = document.querySelector('[data-plus="' + m.id + '"]'); if (!b) return;
  const card = b.closest('.maq'), mb = b.closest('.mb');
  b.classList.add('ok'); card.classList.add('ok');
  const fl = document.createElement('span'); fl.className = 'flota'; fl.textContent = txt; fl.style.top = (b.offsetTop - 8) + 'px'; mb.appendChild(fl);
  setTimeout(() => { fl.remove(); b.classList.remove('ok'); card.classList.remove('ok'); }, 1150);
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) {}
}
function sugerencias(mid, campo) { return [...new Set(ordenes.filter(o => o.maquina === mid && o[campo]).map(o => o[campo]))].slice(0, 30); }
function formOrden(m, modo) {
  const o = ordenActiva(m.id);
  const ult = ordenes.filter(x => x.maquina === m.id && x.terminado && (!o || x.id !== o.id)).sort((a, b) => String(b.terminado).localeCompare(String(a.terminado)))[0];
  if (ult && !modo) {
    abrirModal('<h3>' + esc(m.nombre) + '</h3><p class="mut">Último pedido: <b>' + esc(ult.pedido) + '</b>' + (ult.codigo_producto ? ' · ' + esc(ult.codigo_producto) : '') + '</p>' +
      '<div class="acc"><button class="btn" type="button" id="o-cont">Continuar con este pedido</button><button class="btn s" type="button" id="o-nueva">Orden nueva</button></div>');
    $('o-cont').onclick = () => formOrden(m, 'cont');
    $('o-nueva').onclick = () => formOrden(m, 'nueva');
    return;
  }
  /* Sugerencias como botones de un toque (sin tener que escribir) */
  const sug = (campo, vals) => vals.length ? '<div class="chips">' + vals.map(v => '<button type="button" class="chip" data-sug="' + campo + '" data-v="' + esc(v) + '">' + esc(v) + '</button>').join('') + '</div>' : '';
  abrirModal('<h3>' + (o ? 'Cambiar pedido · ' : 'Iniciar producción · ') + esc(m.nombre) + '</h3>' + (o ? '<p class="mut">El pedido ' + esc(o.pedido) + ' quedará terminado.</p>' : '') + '<form id="ford" class="stackf">' +
    '<label for="o-ped">Código del pedido</label><input type="text" id="o-ped" maxlength="40" required autocomplete="off">' +
    '<label for="o-pap">Tipo de papel</label><input type="text" id="o-pap" maxlength="60" autocomplete="off">' + sug('o-pap', sugerencias(m.id, 'tipo_papel').slice(0, 6)) +
    '<label for="o-med">Medida</label><input type="text" id="o-med" maxlength="40" placeholder="Ej.: 1200 mm" autocomplete="off">' + sug('o-med', sugerencias(m.id, 'medida').slice(0, 6)) +
    '<label for="o-cod">Código del producto</label><input type="text" id="o-cod" maxlength="40" autocomplete="off">' +
    '<label for="o-cli">Cliente</label><input type="text" id="o-cli" maxlength="60" value="Stock" autocomplete="off">' + sug('o-cli', ['Stock']) +
    '<label for="o-m2">' + (m.id === 'M' ? 'm² por bobina' : 'm² por rollo') + '</label><input type="number" id="o-m2" min="0" step="0.01" inputmode="decimal">' +
    (m.id === 'M' ? '' : '<label for="o-und">Rollos por caja</label><input type="number" id="o-und" min="1" step="1" inputmode="numeric">') +
    '<div class="acc"><button class="btn" type="submit">' + (o ? 'Cambiar pedido' : 'Iniciar') + '</button><button class="btn s" type="button" id="o-x">Cancelar</button></div></form>');
  $('m-box').onclick = ev => { const b = ev.target.closest('[data-sug]'); if (b) $(b.dataset.sug).value = b.dataset.v; };
  $('o-ped').focus(); $('o-x').onclick = cerrarModal;
  if (modo === 'cont' && ult) { const set = (id, v) => { if ($(id)) $(id).value = v == null ? '' : v; }; set('o-ped', ult.pedido); set('o-pap', ult.tipo_papel); set('o-med', ult.medida); set('o-cod', ult.codigo_producto); set('o-cli', ult.cliente || 'Stock'); set('o-m2', ult.m2_unidad); set('o-und', ult.und_caja); }
  $('ford').onsubmit = async ev => {
    ev.preventDefault();
    const ped = limpio($('o-ped').value);
    if (!ped) { toast('Escribe el código del pedido'); return; }
    const esM = m.id === 'M';
    const cod = limpio($('o-cod').value), cli = limpio($('o-cli').value) || 'Stock', m2 = num($('o-m2').value), und = esM ? 0 : num(($('o-und') || {}).value);
    if (!cod || !m2 || (!esM && !und)) { toast(esM ? 'Completa el código del producto y los m² por bobina' : 'Completa el código del producto, los m² por rollo y los rollos por caja'); return; }
    try {
      if (o) { const { error } = await sb.from('ordenes').update({ terminado: new Date().toISOString() }).eq('id', o.id); if (error) throw error; o.terminado = new Date().toISOString(); }
      const row = { maquina: m.id, pedido: ped, tipo_papel: limpio($('o-pap').value) || null, medida: limpio($('o-med').value) || null, iniciado_por: me.email, codigo_producto: cod, cliente: cli, m2_unidad: m2, und_caja: esM ? null : und };
      const { data, error } = await sb.from('ordenes').insert(row).select('id,maquina,pedido,tipo_papel,medida,codigo_producto,cliente,m2_unidad,und_caja,iniciado,iniciado_por,terminado').single();
      if (error) throw error;
      ordenes.unshift({ ...data, id: +data.id }); cerrarModal(); render(); toast('✓ Pedido ' + ped + ' iniciado en ' + m.nombre);
    } catch (err) {
      console.error(err);
      toast(/duplicate|unique/i.test(errTxt(err)) ? 'Otra persona acaba de iniciar un pedido en esta máquina. Actualiza e intenta de nuevo.' : 'No se pudo guardar: ' + errTxt(err), 8000);
      cargar(true);
    }
  };
}
async function terminarOrden(m) {
  const o = ordenActiva(m.id); if (!o) return;
  if (!await confirmar('¿Terminar el pedido ' + o.pedido + ' en ' + m.nombre + '?', 'Terminar')) return;
  const { error } = await sb.from('ordenes').update({ terminado: new Date().toISOString() }).eq('id', o.id);
  if (error) { toast('No se pudo terminar: ' + errTxt(error), 8000); return; }
  o.terminado = new Date().toISOString(); render(); toast('✓ Pedido terminado');
}
function formIncompleto(m) {
  const o = ordenActiva(m.id);
  abrirModal('<h3>' + esc(m.nombre) + '</h3>' + (o ? '<p class="mut">' + esc(txtOrden(o)) + '</p>' : '') + '<form id="finc">' +
    '<div class="row"><label for="i-u">Cantidad de ' + m.unidad + '<small>Pallet completo = ' + m.capacidad + '</small></label><input type="number" id="i-u" min="1" step="1" inputmode="numeric" required></div>' +
    '<div class="row"><label for="i-f">Fecha</label><input type="date" id="i-f" required></div>' +
    '<p class="mut">Si pones ' + m.capacidad + ' o más, se guarda como pallet completo.</p>' +
    '<div class="acc"><button class="btn" type="submit">Guardar</button><button class="btn s" type="button" id="i-x">Cancelar</button></div></form>');
  $('i-f').value = hoyStr(); $('i-f').max = hoyStr(); $('i-u').focus(); $('i-x').onclick = cerrarModal;
  $('finc').onsubmit = async ev => {
    ev.preventDefault();
    const u = Math.floor(num($('i-u').value)), fe = $('i-f').value;
    if (!u) { toast('Escribe la cantidad'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fe)) { toast('Elige una fecha'); return; }
    try { await insertarPallet(m, u, u >= m.capacidad, fe); cerrarModal(); toast('✓ Guardado: ' + u + ' ' + m.unidad + ' en ' + m.nombre); celebrar(m, '+' + u + ' ' + m.unidad); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
  };
}
/* ---------- Vales de ingreso a bodega ---------- */
function normVale(x) {
  return { ...x, id: +x.id, numero: +x.numero, fecha: String(x.fecha).slice(0, 10), orden_id: x.orden_id != null ? +x.orden_id : null, pallet_id: x.pallet_id != null ? +x.pallet_id : null, unidades: +x.unidades || 0, m2_unidad: +x.m2_unidad || 0, und_caja: x.und_caja == null ? null : +x.und_caja, total_m2: +x.total_m2 || 0 };
}
const numVale = v => String(v.numero).padStart(4, '0');
const valeDeOrdenDia = (oid, fe) => vales.find(v => v.tipo === 'dia' && v.orden_id === oid && v.fecha === fe);
const valeDePallet = pid => vales.find(v => v.tipo === 'pallet' && v.pallet_id === Number(pid));
function renderVales() {
  const hoy = hoyStr(), box = $('vales-hoy');
  if (!isDir) {
    const hoyV = vales.filter(v => v.fecha === hoy);
    box.innerHTML = hoyV.length ? hoyV.map(v => '<div class="vrow"><span class="t"><b>Vale N° ' + numVale(v) + ' · ' + esc(maq(v.maquina).nombre) + '</b><small>' + esc(v.pedido ? 'Pedido ' + v.pedido : '') + ' · ' + esc(f(v.unidades)) + ' ' + esc(maq(v.maquina).unidad) + '</small></span><button class="btn s" type="button" data-print="' + v.id + '">Imprimir</button></div>').join('') : '<p class="vacio">Aún no hay vales de hoy.</p>';
    return;
  }
  const cerrado = cierreDelDia(hoy);
  const c2 = pallets.filter(p => p.fecha === hoy && p.maquina === 'C2' && p.completo);
  const grupos = new Map();
  c2.filter(p => p.orden_id != null).forEach(p => { if (!grupos.has(p.orden_id)) grupos.set(p.orden_id, []); grupos.get(p.orden_id).push(p); });
  const sinPedido = c2.filter(p => p.orden_id == null).length;
  let html = '<h4 class="gh">Calandra 2 · un vale por pedido y día</h4>';
  if (!grupos.size) html += '<p class="vacio">No hay pallets completos de la Calandra 2 hoy.</p>';
  [...grupos.entries()].forEach(([oid, ps]) => {
    const o = ordenes.find(x => x.id === oid), v = valeDeOrdenDia(oid, hoy), cajas = ps.reduce((s, p) => s + p.unidades, 0);
    html += '<div class="vrow"><span class="t"><b>' + (v ? '✓ ' : '○ ') + 'Pedido ' + esc(o ? o.pedido : '—') + ' · ' + ps.length + (ps.length === 1 ? ' pallet' : ' pallets') + ' · ' + f(cajas) + ' cajas</b><small>' + (v ? 'Vale N° ' + numVale(v) + ' generado' : 'Vale pendiente') + '</small></span>' +
      (v ? '<button class="btn s" type="button" data-print="' + v.id + '">Imprimir N° ' + numVale(v) + '</button>' : (cerrado ? '' : '<button class="btn s" type="button" data-gen-dia="' + oid + '">Generar vale</button>')) + '</div>';
  });
  if (sinPedido) html += '<p class="mut">' + sinPedido + ' pallet(s) sin pedido: no entran al vale.</p>';
  const pend = [...grupos.keys()].some(oid => !valeDeOrdenDia(oid, hoy));
  if (cerrado) html += '<div class="aviso-dia"><b>Día finalizado</b><div>Por ' + esc(cerrado.cerrado_email || '—') + '. No se pueden registrar más pallets de la Calandra 2 hoy.</div><div class="acc"><button class="btn s" type="button" id="btn-reanudar">Reanudar día</button></div></div>';
  else html += '<div class="acc"><button class="btn" type="button" id="btn-finalizar"' + (pend ? ' disabled' : '') + '>Finalizar día</button></div>' + (pend ? '<p class="mut">Genera el vale de cada pedido antes de finalizar.</p>' : '');
  html += '<h4 class="gh">Emerson · un vale por pallet</h4>';
  const em = pallets.filter(p => p.fecha === hoy && p.maquina === 'M' && p.completo);
  if (!em.length) html += '<p class="vacio">No hay pallets completos de Emerson hoy.</p>';
  em.forEach(p => {
    const v = valeDePallet(p.id), o = ordenes.find(x => x.id === p.orden_id);
    html += '<div class="vrow"><span class="t"><b>' + (v ? '✓ ' : '○ ') + 'Pallet de ' + f(p.unidades) + ' bobinas</b><small>' + (o ? 'Pedido ' + esc(o.pedido) : 'Sin pedido') + ' · ' + (v ? 'Vale N° ' + numVale(v) : 'Vale pendiente') + '</small></span>' +
      (v ? '<button class="btn s" type="button" data-print="' + v.id + '">Imprimir N° ' + numVale(v) + '</button>' : '<button class="btn s" type="button" data-gen-pal="' + p.id + '">Generar vale</button>') + '</div>';
  });
  box.innerHTML = html;
}
$('vales-hoy').addEventListener('click', e => {
  const g1 = e.target.closest('[data-gen-dia]'), g2 = e.target.closest('[data-gen-pal]'), pr = e.target.closest('[data-print]');
  if (g1) pedirCortador('dia', +g1.dataset.genDia);
  if (g2) pedirCortador('pallet', g2.dataset.genPal);
  if (pr) { const v = vales.find(x => x.id === +pr.dataset.print); if (v) imprimirVale(v); }
  if (e.target.closest('#btn-finalizar')) finalizarDia();
  if (e.target.closest('#btn-reanudar')) reanudarDia();
});
async function finalizarDia() {
  const hoy = hoyStr();
  const ps = pallets.filter(p => p.fecha === hoy && p.maquina === 'C2' && p.completo && p.orden_id != null);
  const pend = [...new Set(ps.map(p => p.orden_id))].filter(oid => !valeDeOrdenDia(oid, hoy));
  if (pend.length) { toast('Faltan vales de ' + pend.length + (pend.length === 1 ? ' pedido' : ' pedidos')); return; }
  if (!(await confirmar('¿Finalizar el día de la Calandra 2? Después no se podrán registrar más pallets de hoy.', 'Finalizar día'))) return;
  try {
    const { data, error } = await sb.from('cierres_dia').insert({ fecha: hoy, maquina: 'C2' }).select('id,fecha,maquina,cerrado_email,creado').single();
    if (error) throw error;
    cierres.push({ ...data, id: +data.id, fecha: String(data.fecha).slice(0, 10) });
    auditar('cierres_dia', hoy, 'finalizar', { maquina: 'C2' });
    render(); toast('✓ Día finalizado');
  } catch (err) { console.error(err); toast('No se pudo finalizar: ' + errTxt(err), 8000); cargar(true); }
}
async function reanudarDia() {
  const hoy = hoyStr();
  if (!(await confirmar('¿Reanudar el día de la Calandra 2? Volverán a poder registrarse pallets de hoy.', 'Reanudar día'))) return;
  try {
    const { error } = await sb.from('cierres_dia').delete().eq('fecha', hoy).eq('maquina', 'C2');
    if (error) throw error;
    cierres = cierres.filter(c => !(c.fecha === hoy && c.maquina === 'C2'));
    auditar('cierres_dia', hoy, 'reanudar', { maquina: 'C2' });
    render(); toast('✓ Día reanudado');
  } catch (err) { console.error(err); toast('No se pudo reanudar: ' + errTxt(err), 8000); cargar(true); }
}
function pedirCortador(tipo, ref) {
  const hoy = hoyStr();
  let o, pal = null, unidades;
  if (tipo === 'dia') { o = ordenes.find(x => x.id === ref); unidades = pallets.filter(p => p.orden_id === ref && p.fecha === hoy && p.maquina === 'C2' && p.completo).reduce((s, p) => s + p.unidades, 0); }
  else { pal = pallets.find(p => String(p.id) === String(ref)); o = pal && ordenes.find(x => x.id === pal.orden_id); unidades = pal ? pal.unidades : 0; }
  if (!o) { toast('Este pallet no está ligado a un pedido'); return; }
  if (!o.m2_unidad || (o.maquina !== 'M' && !o.und_caja)) { toast('Al pedido le faltan los m² por rollo y los rollos por caja. Corrígelo en Historial > Pedidos.', 8000); return; }
  let prev = ''; try { prev = localStorage.getItem('ult_cortador') || ''; } catch (e) {}
  abrirModal('<h3>' + (tipo === 'dia' ? 'Vale del día · Calandra 2' : 'Vale · Emerson') + '</h3><form id="fcor" class="stackf"><label for="c-nom">Nombre de quien cortó y empaquetó</label><input id="c-nom" value="' + esc(prev) + '" maxlength="80" required autocomplete="off"><div class="acc"><button class="btn" type="submit">Generar vale</button><button class="btn s" type="button" id="c-x">Cancelar</button></div></form>');
  $('c-x').onclick = cerrarModal; $('c-nom').focus();
  $('fcor').onsubmit = async ev => {
    ev.preventDefault();
    const nom = limpio($('c-nom').value);
    if (!nom) { toast('Escribe el nombre'); return; }
    const row = { tipo, fecha: tipo === 'dia' ? hoy : pal.fecha, maquina: o.maquina, orden_id: o.id, pallet_id: tipo === 'pallet' ? pal.id : null, cliente: o.cliente || 'Stock', codigo_producto: o.codigo_producto || null, pedido: o.pedido, tipo_papel: o.tipo_papel || null, medida: o.medida || null, unidades: unidades, m2_unidad: o.m2_unidad, und_caja: o.maquina === 'M' ? null : o.und_caja, total_m2: unidades * o.m2_unidad * (o.maquina === 'M' ? 1 : o.und_caja), cortador: nom, creado_por: me.id };
    try {
      const { data, error } = await sb.from('vales').insert(row).select('id,numero,tipo,fecha,maquina,orden_id,pallet_id,cliente,codigo_producto,pedido,tipo_papel,medida,unidades,m2_unidad,und_caja,total_m2,cortador,creado').single();
      if (error) throw error;
      const v = normVale(data); vales.push(v);
      try { localStorage.setItem('ult_cortador', nom); } catch (e) {}
      cerrarModal(); render(); imprimirVale(v); toast('✓ Vale N° ' + numVale(v) + ' generado');
    } catch (err) {
      console.error(err);
      toast(/duplicate|unique/i.test(errTxt(err)) ? 'Ya existe un vale para esto. Actualiza la pantalla.' : 'No se pudo generar: ' + errTxt(err), 8000);
      cargar(true);
    }
  };
}
function imprimirVale(v) {
  const m = maq(v.maquina), esM = v.maquina === 'M', c = t => esc(t || '');
  const filas = Array.from({ length: 14 }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
  let el = $('vale-view');
  if (!el) { el = document.createElement('div'); el.id = 'vale-view'; document.body.appendChild(el); }
  el.innerHTML = '<div class="vale-bar no-print"><button class="btn" type="button" id="vale-print">Imprimir o guardar PDF</button><button class="btn s" type="button" id="vale-close">Cerrar</button></div>' +
    '<div class="vale-doc">' +
    '<div class="vale-h"><span>VALE DE INGRESO</span><span>N° ' + numVale(v) + '</span></div>' +
    '<table class="vt1"><tr><th>MAQUINA</th><td>' + c(m.nombre) + '</td><th>FECHA</th><td>' + c(fecha(v.fecha)) + '</td></tr>' +
    '<tr><th>CLIENTE</th><td>' + c(v.cliente) + '</td><th>NOTA DE VENTA</th><td></td></tr>' +
    '<tr><th>CORTADOR/EMPAQUE</th><td>' + c(v.cortador) + '</td><th>OP</th><td>' + c(v.pedido) + '</td></tr>' +
    '<tr><th>CODIGO</th><td colspan="3">' + c(v.codigo_producto) + '</td></tr>' +
    '<tr><th>TIPO DE PAPEL</th><td>' + c(v.tipo_papel) + '</td><th>MEDIDA</th><td>' + c(v.medida) + '</td></tr></table>' +
    '<table class="vt2"><tr><th>N°LOTE</th><th>TOTAL ' + esc(m.unidad.toUpperCase()) + '</th><th>M2 X UND</th><th>CANT. X CJ/BB</th><th>TOTAL M2/RN/UND</th><th>TERMINADO</th></tr>' +
    '<tr class="val"><td></td><td>' + f(v.unidades) + '</td><td>' + f(v.m2_unidad) + '</td><td>' + (esM ? '—' : f(v.und_caja)) + '</td><td>' + f(v.total_m2) + '</td><td></td></tr>' + filas +
    '</table><div class="vtot-d"><b>TOTALES:</b> ' + f(v.unidades) + ' ' + esc(m.unidad) + ' · ' + f(v.total_m2) + ' m²</div>' +
    '<table class="vt3"><tr><th>ENTREGADO</th><th>RECEPCION</th><th>DIGITADO</th></tr><tr><td></td><td></td><td></td></tr></table>' +
    '</div>';
  el.hidden = false; window.scrollTo(0, 0); el.scrollTop = 0;
  let ultY = 0; el.onscroll = () => { const y = el.scrollTop, bar = el.querySelector('.vale-bar'), d = y - ultY; if (bar && Math.abs(d) > 8) { bar.classList.toggle('oculta', d > 0 && y > 60); ultY = y; } else if (!bar) ultY = y; };
  $('vale-print').onclick = () => window.print();
  $('vale-close').onclick = () => { el.hidden = true; el.innerHTML = ''; };
}

function listaPallets(list, conFecha) {
  if (!list.length) return '<p class="vacio">Sin pallets registrados.</p>';
  return '<ul class="items">' + list.map(p => {
    const m = maq(p.maquina);
    return '<li><span class="ev-ic" style="color:' + (p.maquina === 'M' ? 'var(--d)' : 'var(--b)') + '">' + ico('clock') + '</span>' +
      '<span class="t"><b class="num">' + f(p.unidades) + ' ' + esc(m.unidad) + '</b>' + (p.completo ? '' : ' <span class="tag inc">incompleto</span>') +
      ' <span class="tag ' + esc(p.maquina) + '">' + esc(m.nombre) + '</span><small>' + (conFecha ? esc(fecha(p.fecha)) + ' · ' : '') + esc(hora(p.creado)) + ' · ' + esc(nombreDe(p)) + (p.pedido ? ' · Pedido ' + esc(p.pedido) : '') + '</small></span>' +
      (puedeEditarP(p) ? '<button class="del" type="button" data-del="' + esc(p.id) + '" aria-label="Borrar">' + ico('trash') + '</button>' : '') + '</li>';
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


/* ---------- Foto de perfil ---------- */
const avUrl = path => CFG.SUPABASE_URL + '/storage/v1/object/public/avatares/' + path + '?v=' + avVer;
function avHtml(cls, nombre, email, path) {
  if (path) return '<span class="' + cls + ' avi"><img src="' + esc(avUrl(path)) + '" alt=""></span>';
  return '<span class="' + cls + '">' + esc(iniciales(nombre || quien(email))) + '</span>';
}
function reducirFoto(file, max) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : no(new Error('No se pudo preparar la foto')), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('El archivo no es una imagen válida')); };
    img.src = url;
  });
}
async function subirFoto(file) {
  try {
    toast('Subiendo foto…', 6000);
    const blob = await reducirFoto(file, 256);
    const path = me.id + '/avatar.jpg';
    const { error } = await sb.storage.from('avatares').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '60' });
    if (error) throw error;
    const { error: e2 } = await sb.from('perfiles').upsert({ user_id: me.id, email: me.email, nombre: (perf.get(me.id) || me.email || 'Usuario').slice(0, 60), avatar_path: path, actualizado: new Date().toISOString() }, { onConflict: 'user_id' });
    if (e2) throw e2;
    perfAv.set(me.id, path); avVer = Date.now();
    render(); toast('✓ Foto actualizada');
  } catch (err) { console.error(err); toast('No se pudo subir la foto: ' + errTxt(err), 8000); }
}
document.addEventListener('click', e => { if (e.target.closest('#c-foto-btn')) $('c-foto-in').click(); });
async function quitarFoto() {
  if (!await confirmar('¿Quitar tu foto de perfil? Volverás a ver tus iniciales.', 'Quitar')) return;
  try {
    const { error: e1 } = await sb.storage.from('avatares').remove([me.id + '/avatar.jpg']);
    if (e1) throw e1;
    const { error: e2 } = await sb.from('perfiles').upsert({ user_id: me.id, email: me.email, nombre: (perf.get(me.id) || me.email || 'Usuario').slice(0, 60), avatar_path: null, actualizado: new Date().toISOString() }, { onConflict: 'user_id' });
    if (e2) throw e2;
    perfAv.set(me.id, null); avVer = Date.now();
    render(); toast('✓ Foto quitada');
  } catch (err) { console.error(err); toast('No se pudo quitar la foto: ' + errTxt(err), 8000); }
}
document.addEventListener('click', e => { if (e.target.closest('#c-foto-quitar')) quitarFoto(); });
$('c-foto-in').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) subirFoto(f); });

/* ---------- Tamaño de letra (se recuerda en este equipo) ---------- */
const TAMS = [16, 18, 20, 22];
let tamIdx = (() => { try { const v = +localStorage.getItem('tam'); return TAMS.includes(v) ? TAMS.indexOf(v) : 1; } catch (e) { return 1; } })();
function aplicarTam() {
  document.documentElement.style.setProperty('--fs', TAMS[tamIdx] + 'px');
  const t = $('tam-t'); if (t) t.textContent = tamIdx === 0 ? 'Normal' : tamIdx === TAMS.length - 1 ? 'Muy grande' : 'Grande';
  $('tam-m').disabled = tamIdx === 0; $('tam-p').disabled = tamIdx === TAMS.length - 1;
}
function cambiarTam(d) { tamIdx = Math.min(TAMS.length - 1, Math.max(0, tamIdx + d)); try { localStorage.setItem('tam', TAMS[tamIdx]); } catch (e) {} aplicarTam(); }

/* ---------- Ayuda rápida ---------- */
const AYUDA = [
  ['1. Mira tu asignación', 'En Inicio ves qué te toca hoy, con cada horario.'],
  ['2. Empieza un pedido', 'Ve a Registrar y toca "Iniciar producción". Si ya hubo un pedido antes, elige "Continuar" para usar los mismos datos, o "Orden nueva" para empezar en blanco.'],
  ['3. Pallet completo', 'Toca "1 pallet completo" en la máquina. Sale un aviso con "Deshacer" por 10 segundos.'],
  ['4. Pallet incompleto', 'Toca "Pallet incompleto", escribe cuántas unidades tiene, pon la fecha y guarda.'],
  ['5. Papel recuperado', 'Toca el recuadro "Papel recuperado". Escribe las cajas B, C y D del día y guarda. Si te equivocas, vuelve a guardar: reemplaza lo anterior.'],
  ['6. Cambiar o terminar un pedido', 'Usa "Cambiar pedido" cuando empiece otro. Usa "Terminar pedido" cuando ya no hay más. El pedido anterior queda guardado.'],
  ['7. Calendario', 'En Calendario ves los feriados y las fechas importantes.'],
  ['8. Vales de ingreso', 'Al terminar un pallet, sale su vale en Registrar. Toca "Generar vale" y escribe el nombre de quien cortó y empacó.'],
  ['¿Te equivocaste?', 'Toca "Deshacer" justo después de registrar. Si pasaron más de 10 segundos, avísale al director para que lo corrija.']
];
function ayuda() {
  abrirModal('<h3>¿Cómo se usa?</h3><div class="ayu">' + AYUDA.map((x, i) => '<div class="ayu-i"><span class="ayu-n">' + (i + 1) + '</span><span><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></span></div>').join('') +
    '</div><div class="acc"><button class="btn" type="button" id="ayu-x">Entendido</button></div>');
  $('ayu-x').onclick = cerrarModal;
}
document.addEventListener('click', e => {
  if (e.target.closest('#ayuda-btn, #ayuda-btn2')) ayuda();
  if (e.target.closest('#tam-m')) cambiarTam(-1);
  if (e.target.closest('#tam-p')) cambiarTam(1);
});
aplicarTam();

/* ---------- Papel recuperado (cajas B/C/D) ---------- */
const propio = fe => registros.find(r => r.user_id === me.id && r.fecha === fe);
function leer() { return { b: Math.floor(num($('f-b').value)), c: Math.floor(num($('f-c').value)), d: Math.floor(num($('f-d').value)) }; }
function calc() { $('f-m2').textContent = f(m2(leer())); }
function abrirPapel() { if (!$('f-fecha').value) $('f-fecha').value = hoyStr(); onFecha(); }
function onFecha() {
  const d = $('f-fecha').value, r = propio(d);
  ['b', 'c', 'd'].forEach(k => $('f-' + k).value = r ? r[k] : 0); calc();
  $('aviso').style.display = r ? 'block' : 'none';
  if (r) $('aviso').textContent = 'Ya tienes datos para ' + fecha(d) + '. Al guardar se actualizan, no se duplican.';
  $('guardar').textContent = r ? 'Guardar cambios' : 'Guardar';
}
['b', 'c', 'd'].forEach(k => { $('f-' + k).addEventListener('input', calc); $('f-' + k).addEventListener('focus', e => e.target.select()); });
$('f-fecha').addEventListener('change', onFecha);
$('frm').addEventListener('submit', async e => {
  e.preventDefault();
  const d = $('f-fecha').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Elige una fecha'); return; }
  const r = leer(), existia = !!propio(d);
  const row = { user_id: me.id, autor_email: me.email, autor_nombre: me.nombre || null, fecha: d, ...r, rb: 0, rc: 0, rd: 0, ro: 0, produccion_m2: m2(r), recuperado_m2: m2(r), actualizado: new Date().toISOString() };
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
  const get = fe => { if (!g.has(fe)) g.set(fe, { fecha: fe, rec: 0, b: 0, c: 0, d: 0, p: resumenP([]) }); return g.get(fe); };
  visR().forEach(r => { const o = get(r.fecha); o.rec += m2(r); o.b += r.b; o.c += r.c; o.d += r.d; });
  const byF = new Map(); visP().forEach(p => { if (!byF.has(p.fecha)) byF.set(p.fecha, []); byF.get(p.fecha).push(p); });
  byF.forEach((list, fe) => { get(fe).p = resumenP(list); });
  return [...g.values()].sort((a, b) => a.fecha < b.fecha ? 1 : -1);
}

/* =============================================================
   RENDER GENERAL
   ============================================================= */
function render() {
  if (!me || !rol) return;
  const hoy = hoyStr();
  $('yo').innerHTML = avHtml('', me.nombre, me.email, perfAv.get(me.id)); $('yo').title = 'Mi cuenta';
  const quienVe = isDir ? (ver ? nombreId(ver) : 'todo el equipo') : '';
  $('hoy-t').innerHTML = ico('layers') + ' Producción de hoy' + (isDir ? ' <span class="mut">· ' + esc(quienVe) + '</span>' : '');

  /* Inicio */
  renderMiAsig();
  const pHoy = resumenP(visP().filter(p => p.fecha === hoy)), rHoy = visR().filter(r => r.fecha === hoy);
  $('hoy-kp').innerHTML = MAQUINAS.map(m => { const o = ordenActiva(m.id), x = pHoy[m.id]; return kCard(m.cls ? 'g' : '', icoMaq(m), esc(m.nombre), f(x.uni) + ' ' + m.unidad + ' · ' + x.pal + (x.pal === 1 ? ' pallet' : ' pallets'), o ? esc(txtOrden(o)) : 'Sin pedido en curso', '#registrar'); }).join('') +
    kCard('a', ico('rec'), 'Papel recuperado', (rHoy.length ? f(rHoy.reduce((s, r) => s + m2(r), 0)) : '0') + ' m² · ' + f(rHoy.reduce((s, r) => s + r.b + r.c + r.d, 0)) + ' cajas', '', '#papel');
  $('prox').innerHTML = proximasHtml();
  $('ult').innerHTML = listaPallets(visP().slice(0, 8), true);

  /* Registrar */
  renderMaquinas();
  renderVales();
  const hoyL = (isDir ? visP() : pallets.filter(p => p.user_id === me.id)).filter(p => p.fecha === hoy);
  $('hoy-lista-t').innerHTML = ico('layers') + ' ' + esc(isDir ? 'Pallets anotados hoy (' + quienVe + ')' : 'Tus pallets de hoy');
  $('hoy-lista').innerHTML = listaPallets(hoyL, false) + (isDir ? '' : '<p class="mut">Puedes borrar lo que anotaste hoy. Después, solo el director puede corregir.</p>');

  renderHist(); renderStock(); renderStats(); renderGraf(); renderItin(); renderCal();
  if ($('v-equipo').classList.contains('on')) renderEquipo();
  if ($('v-cuenta').classList.contains('on')) renderCuenta();
}

/* ---------- Tu asignación de hoy ---------- */
async function cargarItinHoy() {
  const { data, error } = await sb.from('itinerario').select('personal_id,bloque,tarea_id,texto').eq('fecha', hoyStr());
  if (error) throw error;
  itinHoy = new Map(data.map(x => [(+x.personal_id) + '|' + (+x.bloque), { tid: x.tarea_id != null ? +x.tarea_id : null, texto: x.texto || null }]));
}
function miPersonal() {
  if (!me) return null;
  const porMail = personal.find(p => p.email && p.email.toLowerCase() === me.email);
  if (porMail) return porMail;
  const n = normTxt(me.nombre); return n ? personal.find(p => normTxt(p.nombre) === n) : null;
}
function bloqueAhora(fe) { if (fe !== hoyStr()) return -1; const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return BLOQUES.findIndex(b => m >= b.desde && m < b.hasta); }
const tarea = id => tareas.find(t => t.id === id);
const esAlm = t => !!t && normTxt(t.nombre) === 'almuerzo';
function celInfo(v) { if (!v) return null; const t = v.tid != null ? tarea(v.tid) : null; if (t) return { nombre: t.nombre, color: t.color, alm: esAlm(t) }; if (v.texto) return { nombre: v.texto, color: '#ffffff', libre: true }; return null; }
function avisoDia(fe) {
  const fer = feriadoDe(fe), ev = fechas.filter(x => x.fecha === fe);
  const chips = [...(fer ? ['<span class="chipa fer">' + ico('cal') + 'Feriado: ' + esc(fer.nombre) + '</span>'] : []), ...ev.map(x => '<span class="chipa' + (x.tipo === 'Feriado' ? ' fer' : '') + '">' + ico(x.tipo === 'Feriado' ? 'cal' : 'user') + esc(x.tipo === 'Feriado' ? 'Feriado: ' + x.titulo : x.titulo) + '</span>')];
  return chips.length ? '<div class="aviso-dia">' + chips.join('') + '</div>' : '';
}
function renderMiAsig() {
  const yo = miPersonal(), hoy = hoyStr(), ahora = bloqueAhora(hoy), av = avisoDia(hoy);
  const fila = '<a class="urow" href="#cuenta">' + avHtml('av', me.nombre, me.email, perfAv.get(me.id)) + '<span><b>' + esc(me.nombre || quien(me.email)) + '</b><span class="badge">' + ROLES[rol] + '</span></span>' + ico('chev', 'chev') + '</a>';
  if (!yo) { $('mi-asig').innerHTML = fila + av; return; }
  const celdas = BLOQUES.map((b, i) => ({ b, i, c: celInfo(itinHoy.get(yo.id + '|' + i)) }));
  const actual = celdas[ahora] && celdas[ahora].c;
  $('mi-asig').innerHTML = fila + av + '<div class="hero"><small class="t1">Tu asignación de hoy</small><small>' + esc(fechaLarga(hoy)) + (ahora >= 0 ? ' · ' + BLOQUES[ahora].lab : '') + '</small>' +
    '<div class="big">' + (actual ? esc(actual.nombre) : (celdas.some(x => x.c) ? 'Sin asignación ahora' : 'Aún sin asignación')) + '</div>' + ico('box', 'bg') + '</div>' +
    '<div class="tl">' + celdas.map(x => '<div' + (x.i === ahora ? ' class="on"' : '') + '>' + x.b.lab.replace('–', '–<br>') + '<small>' + (x.c ? esc(x.c.nombre) : '—') + '</small></div>').join('') + '</div>';
}

/* ---------- Próximas fechas ---------- */
function eventosRango(desde, hasta) {
  const ys = new Set([+desde.slice(0, 4), +hasta.slice(0, 4)]);
  const fer = [...ys].flatMap(y => feriadosCL(y)).filter(x => x.fecha >= desde && x.fecha <= hasta).map(x => ({ fecha: x.fecha, tipo: 'Feriado', titulo: x.nombre + (x.irrenunciable ? ' (irrenunciable)' : ''), auto: true }));
  const ev = fechas.filter(x => x.fecha >= desde && x.fecha <= hasta);
  return [...fer, ...ev].sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
}
const colTipo = t => (TIPOS_FECHA.find(x => x.id === t) || TIPOS_FECHA[TIPOS_FECHA.length - 1]).col;
function listaEventos(list, editable) {
  if (!list.length) return '<p class="vacio">Sin fechas.</p>';
  return '<ul class="items">' + list.map(x => '<li><span class="ev-ic" style="color:' + colTipo(x.tipo) + '">' + ico('cal') + '</span><span class="t"><b>' + esc(x.titulo) + '</b><small>' + esc(fechaLarga(x.fecha)) + ' · ' + esc(x.tipo) + (x.auto ? ' (automático)' : '') + (x.notas ? ' · ' + esc(x.notas) : '') + '</small></span>' +
    (editable && !x.auto ? '<button class="del" type="button" data-fdel="' + x.id + '" aria-label="Borrar">' + ico('trash') + '</button>' : '') + '</li>').join('') + '</ul>';
}
function proximasHtml() {
  const hoy = hoyStr(), d = pd(hoy); d.setDate(d.getDate() + 45);
  const list = eventosRango(hoy, dstr(d)).slice(0, 4);
  return list.length ? '<h3>' + ico('cal') + ' Próximas fechas</h3><div class="listc">' + listaEventos(list, false) + '</div>' : '';
}

/* =============================================================
   ASIGNACIONES (planilla diaria)
   ============================================================= */
document.querySelectorAll('#a-tabs .tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('#a-tabs .tab').forEach(x => x.classList.toggle('on', x === t));
  $('a-dia').hidden = t.dataset.a !== 'dia'; $('a-cal').hidden = t.dataset.a !== 'cal';
  if (t.dataset.a === 'cal') animar('cal-grid', 900);
}));
async function cargarItin() {
  if (!me || !rol) return;
  try {
    const f0 = itFecha;
    const { data, error } = await sb.from('itinerario').select('personal_id,bloque,tarea_id,texto').eq('fecha', f0);
    if (error) throw error;
    if (f0 !== itFecha) return;
    itin = new Map(data.filter(x => x.tarea_id != null || x.texto).map(x => [(+x.personal_id) + '|' + (+x.bloque), { tid: x.tarea_id != null ? +x.tarea_id : null, texto: x.texto || null }]));
    if (f0 === hoyStr()) { itinHoy = new Map(itin); renderMiAsig(); }
    renderItin();
  } catch (err) { console.error(err); $('it-grid').innerHTML = '<p class="err">No se pudo cargar la asignación: ' + esc(errTxt(err)) + '</p>'; }
}
function celHtml(pid, b) {
  const c = celInfo(itin.get(pid + '|' + b));
  const cls = !c ? 'cel vac' : c.alm ? 'cel alm' : c.libre ? 'cel libre' : 'cel';
  const st = c && !c.alm && !c.libre ? ' style="' + estiloC(c.color) + '"' : '';
  const txt = c ? esc(c.nombre) : (canItin ? '+' : '');
  return canItin ? '<button type="button" class="' + cls + '"' + st + ' data-cel="' + pid + '|' + b + '" aria-label="' + esc(BLOQUES[b].lab) + '">' + txt + '</button>' : '<div class="' + cls + '"' + st + '>' + txt + '</div>';
}
function renderItin() {
  if (!me || !rol) return;
  $('it-fecha').value = itFecha;
  $('it-dia').textContent = fechaLarga(itFecha);
  $('it-tools').hidden = !canItin; $('it-equipo').hidden = !isDir;
  $('it-aviso').innerHTML = avisoDia(itFecha);
  const conDatos = new Set([...itin.keys()].map(k => +k.split('|')[0]));
  const filas = personal.filter(p => p.activo || conDatos.has(p.id)), ahora = bloqueAhora(itFecha), yo = miPersonal();
  $('it-ayuda').textContent = canItin ? 'Toca una celda para elegir la asignación o escribir una nueva.' : (itin.size ? '' : 'Todavía no hay asignaciones para este día.');
  if (!filas.length) { $('it-grid').innerHTML = '<p class="vacio">No hay personal cargado.</p>'; return; }
  $('it-grid').innerHTML = '<table class="it"><thead><tr><th class="n">Personal</th>' + BLOQUES.map((b, i) => '<th' + (i === ahora ? ' class="now"' : '') + '>' + b.lab + '</th>').join('') + '</tr></thead><tbody>' +
    filas.map(p => '<tr' + (yo && yo.id === p.id ? ' class="yo"' : '') + '><td class="n">' + esc(p.nombre) + '</td>' + BLOQUES.map((b, i) => '<td' + (i === ahora ? ' class="now"' : '') + '>' + celHtml(p.id, i) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}
$('it-grid').addEventListener('click', e => { const c = e.target.closest('[data-cel]'); if (c && canItin) editarCelda(c.dataset.cel); });
function editarCelda(key) {
  const [pid, b] = key.split('|').map(Number), p = personal.find(x => x.id === pid), actual = itin.get(key) || {};
  abrirModal('<h3>' + esc(p.nombre) + '</h3><p class="mut">' + esc(fecha(itFecha)) + ' · ' + BLOQUES[b].lab + '</p><div class="chips">' +
    tareas.filter(t => t.activo).map(t => '<button type="button" class="chip' + (t.id === actual.tid ? ' sel' : '') + '" data-t="' + t.id + '" style="' + estiloC(t.color) + (esAlm(t) || normTxt(t.color) === '#ffffff' ? ';border-color:var(--line)' : '') + '">' + esc(t.nombre) + '</button>').join('') +
    '<button type="button" class="chip" data-t="" style="border-color:var(--line);background:var(--bg);color:var(--ink)">Vacío</button></div>' +
    '<form id="c-libre" class="stackf"><label for="c-txt">O escribe otra asignación</label><input type="text" id="c-txt" maxlength="60" placeholder="Ej.: Ordenar bodega 2" value="' + esc(actual.texto || '') + '">' +
    '<label class="chk"><input type="checkbox" id="c-guardar"> Guardar en la lista de asignaciones para usarla otros días o con otras personas</label>' +
    '<button class="btn" type="submit">Usar esta asignación</button></form>' +
    '<label class="chk"><input type="checkbox" id="c-fila"> Aplicar a todo el día de esta persona (sin tocar el almuerzo)</label>' +
    '<div class="acc"><button class="btn s" type="button" id="c-x">Cancelar</button></div>');
  $('c-x').onclick = cerrarModal;
  const bloquesDe = () => $('c-fila').checked ? BLOQUES.map((_, i) => i).filter(i => i === b || !(celInfo(itin.get(pid + '|' + i)) || {}).alm) : [b];
  const aplicar = async (val) => {
    const bls = bloquesDe(); cerrarModal();
    try { await guardarCeldas(bls.map(i => ({ pid, b: i, ...val }))); toast('✓ Asignación actualizada'); }
    catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); }
  };
  $('m-box').querySelectorAll('[data-t]').forEach(btn => btn.onclick = () => aplicar(btn.dataset.t ? { tid: Number(btn.dataset.t), texto: null } : { tid: null, texto: null }));
  $('c-libre').onsubmit = async ev => {
    ev.preventDefault();
    const txt = limpio($('c-txt').value);
    if (txt.length < 2) { toast('Escribe la asignación'); return; }
    const ex = tareas.find(t => normTxt(t.nombre) === normTxt(txt));
    if (ex) { if (!ex.activo) await sb.from('tareas').update({ activo: true }).eq('id', ex.id); ex.activo = true; return aplicar({ tid: ex.id, texto: null }); }
    if ($('c-guardar').checked) {
      const orden = Math.max(0, ...tareas.map(x => x.orden || 0)) + 1;
      const { data, error } = await sb.from('tareas').insert({ nombre: txt, color: '#e3e3e3', orden }).select('id,nombre,color,orden,activo').single();
      if (error) { toast('No se pudo guardar en la lista: ' + errTxt(error), 8000); return; }
      tareas.push({ ...data, id: +data.id }); return aplicar({ tid: +data.id, texto: null });
    }
    aplicar({ tid: null, texto: txt });
  };
}
async function guardarCeldas(cs) {
  const up = cs.filter(c => c.tid || c.texto).map(c => ({ fecha: itFecha, personal_id: c.pid, bloque: c.b, tarea_id: c.tid || null, texto: c.tid ? null : c.texto, actualizado: new Date().toISOString() }));
  if (up.length) { const { error } = await sb.from('itinerario').upsert(up, { onConflict: 'fecha,personal_id,bloque' }); if (error) throw error; }
  for (const c of cs.filter(c => !c.tid && !c.texto)) { const { error } = await sb.from('itinerario').delete().eq('fecha', itFecha).eq('personal_id', c.pid).eq('bloque', c.b); if (error) throw error; }
  cs.forEach(c => { const k = c.pid + '|' + c.b; if (c.tid || c.texto) itin.set(k, { tid: c.tid || null, texto: c.tid ? null : c.texto }); else itin.delete(k); });
  if (itFecha === hoyStr()) { itinHoy = new Map(itin); renderMiAsig(); }
  renderItin();
}
function irDia(fe) { itFecha = fe; itin = new Map(); renderItin(); cargarItin(); }
function moverDia(n) { const d = pd(itFecha); d.setDate(d.getDate() + n); irDia(dstr(d)); }
$('it-prev').addEventListener('click', () => moverDia(-1));
$('it-next').addEventListener('click', () => moverDia(1));
$('it-hoy').addEventListener('click', () => irDia(hoyStr()));
$('it-fecha').addEventListener('change', e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) irDia(e.target.value); });
$('it-copiar').addEventListener('click', async () => {
  try {
    const { data: prev, error } = await sb.from('itinerario').select('fecha').lt('fecha', itFecha).order('fecha', { ascending: false }).limit(1);
    if (error) throw error;
    if (!prev.length) { toast('No hay un día anterior con asignaciones'); return; }
    const pf = String(prev[0].fecha).slice(0, 10);
    if (!await confirmar('¿Copiar las asignaciones del ' + fecha(pf) + ' al ' + fecha(itFecha) + '?' + (itin.size ? ' Se reemplaza lo que ya hay en este día.' : ''), 'Copiar')) return;
    const { data, error: e2 } = await sb.from('itinerario').select('personal_id,bloque,tarea_id,texto').eq('fecha', pf);
    if (e2) throw e2;
    const rows = data.filter(x => x.tarea_id != null || x.texto).map(x => ({ fecha: itFecha, personal_id: +x.personal_id, bloque: +x.bloque, tarea_id: x.tarea_id != null ? +x.tarea_id : null, texto: x.texto || null }));
    const { error: e3 } = await sb.from('itinerario').delete().eq('fecha', itFecha); if (e3) throw e3;
    if (rows.length) { const { error: e4 } = await sb.from('itinerario').insert(rows); if (e4) throw e4; }
    itin = new Map(rows.map(x => [x.personal_id + '|' + x.bloque, { tid: x.tarea_id, texto: x.texto }]));
    if (itFecha === hoyStr()) { itinHoy = new Map(itin); renderMiAsig(); }
    renderItin(); toast('✓ Asignaciones copiadas');
  } catch (err) { console.error(err); toast('No se pudo copiar: ' + errTxt(err), 8000); }
});

/* Lista de asignaciones (catálogo) */
$('it-lista').addEventListener('click', gestionarLista);
function gestionarLista() {
  const list = tareas.filter(x => x.activo);
  abrirModal('<h3>Lista de asignaciones</h3><p class="mut">Cambia nombres o colores, quita asignaciones o agrega nuevas.</p><div id="g-list">' +
    list.map(x => '<div class="mrow" data-id="' + x.id + '"><input type="text" value="' + esc(x.nombre) + '" maxlength="60" aria-label="Nombre"><input type="color" value="' + colorOk(x.color) + '" aria-label="Color"><button class="del" type="button" data-quitar="' + x.id + '">Quitar</button></div>').join('') +
    '</div><div class="mrow"><input type="text" id="g-nuevo" maxlength="60" placeholder="Nueva asignación"><input type="color" id="g-col" value="#86aee6" aria-label="Color"><button class="btn" type="button" id="g-add" style="min-height:44px;padding:8px 14px">Agregar</button></div>' +
    '<div class="acc"><button class="btn" type="button" id="g-ok">Guardar cambios</button><button class="btn s" type="button" id="g-x">Cerrar</button></div>');
  $('g-x').onclick = cerrarModal;
  $('g-add').onclick = async () => {
    const n = limpio($('g-nuevo').value);
    if (n.length < 2) { toast('Escribe un nombre'); return; }
    const ex = tareas.find(x => normTxt(x.nombre) === normTxt(n)), orden = Math.max(0, ...tareas.map(x => x.orden || 0)) + 1;
    const { error } = ex ? await sb.from('tareas').update({ activo: true, color: $('g-col').value }).eq('id', ex.id) : await sb.from('tareas').insert({ nombre: n, color: $('g-col').value, orden });
    if (error) { toast('No se pudo agregar: ' + errTxt(error), 8000); return; }
    await recargarTareas(); gestionarLista(); toast('✓ Agregada');
  };
  $('m-box').querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
    const x = tareas.find(y => y.id === Number(b.dataset.quitar));
    if (await confirmar('¿Quitar "' + x.nombre + '" de la lista? Los días anteriores no cambian.', 'Quitar')) {
      const { error } = await sb.from('tareas').update({ activo: false }).eq('id', x.id);
      if (error) { toast('No se pudo quitar: ' + errTxt(error), 8000); return; }
      await recargarTareas();
    }
    gestionarLista();
  });
  $('g-ok').onclick = async () => {
    const cambios = [...$('g-list').querySelectorAll('.mrow')].map(r => { const x = tareas.find(y => y.id === Number(r.dataset.id)), ins = r.querySelectorAll('input'); return { x, nombre: limpio(ins[0].value), color: ins[1].value }; })
      .filter(c => c.x && c.nombre.length >= 2 && (c.nombre !== c.x.nombre || c.color.toLowerCase() !== colorOk(c.x.color).toLowerCase()));
    try {
      for (const c of cambios) { const { error } = await sb.from('tareas').update({ nombre: c.nombre, color: c.color }).eq('id', c.x.id); if (error) throw error; }
      await recargarTareas(); cerrarModal(); toast(cambios.length ? '✓ Cambios guardados' : 'Sin cambios');
    } catch (err) { toast('No se pudo guardar: ' + errTxt(err), 8000); }
  };
}
async function recargarTareas() { tareas = (await traer('tareas', 'id,nombre,color,orden,activo', 'orden', true)).map(x => ({ ...x, id: +x.id })); renderItin(); renderMiAsig(); }

/* ---------- Calendario ---------- */
function renderCal() {
  if (!me || !rol) return;
  const [y, m] = calMes.split('-').map(Number);
  $('cal-mes').textContent = mesNom(calMes);
  const primero = new Date(y, m - 1, 1), dias = new Date(y, m, 0).getDate(), off = (primero.getDay() + 6) % 7, hoy = hoyStr();
  const ini = calMes + '-01', fin = calMes + '-' + pad(dias), evs = eventosRango(ini, fin);
  let h = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => '<div class="cw">' + d + '</div>').join('') + '<div class="cd vacio-d"></div>'.repeat(off);
  for (let d = 1; d <= dias; d++) {
    const fe = calMes + '-' + pad(d), es = evs.filter(x => x.fecha === fe), fer = es.some(x => x.tipo === 'Feriado'), dom = (off + d - 1) % 7 === 6;
    h += '<button type="button" class="cd' + (fer ? ' fer' : '') + (dom ? ' dom' : '') + (fe === hoy ? ' hoy' : '') + '" data-dia="' + fe + '" aria-label="' + esc(fechaLarga(fe)) + '"><span>' + d + '</span><i>' + es.slice(0, 3).map(x => '<em style="background:' + colTipo(x.tipo) + '"></em>').join('') + '</i></button>';
  }
  $('cal-grid').innerHTML = h;
  $('cal-ayuda').textContent = canItin ? 'Toca un día para ver sus fechas o agregar una nueva.' : 'Toca un día para ver sus fechas.';
  $('cal-lista').innerHTML = listaEventos(evs, canItin);
}
$('cal-prev').addEventListener('click', () => { const [y, m] = calMes.split('-').map(Number); const d = new Date(y, m - 2, 1); calMes = d.getFullYear() + '-' + pad(d.getMonth() + 1); renderCal(); animar('cal-grid', 900); });
$('cal-next').addEventListener('click', () => { const [y, m] = calMes.split('-').map(Number); const d = new Date(y, m, 1); calMes = d.getFullYear() + '-' + pad(d.getMonth() + 1); renderCal(); animar('cal-grid', 900); });
$('cal-grid').addEventListener('click', e => { const b = e.target.closest('[data-dia]'); if (b) abrirDiaCal(b.dataset.dia); });
function abrirDiaCal(fe) {
  const evs = eventosRango(fe, fe);
  abrirModal('<h3>' + esc(fechaLarga(fe)) + ' ' + fe.slice(0, 4) + '</h3>' + listaEventos(evs, canItin) +
    (canItin ? '<form id="fcal" class="stackf"><h4>Agregar fecha</h4><label for="fc-tipo">Tipo</label><select id="fc-tipo">' + TIPOS_FECHA.map(t => '<option>' + esc(t.id) + '</option>').join('') + '</select>' +
      '<label for="fc-tit">Título</label><input type="text" id="fc-tit" maxlength="80" required placeholder="Ej.: Visita de auditoría SAG">' +
      '<label for="fc-not">Notas (opcional)</label><input type="text" id="fc-not" maxlength="200">' +
      '<div class="acc"><button class="btn" type="submit">Agregar</button><button class="btn s" type="button" id="fc-x">Cerrar</button></div></form>' : '<div class="acc"><button class="btn s" type="button" id="fc-x">Cerrar</button></div>'));
  $('fc-x').onclick = cerrarModal;
  if (canItin) $('fcal').onsubmit = async ev => {
    ev.preventDefault();
    const tit = limpio($('fc-tit').value); if (!tit) { toast('Escribe un título'); return; }
    const { data, error } = await sb.from('fechas').insert({ fecha: fe, tipo: $('fc-tipo').value, titulo: tit, notas: limpio($('fc-not').value) || null }).select('id,fecha,tipo,titulo,notas').single();
    if (error) { toast('No se pudo guardar: ' + errTxt(error), 8000); return; }
    fechas.push({ ...data, id: +data.id, fecha: String(data.fecha).slice(0, 10) }); render(); abrirDiaCal(fe); toast('✓ Fecha agregada');
  };
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-fdel]'); if (!b) return;
  const x = fechas.find(y => y.id === Number(b.dataset.fdel)); if (!x) return;
  if (!await confirmar('¿Borrar "' + x.titulo + '" del ' + fechaLarga(x.fecha) + '?', 'Borrar')) return;
  const { error } = await sb.from('fechas').delete().eq('id', x.id);
  if (error) { toast('No se pudo borrar: ' + errTxt(error), 8000); return; }
  fechas = fechas.filter(y => y !== x); render(); toast('Fecha borrada');
});

/* =============================================================
   HISTORIAL
   ============================================================= */
document.querySelectorAll('#h-tabs .tab').forEach(t => t.addEventListener('click', () => {
  histTab = t.dataset.t; document.querySelectorAll('#h-tabs .tab').forEach(x => x.classList.toggle('on', x === t)); renderHist();
}));
$('h-mes').addEventListener('change', renderHist);
function resumenPedidos() {
  const g = new Map();
  ordenes.forEach(o => g.set('o' + o.id, { key: 'o' + o.id, maquina: o.maquina, pedido: o.pedido, tipo_papel: o.tipo_papel, medida: o.medida, ini: o.iniciado, fin: o.terminado, list: [] }));
  visP().forEach(p => {
    const k = p.orden_id != null && g.has('o' + p.orden_id) ? 'o' + p.orden_id : 'p' + p.maquina + '|' + (p.pedido || 'Sin pedido');
    if (!g.has(k)) g.set(k, { key: k, maquina: p.maquina, pedido: p.pedido || 'Sin pedido', tipo_papel: p.tipo_papel, medida: p.medida, ini: p.creado, fin: null, list: [] });
    g.get(k).list.push(p);
  });
  return [...g.values()].filter(x => x.list.length || !x.fin).map(x => ({ ...x, r: resumenP(x.list)[x.maquina] || { pal: 0, uni: 0, inc: 0, sueltas: 0 } })).sort((a, b) => a.ini < b.ini ? 1 : -1);
}
function renderHist() {
  const dias = porDia(), sel = $('h-mes'), cur = sel.value;
  const meses = [...new Set([...dias.map(d => d.fecha.slice(0, 7)), ...ordenes.map(o => dstr(new Date(o.iniciado)).slice(0, 7))])].sort().reverse();
  sel.innerHTML = '<option value="">Todos</option>' + meses.map(m => '<option value="' + esc(m) + '">' + esc(mesNom(m)) + '</option>').join('');
  sel.value = meses.includes(cur) ? cur : '';
  const mk = sel.value, enMes = fe => !mk || fe.startsWith(mk);
  if (histTab === 'pallets') {
    $('h-ayuda').textContent = 'Toca un día para ver cada pallet.';
    const rows = dias.filter(d => enMes(d.fecha) && MAQUINAS.some(m => d.p[m.id].uni));
    if (!rows.length) { $('hist').innerHTML = '<p class="vacio">Aún no hay pallets registrados.</p>'; return; }
    const H = ['Fecha', ...MAQUINAS.flatMap(m => [m.nombre + ' pallets', m.nombre + ' ' + m.unidad])];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(d => '<tr class="cl" tabindex="0" data-dia="' + esc(d.fecha) + '"><td data-l="Fecha">' + esc(fecha(d.fecha)) + (feriadoDe(d.fecha) ? ' <span class="tag fer">feriado</span>' : '') + '</td>' +
        MAQUINAS.map(m => { const x = d.p[m.id]; return '<td data-l="' + esc(m.nombre) + ' pallets" class="num">' + x.pal + (x.inc ? ' + ' + x.inc + ' inc.' : '') + '</td><td data-l="' + esc(m.nombre + ' ' + m.unidad) + '" class="num"><b>' + f(x.uni) + '</b></td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
  } else if (histTab === 'pedidos') {
    $('h-ayuda').textContent = isDir ? 'Pedidos más recientes primero. Toca un pedido para corregirlo.' : 'Totales de tus pallets en cada pedido.';
    const rows = resumenPedidos().filter(x => enMes(dstr(new Date(x.ini))));
    if (!rows.length) { $('hist').innerHTML = '<p class="vacio">Aún no hay pedidos.</p>'; return; }
    const H = ['Pedido', 'Máquina', 'Tipo de papel', 'Medida', 'Inicio', 'Estado', 'Pallets', 'Total'];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(x => { const m = maq(x.maquina); return '<tr' + (isDir ? ' class="cl" tabindex="0" data-pedido="' + esc(x.key) + '"' : '') + '><td data-l="Pedido"><b>' + esc(x.pedido) + '</b></td><td data-l="Máquina">' + esc(m.nombre) + '</td><td data-l="Tipo de papel">' + esc(x.tipo_papel || '—') + '</td><td data-l="Medida">' + esc(x.medida || '—') + '</td><td data-l="Inicio">' + esc(fecha(dstr(new Date(x.ini)))) + '</td><td data-l="Estado">' + (x.fin ? 'Terminado' : '<span class="tag M">en curso</span>') + '</td><td data-l="Pallets" class="num">' + x.r.pal + (x.r.inc ? ' + ' + x.r.inc + ' inc.' : '') + '</td><td data-l="Total" class="num"><b>' + f(x.r.uni) + ' ' + esc(m.unidad) + '</b></td></tr>'; }).join('') + '</tbody></table>';
  } else {
    $('h-ayuda').textContent = 'Toca uno de tus registros para editarlo.';
    const rs = visR().filter(r => enMes(r.fecha)).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0);
    if (!rs.length) { $('hist').innerHTML = '<p class="vacio">Aún no hay registros de papel recuperado.</p>'; return; }
    const H = ['Fecha', 'Registrado por', 'Cajas B', 'Cajas C', 'Cajas D', 'Papel recuperado m²'];
    $('hist').innerHTML = '<table class="stack"><thead><tr>' + H.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rs.map(r => '<tr' + (r.user_id === me.id ? ' class="cl" tabindex="0" data-edit="' + esc(r.fecha) + '"' : '') + '><td data-l="Fecha">' + esc(fecha(r.fecha)) + '</td><td data-l="Registrado por">' + esc(nombreDe(r)) + '</td>' +
        '<td data-l="Cajas B" class="num">' + f(r.b) + '</td><td data-l="Cajas C" class="num">' + f(r.c) + '</td><td data-l="Cajas D" class="num">' + f(r.d) + '</td><td data-l="Papel recuperado m²" class="num"><b>' + f(m2(r)) + '</b></td></tr>').join('') + '</tbody></table>';
  }
}
/* ---------- Despachos (director y supervisor) ---------- */
document.addEventListener('click', e => { if (e.target.closest('#btn-desp')) formDespacho(); if (e.target.closest('#btn-exp-p')) exportarPedidos(); if (e.target.closest('#btn-exp-pa')) exportarPallets(); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-borrar-desp]'); if (!b) return;
  const id = +b.dataset.borrarDesp, d = despachos.find(x => x.id === id); if (!d) return;
  const o = ordenes.find(z => z.id === d.orden_id);
  if (!await confirmar('¿Borrar el despacho' + (o ? ' del pedido ' + o.pedido : '') + '? No se puede deshacer.', 'Borrar')) return;
  const { error } = await sb.from('despachos').delete().eq('id', id);
  if (error) { toast('No se pudo borrar: ' + errTxt(error), 8000); return; }
  auditar('despachos', id, 'borrar', { pedido: o ? o.pedido : null });
  toast('✓ Despacho borrado'); cargar(true);
});
function formDespacho() {
  if (!ordenes.length) { toast('Aún no hay pedidos para despachar'); return; }
  const lin = [{ modo: 'pallet', pallet_id: '', unidades: '' }];
  const opts = ordenes.map(o => '<option value="' + o.id + '">' + esc(o.pedido + ' · ' + maq(o.maquina).nombre + (o.codigo_producto ? ' · ' + o.codigo_producto : '')) + '</option>').join('');
  abrirModal('<h3>Registrar despacho</h3><form id="fdes" class="stackf">' +
    '<label for="d-ord">Pedido</label><select id="d-ord">' + opts + '</select>' +
    '<label for="d-dest">Destino (a dónde va)</label><input type="text" id="d-dest" maxlength="60" autocomplete="off" placeholder="Ej.: cliente o bodega">' +
    '<label for="d-cam">Camión o guía (opcional)</label><input type="text" id="d-cam" maxlength="60" autocomplete="off">' +
    '<div id="d-lineas"></div><button class="btn s" type="button" id="d-add">+ Agregar línea</button>' +
    '<div class="acc"><button class="btn" type="submit">Guardar despacho</button><button class="btn s" type="button" id="d-x">Cancelar</button></div></form>');
  $('d-x').onclick = cerrarModal;
  const ordSel = () => ordenes.find(o => o.id === +$('d-ord').value);
  const disponibles = oid => {
    const usados = new Set(lineas.filter(l => l.pallet_id != null).map(l => l.pallet_id));
    return pallets.filter(p => p.orden_id === oid && !usados.has(p.id));
  };
  function dibujar() {
    const oid = +$('d-ord').value, o = ordSel();
    $('d-lineas').innerHTML = lin.map((l, i) => {
      const cuerpo = l.modo === 'pallet'
        ? '<select data-i="' + i + '" data-k="pallet_id">' + '<option value="">Elige un pallet</option>' + disponibles(oid).map(p => '<option value="' + p.id + '"' + (String(l.pallet_id) === String(p.id) ? ' selected' : '') + '>' + esc(fecha(p.fecha)) + ' · ' + f(p.unidades) + ' ' + esc(maq(p.maquina).unidad) + (p.completo ? '' : ' (incompleto)') + '</option>').join('') + '</select>'
        : '<input type="number" min="1" step="1" inputmode="numeric" placeholder="Cantidad" data-i="' + i + '" data-k="unidades" value="' + esc(l.unidades) + '">';
      return '<div class="dlinea"><select data-i="' + i + '" data-k="modo"><option value="pallet"' + (l.modo === 'pallet' ? ' selected' : '') + '>Por pallet</option><option value="cantidad"' + (l.modo === 'cantidad' ? ' selected' : '') + '>Por cantidad</option></select>' + cuerpo + '</div>';
    }).join('');
  }
  $('m-box').onchange = ev => {
    const t = ev.target, i = +t.dataset.i, k = t.dataset.k;
    if (k === 'modo') { lin[i].modo = t.value; lin[i].pallet_id = ''; lin[i].unidades = ''; }
    else if (k === 'pallet_id') lin[i].pallet_id = t.value;
    else if (k === 'unidades') lin[i].unidades = t.value;
    dibujar();
  };
  $('d-ord').onchange = () => { lin.forEach(l => { l.pallet_id = ''; }); dibujar(); };
  $('d-add').onclick = () => { lin.push({ modo: 'pallet', pallet_id: '', unidades: '' }); dibujar(); };
  dibujar();
  $('fdes').onsubmit = async ev => {
    ev.preventDefault();
    const o = ordSel(), oid = o.id, cam = limpio($('d-cam').value) || null, dest = limpio($('d-dest').value) || o.cliente || 'Stock', esM = o.maquina === 'M';
    const filas = [];
    for (const l of lin) {
      if (l.modo === 'pallet') {
        const p = pallets.find(x => String(x.id) === String(l.pallet_id));
        if (!p) { toast('Elige el pallet de cada línea'); return; }
        filas.push({ maquina: o.maquina, modo: 'pallet', pallet_id: p.id, unidades: p.unidades });
      } else {
        const n = Math.floor(num(l.unidades));
        if (!n || n <= 0) { toast('Escribe la cantidad de cada línea'); return; }
        filas.push({ maquina: o.maquina, modo: 'cantidad', pallet_id: null, unidades: n });
      }
    }
    if (!filas.length) { toast('Agrega al menos una línea'); return; }
    filas.forEach(x => { x.m2 = Math.round(x.unidades * (o.m2_unidad || 0) * (esM ? 1 : (o.und_caja || 1)) * 100) / 100; x.orden_id = oid; });
    try {
      const { data, error } = await sb.from('despachos').insert({ orden_id: oid, cliente: dest, camion: cam }).select('id').single();
      if (error) throw error;
      const { error: e2 } = await sb.from('despacho_lineas').insert(filas.map(x => ({ ...x, despacho_id: data.id })));
      if (e2) throw e2;
      auditar('despachos', data.id, 'crear', { pedido: o.pedido, lineas: filas.length });
      cerrarModal(); toast('✓ Despacho guardado'); cargar(true);
    } catch (err) {
      console.error(err);
      toast('No se pudo guardar el despacho: ' + errTxt(err), 8000);
    }
  };
}
/* ---------- Editor de pedido (solo director) ---------- */
function abrirEditarPedido(key) {
  const oid = key.startsWith('o') ? +key.slice(1) : null, o = oid != null ? ordenes.find(z => z.id === oid) : null;
  if (!o) { const x = resumenPedidos().find(r => r.key === key); abrirModal('<h3>' + esc(x ? maq(x.maquina).nombre : 'Pedido') + '</h3><p class="mut">Estos pallets no están ligados a un pedido guardado. Corrígelos desde el detalle del día.</p><div class="acc"><button class="btn s" type="button" id="pe-x">Cerrar</button></div>'); $('pe-x').onclick = cerrarModal; return; }
  const m = maq(o.maquina), cap = m.capacidad;
  const list = pallets.filter(p => p.orden_id === oid).sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  const borrados = new Set();
  const filas = list.map(p => '<div class="pe-f" data-pid="' + p.id + '"><span class="num">' + esc(fecha(p.fecha)) + '</span><input type="number" min="1" step="1" inputmode="numeric" value="' + p.unidades + '" data-u="' + p.id + '" aria-label="Unidades"><span class="mut">' + esc(m.unidad) + '</span><button class="del" type="button" data-pdel="' + p.id + '" aria-label="Quitar pallet">' + ico('trash') + '</button></div>').join('') || '<p class="mut">Este pedido no tiene pallets todavía.</p>';
  abrirModal('<h3>Pedido ' + esc(o.pedido) + ' · ' + esc(m.nombre) + '</h3><form id="fpe" class="stackf">' +
    '<label for="pe-p">Código del pedido</label><input id="pe-p" value="' + esc(o.pedido) + '" maxlength="40" autocomplete="off">' +
    '<label for="pe-t">Tipo de papel</label><input id="pe-t" value="' + esc(o.tipo_papel || '') + '" maxlength="60" autocomplete="off">' +
    '<label for="pe-m">Medida</label><input id="pe-m" value="' + esc(o.medida || '') + '" maxlength="40" autocomplete="off">' +
    '<label for="pe-cod">Código del producto</label><input id="pe-cod" value="' + esc(o.codigo_producto || '') + '" maxlength="40" autocomplete="off">' +
    '<label for="pe-cli">Cliente</label><input id="pe-cli" value="' + esc(o.cliente || 'Stock') + '" maxlength="60" autocomplete="off">' +
    '<label for="pe-m2">m² por rollo</label><input id="pe-m2" type="number" min="0" step="0.01" inputmode="decimal" value="' + (o.m2_unidad || '') + '">' +
    '<label for="pe-und">Rollos por caja</label><input id="pe-und" type="number" min="0" step="1" inputmode="numeric" value="' + (o.und_caja || '') + '">' +
    '<h4>Pallets del pedido</h4><p class="mut">Cambia la cantidad o quita un pallet. Pallet completo = ' + cap + ' ' + esc(m.unidad) + '.</p>' + filas +
    '<h4>Agregar pallet</h4><div class="pe-f"><input type="date" id="pe-fa" value="' + hoyStr() + '" aria-label="Fecha del pallet"><input type="number" id="pe-ua" min="1" step="1" inputmode="numeric" value="' + cap + '" aria-label="Unidades nuevas"><span class="mut">' + esc(m.unidad) + '</span></div>' +
    '<div class="acc"><button class="btn" type="submit">Guardar cambios</button><button class="btn s" type="button" id="pe-x">Cancelar</button></div></form>');
  $('pe-x').onclick = cerrarModal;
  $('m-box').onclick = ev => { const b = ev.target.closest('[data-pdel]'); if (!b) return; borrados.add(+b.dataset.pdel); b.closest('.pe-f').style.display = 'none'; };
  $('fpe').onsubmit = async ev => {
    ev.preventDefault();
    const ped = limpio($('pe-p').value), tip = limpio($('pe-t').value) || null, med = limpio($('pe-m').value) || null;
    if (!ped) { toast('Escribe el código del pedido'); return; }
    const meta = {};
    if (ped !== o.pedido) meta.pedido = ped;
    if (tip !== (o.tipo_papel || null)) meta.tipo_papel = tip;
    if (med !== (o.medida || null)) meta.medida = med;
    const cod = limpio($('pe-cod').value) || null, cli = limpio($('pe-cli').value) || 'Stock', m2 = num($('pe-m2').value) || null, und = num($('pe-und').value) || null;
    if (cod !== (o.codigo_producto || null)) meta.codigo_producto = cod;
    if (cli !== (o.cliente || 'Stock')) meta.cliente = cli;
    if (m2 !== (o.m2_unidad || null)) meta.m2_unidad = m2;
    if (und !== (o.und_caja || null)) meta.und_caja = und;
    const cambios = list.filter(p => !borrados.has(p.id)).map(p => ({ p, u: Math.floor(num(document.querySelector('[data-u="' + p.id + '"]').value)) }));
    if (cambios.some(c => c.u < 1)) { toast('Las cantidades deben ser mayores que cero'); return; }
    const nuevo = Math.floor(num($('pe-ua').value)), nFecha = $('pe-fa').value;
    try {
      if (Object.keys(meta).length) {
        const { error } = await sb.from('ordenes').update(meta).eq('id', oid); if (error) throw error;
        const { error: e2 } = await sb.from('pallets').update({ pedido: ped, tipo_papel: tip, medida: med }).eq('orden_id', oid); if (e2) throw e2;
      }
      for (const c of cambios.filter(c => c.u !== c.p.unidades)) {
        const { error } = await sb.from('pallets').update({ unidades: c.u, completo: c.u >= cap }).eq('id', c.p.id); if (error) throw error;
      }
      for (const id of borrados) { const { error } = await sb.from('pallets').delete().eq('id', id); if (error) throw error; }
      if (nuevo > 0) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(nFecha)) throw new Error('Elige la fecha del pallet nuevo');
        const { error } = await sb.from('pallets').insert({ user_id: me.id, autor_email: me.email, autor_nombre: me.nombre || null, maquina: o.maquina, unidades: nuevo, completo: nuevo >= cap, fecha: nFecha, orden_id: oid, pedido: ped, tipo_papel: tip, medida: med });
        if (error) throw error;
      }
      await cargar(true); cerrarModal(); toast('✓ Pedido actualizado');
    } catch (err) { console.error(err); toast('No se pudo guardar: ' + errTxt(err), 8000); cargar(true); }
  };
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
  if (ed) { $('f-fecha').value = ed.dataset.edit; location.hash = 'papel'; }
  const pd = e.target.closest('[data-pedido]'); if (pd && isDir) abrirEditarPedido(pd.dataset.pedido);
});
$('hist').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.click(); });

/* ---------- Gráfico de líneas ---------- */
const GSERIES = [
  ...MAQUINAS.map(m => ({ id: m.id, nom: m.nombre, uni: m.unidad, col: m.col, val: d => d.p[m.id].uni })),
  { id: 'rec', nom: 'Papel recuperado', uni: 'm²', col: 'var(--c)', val: d => d.rec }
];
$('g-serie').innerHTML = '<option value="todas">Todas juntas</option>' + GSERIES.map(g => '<option value="' + g.id + '">' + esc(g.nom + ' (' + g.uni + ')') + '</option>').join('');
$('g-serie').addEventListener('change', () => { renderGraf(); animar('graf', 1600); });
document.querySelectorAll('#g-per .tab').forEach(t => t.addEventListener('click', () => {
  gPer = t.dataset.p; document.querySelectorAll('#g-per .tab').forEach(x => x.classList.toggle('on', x === t)); renderGraf(); animar('graf', 1600);
}));
function periodos() {
  const hoy = new Date(), out = [];
  if (gPer === 'dia') { for (let i = 29; i >= 0; i--) { const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i), k = dstr(d), fer = feriadoDe(k); out.push({ k, lab: pad(d.getDate()) + '/' + pad(d.getMonth() + 1), largo: fecha(k) + (fer ? ' (feriado: ' + fer.nombre + ')' : ''), fer: !!fer }); } }
  else if (gPer === 'mes') { for (let i = 11; i >= 0; i--) { const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1), k = d.getFullYear() + '-' + pad(d.getMonth() + 1); out.push({ k, lab: d.toLocaleDateString('es-CL', { month: 'short' }).replace('.', '').slice(0, 3), largo: mesNom(k) }); } }
  else { const ys = [...registros, ...pallets].map(x => +x.fecha.slice(0, 4)).filter(Boolean); const y0 = Math.min(hoy.getFullYear(), ...ys); for (let y = y0; y <= hoy.getFullYear(); y++) out.push({ k: String(y), lab: String(y), largo: 'Año ' + y }); }
  return out;
}
const kPer = fe => gPer === 'dia' ? fe : gPer === 'mes' ? fe.slice(0, 7) : fe.slice(0, 4);
let gData = [];
function linea(serie, pers, sumas, alto, W) {
  const vals = pers.map(p => sumas.get(p.k) ? serie.val(sumas.get(p.k)) : 0), mx = Math.max(1, ...vals);
  const top = Math.pow(10, Math.floor(Math.log10(mx))), nice = Math.ceil(mx / top) * top;
  const L = 44, R = 10, T = 14, B = 24, w = Math.max(240, W), h = alto, iw = w - L - R, ih = h - T - B, n = pers.length;
  const X = i => L + (n === 1 ? iw / 2 : i * iw / (n - 1)), Y = v => T + ih - v / nice * ih;
  let s = '<svg class="lsvg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(serie.nom) + '">';
  pers.forEach((p, i) => { if (p.fer) { const bw = Math.max(4, iw / Math.max(1, n - 1)); s += '<rect x="' + (X(i) - bw / 2) + '" y="' + T + '" width="' + bw + '" height="' + ih + '" fill="var(--red)" opacity=".12"/>'; } });
  [0, .5, 1].forEach(t => { const v = nice * t, y = Y(v); s += '<line x1="' + L + '" x2="' + (w - R) + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="ax">' + esc(f(v)) + '</text>'; });
  const pts = vals.map((v, i) => X(i) + ',' + Y(v)).join(' ');
  s += '<polygon points="' + L + ',' + Y(0) + ' ' + pts + ' ' + X(n - 1) + ',' + Y(0) + '" fill="' + serie.col + '" opacity=".12"/>';
  s += '<polyline pathLength="1" points="' + pts + '" fill="none" stroke="' + serie.col + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
  const paso = n > 12 ? 5 : 1;
  pers.forEach((p, i) => {
    if (vals[i] || n <= 12) s += '<circle cx="' + X(i) + '" cy="' + Y(vals[i]) + '" r="' + (n > 12 ? 3 : 4) + '" fill="' + serie.col + '"/>';
    if (i % paso === (n - 1) % paso) s += '<text x="' + X(i) + '" y="' + (h - 6) + '" text-anchor="' + (i === n - 1 && n > 1 ? 'end' : i === 0 && n > 1 ? 'start' : 'middle') + '" class="ax">' + esc(p.lab) + '</text>';
  });
  const idx = gData.length; gData.push({ serie, pers, vals, X, L, R, w });
  s += '<rect x="' + L + '" y="0" width="' + iw + '" height="' + h + '" fill="transparent" data-g="' + idx + '" class="hit"/></svg>';
  return s + '<p class="gt">Total: <b class="num">' + f(vals.reduce((a, b) => a + b, 0)) + '</b> ' + esc(serie.uni) + (gPer === 'dia' && pers.some(p => p.fer) ? ' · <span class="fer-k"></span> feriado' : '') + '</p>';
}
function renderStock() {
  if (!canItin) return;
  const filas = ordenes.map(o => ({ o, st: stockOrden(o.id) }));
  const tarjetas = filas.map(x => {
    const o = x.o, ps = pallets.filter(p => p.orden_id === o.id);
    const palDesp = new Set(lineas.filter(l => l.orden_id === o.id && l.modo === 'pallet' && l.pallet_id != null).map(l => l.pallet_id));
    const despPal = ps.filter(p => palDesp.has(p.id)).length, actuales = ps.length - despPal;
    const detPal = ps.map(p => {
      const v = o.maquina === 'C2' ? valeDeOrdenDia(o.id, p.fecha) : valeDePallet(p.id);
      return '<div>' + esc(fecha(p.fecha)) + ' · ' + f(p.unidades) + ' ' + esc(maq(p.maquina).unidad) + ' · ' + (palDesp.has(p.id) ? 'Despachado' : 'En bodega') + ' · ' + (v ? 'Vale N° ' + numVale(v) : 'Vale pendiente') + '</div>';
    }).join('') || '<div>Sin pallets registrados.</div>';
    const detDesp = lineas.filter(l => l.orden_id === o.id).map(l => { const d = despachos.find(z => z.id === l.despacho_id); return '<div>Despacho ' + esc(d ? fecha(d.fecha) : '') + ' · ' + esc(d && d.cliente ? d.cliente : '—') + ' · ' + f(l.unidades) + ' ' + esc(maq(l.maquina).unidad) + ' · ' + f(Math.round(l.m2 * 100) / 100) + ' m²</div>'; }).join('');
    return '<details class="pcard"><summary><span class="pt"><b>Pedido ' + esc(o.pedido) + '</b><small>' + esc(maq(o.maquina).nombre) + (o.codigo_producto ? ' · ' + esc(o.codigo_producto) : '') + '</small></span><span class="pc">Pallets actuales: <b>' + actuales + '</b><br>Despachados: <b>' + despPal + '</b></span></summary>' +
      '<div class="pd"><b>Pallets</b>' + detPal + '<b>Despachos</b>' + (detDesp || '<div>Sin despachos.</div>') + '<div class="mut">En bodega: ' + f(x.st.queda) + ' ' + esc(maq(o.maquina).unidad) + ' · Despachado: ' + f(x.st.sal) + '</div></div></details>';
  }).join('');
  $('stock-box').innerHTML = cierreHoy() + alertasPedidos() +
    '<div class="acc"><button class="btn" type="button" id="btn-desp">Registrar despacho</button>' + (isDir ? '<button class="btn s" type="button" id="btn-exp-p">Exportar pedidos</button><button class="btn s" type="button" id="btn-exp-pa">Exportar pallets</button>' : '') + '</div>' +
    '<h3 class="mut">Stock por pedido</h3>' + (filas.length ? tarjetas : '<p class="vacio">Aún no hay pedidos.</p>') +
    (despachos.length ? '<h3 class="mut">Despachos recientes</h3><table class="stack"><thead><tr><th>Fecha</th><th>Pedido</th><th>Destino</th><th>Camión o guía</th><th>Líneas</th><th></th></tr></thead><tbody>' +
      [...despachos].sort((a, b) => String(b.creado).localeCompare(String(a.creado))).slice(0, 30).map(d => { const o = ordenes.find(z => z.id === d.orden_id), ls = lineas.filter(l => l.despacho_id === d.id), uni = ls.reduce((t, l) => t + l.unidades, 0);
        return '<tr><td data-l="Fecha">' + esc(fecha(d.fecha)) + '</td><td data-l="Pedido">' + esc(o ? o.pedido : '—') + '</td><td data-l="Destino">' + esc(d.cliente || '—') + '</td><td data-l="Camión o guía">' + esc(d.camion || '—') + '</td><td data-l="Líneas" class="num">' + ls.length + ' · ' + f(uni) + '</td><td><button class="btn s" type="button" data-borrar-desp="' + d.id + '">Borrar</button></td></tr>'; }).join('') + '</tbody></table>' : '') +
    (isDir && auditoriaRows.length ? '<h3 class="mut">Registro de cambios</h3><table class="stack"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Acción</th></tr></thead><tbody>' +
      auditoriaRows.slice(0, 60).map(a => '<tr><td data-l="Cuándo">' + esc(new Date(a.creado).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })) + '</td><td data-l="Quién">' + esc(a.email || '—') + '</td><td data-l="Qué">' + esc(a.tabla + (a.registro ? ' #' + a.registro : '')) + '</td><td data-l="Acción">' + esc(a.accion) + '</td></tr>').join('') + '</tbody></table>' : '');
}
function renderGraf() {
  if (!me || !rol) return;
  const pers = periodos(), sumas = new Map();
  porDia().forEach(d => {
    const k = kPer(d.fecha); let o = sumas.get(k);
    if (!o) { o = { rec: 0, p: resumenP([]) }; sumas.set(k, o); }
    o.rec += d.rec; MAQUINAS.forEach(m => { o.p[m.id].uni += d.p[m.id].uni; o.p[m.id].pal += d.p[m.id].pal; });
  });
  const sel = $('g-serie').value, lista = sel === 'todas' ? GSERIES : GSERIES.filter(g => g.id === sel);
  const W = $('graf').clientWidth || 340; gData = [];
  $('graf').innerHTML = lista.map(g => (sel === 'todas' ? '<h4 class="gh"><span class="dot" style="background:' + g.col + '"></span>' + esc(g.nom + ' (' + g.uni + ')') + '</h4>' : '') + linea(g, pers, sumas, sel === 'todas' ? 150 : 240, W)).join('');
  $('g-tip').textContent = 'Toca el gráfico para ver el valor de cada punto.' + (isDir ? ' Muestra: ' + (ver ? nombreId(ver) : 'todo el equipo') + '.' : '');
}
function tipGraf(e) {
  const r = e.target.closest('.hit'); if (!r) return;
  const g = gData[+r.dataset.g], svg = r.ownerSVGElement, bb = svg.getBoundingClientRect(), x = (e.clientX - bb.left) * (g.w / bb.width);
  let best = 0, dist = 1e9; g.pers.forEach((p, i) => { const dd = Math.abs(g.X(i) - x); if (dd < dist) { dist = dd; best = i; } });
  $('g-tip').textContent = g.serie.nom + ' · ' + g.pers[best].largo + ': ' + f(g.vals[best]) + ' ' + g.serie.uni;
}
$('graf').addEventListener('click', tipGraf); $('graf').addEventListener('mousemove', tipGraf);
let gW = 0; new ResizeObserver(() => { const w = $('graf').clientWidth; if (w && Math.abs(w - gW) > 8) { gW = w; renderGraf(); } }).observe($('graf'));

/* =============================================================
   ESTADÍSTICAS
   ============================================================= */
function agrupar(dias, keyFn) {
  const g = new Map();
  dias.forEach(d => {
    const k = keyFn(d.fecha);
    const o = g.get(k) || { k, dias: 0, rec: 0, u: Object.fromEntries(MAQUINAS.map(m => [m.id, 0])) };
    o.dias++; o.rec += d.rec; MAQUINAS.forEach(m => { o.u[m.id] += d.p[m.id].uni; });
    g.set(k, o);
  });
  return [...g.values()].sort((a, b) => a.k < b.k ? 1 : -1);
}
function tablaGrupos(gs, label, nom) {
  if (!gs.length) return '<p class="vacio">Sin datos.</p>';
  const H = [label, 'Días', ...MAQUINAS.flatMap(m => [m.nombre + ' ' + m.unidad, m.nombre + ' prom./día']), 'Papel recuperado m²'];
  return '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    gs.map(g => '<tr><td data-l="' + esc(H[0]) + '">' + esc(nom(g.k)) + '</td><td data-l="Días" class="num">' + g.dias + '</td>' +
      MAQUINAS.map(m => '<td data-l="' + esc(m.nombre + ' ' + m.unidad) + '" class="num"><b>' + f(g.u[m.id]) + '</b></td><td data-l="' + esc(m.nombre) + ' prom./día" class="num">' + f(g.u[m.id] / g.dias) + '</td>').join('') +
      '<td data-l="Papel recuperado m²" class="num">' + f(g.rec) + '</td></tr>').join('') + '</tbody></table>';
}
function renderStats() {
  const dias = porDia(), mk = hoyStr().slice(0, 7), mesD = dias.filter(d => d.fecha.startsWith(mk));
  const tot = (list, fn) => list.reduce((s, d) => s + fn(d), 0), diasCon = (list, fn) => list.filter(d => fn(d) > 0).length;
  $('s-kp').innerHTML = MAQUINAS.map(m => {
    const fn = d => d.p[m.id].uni, t = tot(dias, fn), n = diasCon(dias, fn), pal = tot(dias, d => d.p[m.id].pal);
    return kCard(m.cls ? 'g' : '', icoMaq(m), esc(m.nombre) + ' · acumulado', f(t) + ' ' + m.unidad, f(pal) + ' pallets · prom. ' + (n ? f(t / n) : '—') + ' por día · este mes ' + f(tot(mesD, fn)));
  }).join('') + (() => { const fn = d => d.rec, t = tot(dias, fn), n = diasCon(dias, fn); return kCard('a', ico('rec'), 'Papel recuperado · acumulado', f(t) + ' m²', 'prom. ' + (n ? f(t / n) : '—') + ' por día · este mes ' + f(tot(mesD, fn))); })();
  if (isDir && !ver) {
    const us = new Map(), get = u => { if (!us.has(u)) us.set(u, { u, rec: 0, x: Object.fromEntries(MAQUINAS.map(m => [m.id, 0])) }); return us.get(u); };
    pallets.filter(p => p.fecha.startsWith(mk)).forEach(p => { const o = get(p.user_id); o.x[p.maquina] = (o.x[p.maquina] || 0) + p.unidades; });
    registros.filter(r => r.fecha.startsWith(mk)).forEach(r => { get(r.user_id).rec += m2(r); });
    const rows = [...us.values()].sort((a, b) => nombreId(a.u).localeCompare(nombreId(b.u)));
    const H = ['Trabajador', ...MAQUINAS.map(m => m.nombre + ' ' + m.unidad), 'Papel recuperado m²'];
    $('s-trab').innerHTML = '<h3>Por trabajador · ' + esc(mesNom(mk).toLowerCase()) + '</h3>' + (rows.length ? '<table class="stack"><thead><tr>' + H.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(o => '<tr><td data-l="Trabajador">' + esc(nombreId(o.u)) + '</td>' + MAQUINAS.map(m => '<td data-l="' + esc(m.nombre + ' ' + m.unidad) + '" class="num"><b>' + f(o.x[m.id]) + '</b></td>').join('') + '<td data-l="Papel recuperado m²" class="num">' + f(o.rec) + '</td></tr>').join('') + '</tbody></table>' : '<p class="vacio">Sin datos este mes.</p>');
  } else $('s-trab').innerHTML = '';
  $('sem').innerHTML = tablaGrupos(agrupar(dias, lunes), 'Semana', k => 'Semana del ' + pd(k).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' }));
  $('mes').innerHTML = tablaGrupos(agrupar(dias, x => x.slice(0, 7)), 'Mes', mesNom);
}

/* =============================================================
   MI CUENTA
   ============================================================= */
function renderCuenta() {
  if (!me || !rol) return;
  $('c-foto').innerHTML = avHtml('av-big', me.nombre, me.email, perfAv.get(me.id));
  $('c-foto-quitar').hidden = !perfAv.get(me.id);
  const yo = miPersonal(), dato = (l, v) => v ? '<div class="dato"><small>' + l + '</small>' + esc(v) + '</div>' : '';
  $('c-datos').innerHTML = dato('Nombre', me.nombre || '—') + dato('Correo', me.email) + dato('Rol', ROLES[rol]) +
    (yo ? dato('Cargo', yo.cargo) + dato('Turno', yo.turno) + dato('Teléfono', yo.telefono) + dato('Fecha de ingreso', yo.fecha_ingreso ? fechaLarga(String(yo.fecha_ingreso).slice(0, 10)) + ' ' + String(yo.fecha_ingreso).slice(0, 4) : '') : '');
  $('c-admin').hidden = !isDir;
}
$('c-nombre').addEventListener('click', () => pedirNombre(false));
$('c-clave').addEventListener('click', () => pedirClave(false));
$('salir').addEventListener('click', async () => { await sb.auth.signOut(); location.hash = ''; });
$('sa-salir').addEventListener('click', async () => { await sb.auth.signOut(); });

function pedirNombre(obligatorio) {
  nombreObligatorio = obligatorio;
  abrirModal('<h3>' + (obligatorio ? '¿Cómo te llamas?' : 'Cambiar mi nombre') + '</h3><form id="fnom" class="stackf">' +
    '<p class="mut">Tu nombre aparece en cada pallet y registro que anotes, para que se sepa quién lo hizo.</p>' +
    '<label for="n-nom">Nombre y apellido</label><input type="text" id="n-nom" maxlength="60" autocomplete="name" required>' +
    '<div class="acc"><button class="btn" type="submit">Guardar</button>' + (obligatorio ? '' : '<button class="btn s" type="button" id="n-x">Cancelar</button>') + '</div><p class="err" id="n-err"></p></form>');
  $('n-nom').value = me.nombre || ''; $('n-nom').focus();
  if (!obligatorio) $('n-x').onclick = cerrarModal;
  $('fnom').onsubmit = async ev => {
    ev.preventDefault();
    const n = limpio($('n-nom').value);
    if (n.length < 2) { $('n-err').textContent = 'Escribe tu nombre.'; return; }
    const { error } = await sb.from('perfiles').upsert({ user_id: me.id, email: me.email, nombre: n, actualizado: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) { $('n-err').textContent = 'No se pudo guardar: ' + errTxt(error); return; }
    me.nombre = n; perf.set(me.id, n); nombreObligatorio = false; cerrarModal(); llenarFiltro(); render(); toast('✓ Nombre guardado');
  };
}
function pedirClave(obligatorio) {
  nombreObligatorio = obligatorio;
  abrirModal('<h3>' + (obligatorio ? 'Crea tu contraseña' : 'Cambiar contraseña') + '</h3><form id="fcla" class="stackf">' +
    (obligatorio ? '<p class="mut">Es tu primer ingreso. Elige una contraseña nueva que solo tú sepas (mínimo 6 caracteres).</p>' : '') +
    '<label for="k-1">Contraseña nueva</label><input type="password" id="k-1" minlength="6" autocomplete="new-password" required>' +
    '<label for="k-2">Repite la contraseña</label><input type="password" id="k-2" minlength="6" autocomplete="new-password" required>' +
    '<div class="acc"><button class="btn" type="submit">Guardar</button>' + (obligatorio ? '' : '<button class="btn s" type="button" id="k-x">Cancelar</button>') + '</div><p class="err" id="k-err"></p></form>');
  $('k-1').focus(); if (!obligatorio) $('k-x').onclick = cerrarModal;
  $('fcla').onsubmit = async ev => {
    ev.preventDefault();
    const a = $('k-1').value, b = $('k-2').value;
    if (a.length < 6) { $('k-err').textContent = 'Debe tener al menos 6 caracteres.'; return; }
    if (a !== b) { $('k-err').textContent = 'Las contraseñas no coinciden.'; return; }
    const { error } = await sb.auth.updateUser({ password: a, data: { cambiar_clave: false } });
    if (error) { $('k-err').textContent = /same|different/i.test(errTxt(error)) ? 'Debe ser distinta a la contraseña inicial.' : 'No se pudo cambiar: ' + errTxt(error); return; }
    if (me.meta) me.meta.cambiar_clave = false;
    nombreObligatorio = false; cerrarModal(); toast('✓ Contraseña actualizada');
    if (!perf.get(me.id)) autoNombre();
  };
}

/* =============================================================
   EQUIPO (solo director)
   ============================================================= */
$('e-buscar').addEventListener('input', renderEquipo);
$('e-nuevo').addEventListener('click', () => formPersona(null));
const accesoDe = email => email ? accesos.find(a => a.email === email.toLowerCase()) : null;
function renderEquipo() {
  if (!isDir) return;
  const q = normTxt($('e-buscar').value);
  const emails = new Set(personal.filter(p => p.email).map(p => p.email.toLowerCase()));
  const sueltos = accesos.filter(a => !emails.has(a.email)).map(a => ({ id: null, nombre: perfilPorEmail(a.email) || quien(a.email), email: a.email, activo: true, soloCuenta: true }));
  const filas = [...personal, ...sueltos].filter(p => !q || normTxt(p.nombre).includes(q) || normTxt(p.email).includes(q));
  const act = filas.filter(p => p.activo), arch = filas.filter(p => !p.activo);
  const fila = p => {
    const a = accesoDe(p.email);
    const est = !p.email ? '<span class="tag gris">sin cuenta</span>' : !a ? '<span class="tag gris">sin acceso</span>' : a.activo ? '<span class="tag ok">' + ROLES[a.rol] + '</span>' : '<span class="tag fer">desactivada</span>';
    return '<li><span class="t"><b>' + esc(p.nombre) + '</b> ' + est + '<small>' + esc([p.cargo, p.turno, p.email].filter(Boolean).join(' · ') || (p.soloCuenta ? 'Cuenta sin ficha en el personal' : 'Sin datos')) + '</small></span>' +
      '<button class="del ed" type="button" data-per="' + (p.id != null ? p.id : 'e:' + esc(p.email)) + '">Editar</button></li>';
  };
  $('e-lista').innerHTML = (act.length ? '<ul class="items">' + act.map(fila).join('') + '</ul>' : '<p class="vacio">Sin personas.</p>') +
    (arch.length ? '<h3>Archivados</h3><ul class="items">' + arch.map(fila).join('') + '</ul>' : '');
}
const perfilPorEmail = email => { const id = [...registros, ...pallets].find(x => x.autor_email === email); return id ? perf.get(id.user_id) : null; };
$('e-lista').addEventListener('click', e => {
  const b = e.target.closest('[data-per]'); if (!b) return;
  const v = b.dataset.per;
  if (v.startsWith('e:')) { const email = v.slice(2); formPersona({ id: null, nombre: perfilPorEmail(email) || quien(email), email, activo: true }); }
  else formPersona(personal.find(p => p.id === Number(v)));
});
function rut6(rut) { const dig = String(rut || '').toUpperCase().replace(/[^0-9K]/g, ''); const cuerpo = dig.slice(0, -1).replace(/K/g, ''); return cuerpo.length >= 6 ? cuerpo.slice(0, 6) : null; }
function formPersona(p) {
  const nuevo = !p, a = p ? accesoDe(p.email) : null, esYo = p && p.email && p.email.toLowerCase() === me.email;
  const v = k => esc(p && p[k] ? String(p[k]).slice(0, k === 'fecha_ingreso' ? 10 : 200) : '');
  abrirModal('<h3>' + (nuevo ? 'Agregar persona' : esc(p.nombre)) + '</h3><form id="fper" class="stackf">' +
    '<label for="p-nom">Nombre y apellido</label><input type="text" id="p-nom" maxlength="60" required value="' + v('nombre') + '">' +
    '<label for="p-cargo">Cargo</label><input type="text" id="p-cargo" maxlength="60" value="' + v('cargo') + '">' +
    '<label for="p-turno">Turno</label><input type="text" id="p-turno" maxlength="40" placeholder="Ej.: Mañana" value="' + v('turno') + '">' +
    '<label for="p-tel">Teléfono</label><input type="tel" id="p-tel" maxlength="20" value="' + v('telefono') + '">' +
    '<label for="p-ing">Fecha de ingreso</label><input type="date" id="p-ing" value="' + v('fecha_ingreso') + '">' +
    '<h4>Cuenta en la app</h4>' +
    '<label for="p-mail">Correo</label><input type="email" id="p-mail" maxlength="120" value="' + v('email') + '"' + (a ? ' readonly' : '') + '>' +
    (a ? '' : '<label for="p-rut">RUT (solo para crear la clave inicial; no se guarda)</label><input type="text" id="p-rut" maxlength="12" placeholder="12.345.678-9" autocomplete="off">') +
    '<label for="p-rol">Rol</label><select id="p-rol"' + (esYo ? ' disabled' : '') + '>' + Object.entries(ROLES).map(([k, l]) => '<option value="' + k + '"' + ((a ? a.rol : 'trabajador') === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
    (a && !esYo ? '<label class="chk"><input type="checkbox" id="p-act"' + (a.activo ? ' checked' : '') + '> Cuenta activa (puede entrar a la app)</label>' : '') +
    '<p class="mut">' + (a ? 'Si olvidó su contraseña, restablécela desde Supabase (Authentication → Users).' : 'Si escribes correo y RUT, se crea la cuenta con clave inicial = primeros 6 dígitos del RUT. Al entrar por primera vez deberá cambiarla.') + '</p>' +
    '<div class="acc"><button class="btn" type="submit">Guardar</button><button class="btn s" type="button" id="p-x">Cancelar</button></div>' +
    (!nuevo && !esYo ? '<div class="acc">' + (p.id != null ? '<button class="btn s" type="button" id="p-arch">' + (p.activo ? 'Archivar' : 'Reactivar en el personal') + '</button>' : '') + '<button class="btn s red-t" type="button" id="p-del">Eliminar persona</button></div>' : '') +
    '<p class="err" id="p-err"></p></form>');
  $('p-x').onclick = cerrarModal;
  if ($('p-arch')) $('p-arch').onclick = async () => {
    const { error } = await sb.from('personal').update({ activo: !p.activo }).eq('id', p.id);
    if (error) { $('p-err').textContent = errTxt(error); return; }
    p.activo = !p.activo; cerrarModal(); render(); toast(p.activo ? '✓ Reactivado' : '✓ Archivado');
  };
  if ($('p-del')) $('p-del').onclick = async () => {
    if (!await confirmar('¿Eliminar a ' + p.nombre + '? Se borran su ficha, sus asignaciones de todos los días y su acceso a la app. La producción que registró se mantiene en el historial. No se puede deshacer.', 'Eliminar')) { formPersona(p); return; }
    try {
      if (p.email) { const { error } = await sb.from('accesos').delete().eq('email', p.email.toLowerCase()); if (error) throw error; }
      if (p.id != null) { const { error } = await sb.from('personal').delete().eq('id', p.id); if (error) throw error; }
      await cargar(true); toast('✓ Persona eliminada');
    } catch (err) { toast('No se pudo eliminar: ' + errTxt(err), 8000); }
  };
  $('fper').onsubmit = async ev => {
    ev.preventDefault(); $('p-err').textContent = '';
    const nom = limpio($('p-nom').value), mail = limpio($('p-mail').value).toLowerCase(), rolSel = $('p-rol').value;
    if (nom.length < 2) { $('p-err').textContent = 'Escribe el nombre.'; return; }
    if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { $('p-err').textContent = 'El correo no es válido.'; return; }
    const clave = !a && $('p-rut') ? rut6($('p-rut').value) : null;
    if (!a && mail && $('p-rut') && $('p-rut').value.trim() && !clave) { $('p-err').textContent = 'El RUT no es válido (revisa que tenga dígito verificador).'; return; }
    const ficha = { nombre: nom, cargo: limpio($('p-cargo').value) || null, turno: limpio($('p-turno').value) || null, telefono: limpio($('p-tel').value) || null, fecha_ingreso: $('p-ing').value || null, email: mail || null };
    const btn = ev.submitter || $('fper').querySelector('[type=submit]'); btn.disabled = true;
    try {
      let msg = '✓ Guardado';
      if (p && p.id != null) { const { error } = await sb.from('personal').update(ficha).eq('id', p.id); if (error) throw error; }
      else { const orden = Math.max(0, ...personal.map(x => x.orden || 0)) + 1; const { error } = await sb.from('personal').insert({ ...ficha, orden }); if (error) throw error; }
      if (mail) {
        if (a) {
          const upd = { rol: esYo ? a.rol : rolSel }; if ($('p-act')) upd.activo = $('p-act').checked;
          const { error } = await sb.from('accesos').update(upd).eq('email', mail); if (error) throw error;
        } else {
          const { error } = await sb.from('accesos').upsert({ email: mail, rol: rolSel, activo: true }, { onConflict: 'email' }); if (error) throw error;
          if (clave) {
            const res = await crearCuenta(mail, clave, nom);
            msg = res === 'creada' ? '✓ Cuenta creada. Clave inicial: primeros 6 dígitos del RUT' : res === 'existe' ? '✓ Acceso activado (la cuenta ya existía; usa su contraseña actual)' : '⚠ Acceso guardado, pero no se pudo crear la cuenta: ' + res;
          } else msg = '✓ Acceso autorizado. Falta crear la cuenta (escribe el RUT)';
        }
      }
      await cargar(true); cerrarModal(); toast(msg, 7000);
    } catch (err) { console.error(err); $('p-err').textContent = /duplicate|unique/i.test(errTxt(err)) ? 'Ese correo o nombre ya está registrado en el personal.' : 'No se pudo guardar: ' + errTxt(err); }
    finally { btn.disabled = false; }
  };
}
async function crearCuenta(email, clave, nombre) {
  // Cliente aparte que no guarda sesión: así el director no se desconecta
  const tmp = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sb-alta-temporal' } });
  const { data, error } = await tmp.auth.signUp({ email, password: clave, options: { data: { cambiar_clave: true, nombre } } });
  if (error) return /already|registered|exists/i.test(errTxt(error)) ? 'existe' : errTxt(error);
  if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return 'existe';
  if (data && !data.session) return 'creada, pero falta desactivar "Confirm email" en Supabase para que pueda entrar';
  try { await tmp.auth.signOut(); } catch (e) {}
  return 'creada';
}

/* =============================================================
   EXCEL
   ============================================================= */
function bajar(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function cargarXLSX() { return window.XLSX ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
const xlsxBlob = wb => new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
$('xls').addEventListener('click', async () => {
  const b = $('xls'); b.disabled = true; b.textContent = 'Preparando…';
  try {
    await cargarXLSX();
    const resumen = porDia().reverse().map(d => { const o = { 'Fecha': d.fecha, 'Feriado': (feriadoDe(d.fecha) || {}).nombre || '' }; MAQUINAS.forEach(m => { o[m.nombre + ' pallets completos'] = d.p[m.id].pal; o[m.nombre + ' pallets incompletos'] = d.p[m.id].inc; o[m.nombre + ' ' + m.unidad] = d.p[m.id].uni; }); o['Cajas B'] = d.b; o['Cajas C'] = d.c; o['Cajas D'] = d.d; o['Papel recuperado m²'] = d.rec; return o; });
    const det = [...visP()].reverse().map(p => ({ 'Fecha': p.fecha, 'Hora': hora(p.creado), 'Máquina': maq(p.maquina).nombre, 'Pedido': p.pedido || '', 'Tipo de papel': p.tipo_papel || '', 'Medida': p.medida || '', 'Unidades': p.unidades, 'Unidad': maq(p.maquina).unidad, 'Tipo': p.completo ? 'Completo' : 'Incompleto', 'Trabajador': nombreDe(p), 'Correo': p.autor_email || '' }));
    const ped = resumenPedidos().map(x => ({ 'Pedido': x.pedido, 'Máquina': maq(x.maquina).nombre, 'Tipo de papel': x.tipo_papel || '', 'Medida': x.medida || '', 'Inicio': x.ini ? new Date(x.ini).toLocaleString('es-CL') : '', 'Término': x.fin ? new Date(x.fin).toLocaleString('es-CL') : 'En curso', 'Pallets completos': x.r.pal, 'Pallets incompletos': x.r.inc, 'Total': x.r.uni, 'Unidad': maq(x.maquina).unidad }));
    const pap = [...visR()].sort((a, b) => a.fecha < b.fecha ? -1 : 1).map(r => ({ 'Fecha': r.fecha, 'Trabajador': nombreDe(r), 'Cajas B': r.b, 'Cajas C': r.c, 'Cajas D': r.d, 'Papel recuperado m²': m2(r) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumen), 'Resumen diario');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(det), 'Pallets');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ped), 'Pedidos');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pap), 'Papel recuperado');
    bajar(xlsxBlob(wb), 'produccion_' + hoyStr() + '.xlsx');
  } catch (err) { console.error(err); toast('No se pudo generar el Excel: ' + errTxt(err), 8000); }
  finally { b.disabled = false; b.textContent = 'Exportar a Excel'; }
});
$('it-xls').addEventListener('click', async () => {
  const b = $('it-xls'); b.disabled = true;
  try {
    await cargarXLSX();
    const conDatos = new Set([...itin.keys()].map(k => +k.split('|')[0]));
    const rows = personal.filter(p => p.activo || conDatos.has(p.id)).map(p => { const o = { 'Personal': p.nombre }; BLOQUES.forEach((bl, i) => { const c = celInfo(itin.get(p.id + '|' + i)); o[bl.lab] = c ? c.nombre : ''; }); return o; });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Asignaciones ' + itFecha);
    bajar(xlsxBlob(wb), 'asignaciones_' + itFecha + '.xlsx');
  } catch (err) { console.error(err); toast('No se pudo generar el Excel: ' + errTxt(err), 8000); }
  finally { b.disabled = false; }
});

/* =============================================================
   SESIÓN
   ============================================================= */
$('flogin').addEventListener('submit', async e => {
  e.preventDefault();
  $('l-err').textContent = ''; $('l-btn').disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: $('l-email').value.trim().toLowerCase(), password: $('l-pass').value });
  $('l-btn').disabled = false;
  if (error) { $('l-err').textContent = 'Correo o contraseña incorrectos.'; return; }
  $('l-pass').value = '';
});
async function entrar(session) {
  const nuevo = session ? session.user : null;
  if ((nuevo && nuevo.id) === (me && me.id)) return;
  me = nuevo ? { id: nuevo.id, email: (nuevo.email || '').toLowerCase(), meta: { ...(nuevo.user_metadata || {}) } } : null;
  registros = []; pallets = []; ordenes = []; fechas = []; accesos = []; personal = []; tareas = []; itin = new Map(); itinHoy = new Map(); perf.clear();
  rol = null; isDir = false; canItin = false; ver = ''; nombreObligatorio = false; cerrarModal();
  if (!me) { $('yo').textContent = ''; estado(''); route(); return; }
  try { const { data } = await sb.rpc('mi_rol'); rol = ROLES[data] ? data : null; } catch (e) { rol = null; }
  if (!rol) { $('sa-txt').textContent = 'Tu cuenta (' + me.email + ') no está activa en la app.'; route(); return; }
  isDir = rol === 'director'; canItin = rol === 'director' || rol === 'supervisor';
  itFecha = hoyStr(); calMes = itFecha.slice(0, 7);
  route(); await cargar(); await cargarItin();
  if (me.meta && me.meta.cambiar_clave) pedirClave(true);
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && me && rol) { cargar(true); cargarItin(); } });
setInterval(() => { if (me && rol && document.visibilityState === 'visible' && !$('modal').classList.contains('on')) { cargar(true); cargarItin(); } }, 60000);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
