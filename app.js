// ===== DATOS DE LA BARBERÍA (cámbialos aquí) =====
const PRECIOS = [['Corte de cabello', 30], ['Corte y barba', 45], ['Arreglo de barba', 20], ['Afeitado clásico', 30], ['Corte con diseño', 35], ['Corte para niño', 25]];
const HORARIO = [null, [9, 20], [9, 20], [9, 20], [9, 20], [9, 20], [9, 18]]; // domingo a sábado
// =================================================
const CORTES = [['Degradado', 'degradado'], ['Texturizado', 'texturizado'], ['Clásico', 'clasico'], ['Rizado', 'rizado'], ['Corto', 'corto']]; // fotos en la carpeta cortes/
const SERVIDOR = 'https://barberia-el-che-cortes.robress.workers.dev';
const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/';
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const $ = (i) => document.getElementById(i), hh = (n) => String(n).padStart(2, '0') + ':00';
function botones(caja, lista, activo, alTocar) {
  $(caja).replaceChildren(...lista.map((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'op ' + (o.clase || ''); b.setAttribute('aria-pressed', i === activo); b.disabled = !!o.no; if (o.arriba) { const s = document.createElement('span'), n = document.createElement('b'); s.textContent = o.arriba; n.textContent = o.t; b.append(s, n); } else b.append(o.t); b.onclick = () => alTocar(i); return b; }));
}

// ---- Simulador: dos fotos ----
let yo = null, propio = null, elegido = -1, final = null, vista = '', carga; // elegido: -1 nada, 'mio' foto subida, o número de la galería
const aviso = (t) => { $('msg').textContent = t || ''; };
const jpg = (c) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', .92));
// Busca la cara y el pelo para recortar bien las fotos. Corre en el celular.
function detector() {
  carga = carga || (async () => {
    const v = await import(LIB + 'vision_bundle.mjs'), w = await v.FilesetResolver.forVisionTasks(LIB + 'wasm'), op = (m) => ({ baseOptions: { modelAssetPath: 'modelos/' + m, delegate: 'CPU' }, runningMode: 'IMAGE' });
    const [cara, pelo] = await Promise.all([v.FaceLandmarker.createFromOptions(w, { ...op('face_landmarker.task'), numFaces: 1 }), v.ImageSegmenter.createFromOptions(w, { ...op('hair_segmenter.tflite'), outputConfidenceMasks: true, outputCategoryMask: false })]);
    return { cara: (c) => cara.detect(c).faceLandmarks[0] || null, pelo: (c) => { const r = pelo.segment(c), m = r.confidenceMasks[1], o = { w: m.width, h: m.height, a: m.getAsFloat32Array().slice() }; r.close(); return o; } };
  })();
  carga.catch(() => { carga = null; }); return carga;
}
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const OVALO = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// De la foto del corte deja solo la cabeza sobre gris: así la IA no copia la ropa ni el fondo del modelo.
async function soloCabeza(c) {
  const W = c.width, H = c.height, d = await detector(), lm = d.cara(c), { w, h, a } = d.pelo(c), m = lienzo(w, h), mg = m.getContext('2d'), id = mg.createImageData(w, h);
  let n = 0; for (let i = 0; i < a.length; i++) { id.data[i * 4 + 3] = Math.max(0, Math.min(255, (a[i] - .25) * 510)); if (a[i] > .5) n++; }
  if (n < a.length * .01) return null; mg.putImageData(id, 0, 0);
  const oval = (g, k) => { const p = OVALO.map((i) => [lm[i].x * W, lm[i].y * H]), x = p.reduce((s, q) => s + q[0], 0) / p.length, y = p.reduce((s, q) => s + q[1], 0) / p.length; g.beginPath(); p.forEach((q) => g.lineTo(x + (q[0] - x) * k, y + (q[1] - y) * k)); g.closePath(); g.fill(); };
  const pelo = lienzo(W, H), pg = pelo.getContext('2d'); pg.drawImage(m, 0, 0, W, H);
  const cab = lienzo(W, H), g = cab.getContext('2d');
  if (lm) { // cara y frente: columna por columna, desde la cara hasta el primer pelo
    oval(g, 1.08); const o = g.getImageData(0, 0, W, H).data, p = pg.getImageData(0, 0, W, H).data;
    for (let x = 0; x < W; x++) { let y = 0; while (y < H && o[(y * W + x) * 4 + 3] < 128) y++; if (y >= H) continue; let z = y; while (z >= 0 && p[(z * W + x) * 4 + 3] < 200) z--; if (z >= 0) g.fillRect(x, z, 1, y - z + 2); }
  }
  g.drawImage(pelo, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(c, 0, 0);
  const r = lienzo(W, H), q = r.getContext('2d'); q.fillStyle = '#c8c8c8'; q.fillRect(0, 0, W, H); q.drawImage(cab, 0, 0);
  return jpg(r);
}
const hechos = {};
async function refGaleria(a) {
  if (!hechos[a]) { const im = new Image(); im.src = 'cortes/' + a + '.jpg'; await im.decode(); const c = lienzo(406, 510); c.getContext('2d').drawImage(im, 0, 0, 406, 510); hechos[a] = await soloCabeza(c); }
  return hechos[a];
}
async function recortar(archivo) {
  const im = await createImageBitmap(archivo, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(im.width, im.height)), W = Math.round(im.width * k), H = Math.round(im.height * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(im, 0, 0, W, H); im.close();
  let cara = null, reviso = true; try { cara = (await detector()).cara(c); } catch (e) { console.error(e); reviso = false; }
  let h = Math.min(H, W * 1.25), x = (W - h * .8) / 2, y = (H - h) * .3;
  if (cara) { const xs = cara.map((p) => p.x * W), ys = cara.map((p) => p.y * H), a = Math.min(...ys), f = Math.max(...ys) - a, cx = (Math.min(...xs) + Math.max(...xs)) / 2; h = Math.min(h, f * 2.5); x = Math.max(0, Math.min(W - h * .8, cx - h * .4)); y = Math.max(0, Math.min(H - h, a - f * .8)); }
  const r = lienzo(406, 510), g = r.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, h * .8, h, 0, 0, 406, 510);
  const antes = document.createElement('canvas'); antes.width = 816; antes.height = 1024; const q = antes.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, x, y, h * .8, h, 0, 0, 816, 1024);
  return { lienzo: r, blob: await jpg(r), url: URL.createObjectURL(await jpg(antes)), sinCara: reviso && !cara };
}
async function leer(e, hecho) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; aviso('Preparando la foto…');
  try { const r = await recortar(f); aviso(''); await hecho(r); } catch (x) { console.error(x); aviso('No se pudo abrir esa foto. Prueba con otra.'); }
}
$('f-yo').onchange = (e) => leer(e, (r) => {
  if (r.sinCara) { URL.revokeObjectURL(r.url); return aviso('No encontré tu cara en esa foto. Usa una de frente y con buena luz.'); }
  yo = r; $('i-yo').src = r.url; $('i-yo').hidden = false; $('t-yo').innerHTML = '<b>Cambiar mi foto</b>Así te va a ver el simulador'; $('res').hidden = true;
});
function galeria() {
  const l = document.createElement('label'); l.className = 'corte' + (elegido === 'mio' ? ' si' : ''); const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'f-corte' });
  if (propio) l.append(Object.assign(document.createElement('img'), { src: propio.url, alt: '' }), 'Tu foto'); else l.append(Object.assign(document.createElement('span'), { className: 'mas', textContent: '+' }), 'Subir foto'); l.append(inp);
  inp.onchange = (e) => leer(e, async (r) => { const p = await soloCabeza(r.lienzo); if (!p) return aviso('No encontré pelo en esa foto. Prueba con otra.'); propio = { url: r.url, blob: p }; elegido = 'mio'; galeria(); });
  $('cortes').replaceChildren(l, ...CORTES.map(([t, a], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'corte'; b.setAttribute('aria-pressed', elegido === i); b.append(Object.assign(document.createElement('img'), { src: 'cortes/' + a + '.jpg', alt: '' }), t); b.onclick = () => { elegido = i; galeria(); $('cortes').children[i + 1].focus({ preventScroll: true }); aviso(''); }; return b; }));
}
const ERR = { dia: 'Por hoy se acabaron las pruebas. Vuelve mañana.', persona: 'Ya usaste tus pruebas de hoy. Vuelve mañana.', foto: 'Esa foto no sirvió. Prueba con otra.' };
$('b-ver').onclick = async () => {
  if (!yo) return aviso('Falta tu foto.'); if (elegido === -1) return aviso('Falta elegir el corte.');
  const b = $('b-ver'), mio = yo, cual = elegido; b.disabled = true; b.textContent = 'Creando tu corte…'; aviso('Tarda unos segundos.');
  try {
    const f = new FormData(); f.append('persona', mio.blob, 'persona.jpg'); f.append('corte', cual === 'mio' ? propio.blob : await refGaleria(CORTES[cual][1]), 'corte.jpg');
    const r = await fetch(SERVIDOR, { method: 'POST', body: f, signal: AbortSignal.timeout(60000) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); aviso(ERR[j.error] || 'No se pudo crear la imagen. Prueba otra vez.'); return; }
    if (final) URL.revokeObjectURL(final.url); const im = await r.blob(); final = { url: URL.createObjectURL(im), look: cual === 'mio' ? 'el corte de tu foto' : 'corte ' + CORTES[cual][0].toLowerCase() };
    $('i-des').src = final.url; $('i-ant').src = mio.url; await $('i-des').decode().catch(() => {}); mover(50); $('res').hidden = false;
    const n = r.headers.get('x-quedan'); aviso(n === null ? '' : n === '0' ? 'Esa fue tu última prueba de hoy.' : n === '1' ? 'Te queda 1 prueba hoy.' : 'Te quedan ' + n + ' pruebas hoy.'); $('res').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) { console.error(e); aviso('No hay conexión con el simulador. Revisa tu internet y prueba otra vez.'); }
  finally { b.disabled = false; b.textContent = 'Ver cómo me queda'; }
};
function mover(v) { $('desl').value = v; document.querySelector('.comp').style.setProperty('--x', v + '%'); }
$('desl').oninput = (e) => mover(e.target.value);
$('b-guardar').onclick = () => { const a = document.createElement('a'); a.href = final.url; a.download = 'mi-corte-el-che.jpg'; a.click(); };

// ---- Reservar (en prueba) ----
const SERV = ['Corte', 'Barba', 'Ambos'], r = { s: 0, d: 0, h: '' }; let look = '';
const dias = []; for (let i = 0; dias.length < 5; i++) { const f = new Date(); f.setDate(f.getDate() + i); const t = HORARIO[f.getDay()]; if (t && (i || f.getHours() + 1 < t[1])) dias.push(f); }
function reservar() {
  $('r-look').textContent = look ? 'Tu look: ' + look : 'Barbería El Che. Elige servicio, día y hora';
  botones('r-serv', SERV.map((t) => ({ t })), r.s, (i) => { r.s = i; reservar(); });
  botones('r-dias', dias.map((f) => ({ t: f.getDate(), arriba: f.toDateString() === new Date().toDateString() ? 'Hoy' : DIAS[f.getDay()].slice(0, 3), clase: 'dia' })), r.d, (i) => { r.d = i; r.h = ''; reservar(); });
  const f = dias[r.d], [a, b] = HORARIO[f.getDay()], hoy = f.toDateString() === new Date().toDateString(), hs = []; for (let h = a; h < b; h++) hs.push({ t: hh(h), no: hoy && h <= new Date().getHours() });
  botones('r-horas', hs, hs.findIndex((x) => x.t === r.h), (i) => { r.h = hs[i].t; reservar(); });
}
$('r-form').onsubmit = (e) => { e.preventDefault(); $('r-msg').textContent = !r.h ? 'Falta elegir la hora.' : !$('r-nom').value.trim() ? 'Falta tu nombre.' : $('r-tel').value.replace(/\D/g, '').length < 7 ? 'Falta un celular válido.' : 'Prueba correcta, pero esta reserva NO se envió.'; };
$('b-look').onclick = () => { look = final.look; r.s = 0; ir('res'); };

// ---- Precios y horarios ----
const linea = (a, b) => { const d = document.createElement('div'), s = document.createElement('span'), n = document.createElement('b'); d.className = 'linea'; s.textContent = a; n.textContent = b; d.append(s, n); return d; };
$('precios').append(...PRECIOS.map(([n, p]) => linea(n, 'Bs ' + p))); $('horarios').append(...[1, 2, 3, 4, 5, 6, 0].map((i) => linea(DIAS[i], HORARIO[i] ? hh(HORARIO[i][0]) + ' a ' + hh(HORARIO[i][1]) : 'Cerrado')));
{ const n = new Date(), t = HORARIO[n.getDay()], h = n.getHours(); $('abierto').textContent = t && h >= t[0] && h < t[1] ? 'Abierto hasta las ' + hh(t[1]) : 'Cerrado ahora'; }
function ir(v) { if (v === vista) return; vista = v; for (const x of ['sim', 'res', 'pre']) $('v-' + x).hidden = x !== v; document.querySelectorAll('nav button').forEach((b) => (b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'))); if (v === 'res') reservar(); scrollTo(0, 0); }
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => ir(b.dataset.v); });
galeria(); ir('res');
