// Escaner de papeles con la camara del celular (parecido al del iPhone):
// foto -> se buscan las 4 esquinas del papel (se pueden corregir con el dedo)
// -> se endereza -> blanco y negro con buen contraste -> todas las paginas en un PDF.
// Todo pasa en el celular; despues se sube como cualquier archivo.
import { esc } from './util.js';
import { icono } from './iconos.js';

const MAX_FOTO = 2400;   // lado mas largo con el que se trabaja la foto
const MAX_PAGINA = 1800; // lado mas largo de cada pagina del PDF
const CALIDAD = 0.8;     // JPEG

// ---------------------------------------------------------------------
// Partes de calculo (sin pantalla: se prueban en tests/escaner.mjs)
// ---------------------------------------------------------------------

// Busca el papel: la zona clara mas grande. Devuelve 4 esquinas [sup-izq, sup-der, inf-der, inf-izq]
export function detectarHoja(gris, w, h) {
  // Umbral de Otsu (separa claro de oscuro)
  const hist = new Float64Array(256);
  for (let i = 0; i < gris.length; i++) hist[gris[i]]++;
  const n = gris.length;
  let suma = 0;
  for (let v = 0; v < 256; v++) suma += v * hist[v];
  let sumB = 0, pesoB = 0, mejor = 0, umbral = 128;
  for (let v = 0; v < 256; v++) {
    pesoB += hist[v];
    if (!pesoB) continue;
    const pesoF = n - pesoB;
    if (!pesoF) break;
    sumB += v * hist[v];
    const mB = sumB / pesoB, mF = (suma - sumB) / pesoF;
    const entre = pesoB * pesoF * (mB - mF) ** 2;
    if (entre > mejor) { mejor = entre; umbral = v; }
  }
  // La mancha clara mas grande (vecinos de a 4)
  const marca = new Int32Array(n).fill(-1);
  const cola = new Int32Array(n);
  let mayor = { id: -1, area: 0 };
  let id = 0;
  for (let p = 0; p < n; p++) {
    if (marca[p] !== -1 || gris[p] <= umbral) continue;
    let ini = 0, fin = 0, area = 0;
    cola[fin++] = p; marca[p] = id;
    while (ini < fin) {
      const q = cola[ini++]; area++;
      const x = q % w;
      const vec = [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w];
      for (const r of vec) if (r >= 0 && r < n && marca[r] === -1 && gris[r] > umbral) { marca[r] = id; cola[fin++] = r; }
    }
    if (area > mayor.area) mayor = { id, area };
    id++;
  }
  const margen = (f) => [[w * f, h * f], [w * (1 - f), h * f], [w * (1 - f), h * (1 - f)], [w * f, h * (1 - f)]];
  if (mayor.area < n * 0.12 || mayor.area > n * 0.97) return margen(0.06);
  // Esquinas: los puntos mas extremos en las diagonales
  let si = [0, 0, Infinity], sd = [0, 0, -Infinity], id2 = [0, 0, -Infinity], ii = [0, 0, Infinity];
  for (let p = 0; p < n; p++) {
    if (marca[p] !== mayor.id) continue;
    const x = p % w, y = (p / w) | 0;
    if (x + y < si[2]) si = [x, y, x + y];
    if (x + y > id2[2]) id2 = [x, y, x + y];
    if (x - y > sd[2]) sd = [x, y, x - y];
    if (x - y < ii[2]) ii = [x, y, x - y];
  }
  return [[si[0], si[1]], [sd[0], sd[1]], [id2[0], id2[1]], [ii[0], ii[1]]];
}

// Homografia que lleva los 4 puntos "de" a los 4 puntos "a" (matriz 3x3 en un arreglo de 9)
export function homografia(de, a) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = de[i], [u, v] = a[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Eliminacion de Gauss
  for (let c = 0; c < 8; c++) {
    let piv = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c || !A[c][c]) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}
export const aplicarH = (H, x, y) => {
  const d = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
};
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// Tamano de la hoja enderezada segun las esquinas
export function medidaHoja(q) {
  let ancho = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let alto = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const k = Math.min(1, MAX_PAGINA / Math.max(ancho, alto));
  ancho = Math.max(1, Math.round(ancho * k)); alto = Math.max(1, Math.round(alto * k));
  return [ancho, alto];
}

// Endereza: para cada pixel de la hoja busca de donde viene en la foto (interpolacion bilineal)
export function enderezar(src, sw, sh, q, ancho, alto) {
  const H = homografia([[0, 0], [ancho, 0], [ancho, alto], [0, alto]], q);
  const out = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let [u, v] = aplicarH(H, x + 0.5, y + 0.5);
      u = Math.min(sw - 1.001, Math.max(0, u - 0.5)); v = Math.min(sh - 1.001, Math.max(0, v - 0.5));
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const o = (y * ancho + x) * 4;
      for (let c = 0; c < 3; c++) {
        out[o + c] = (src[i00 + c] * (1 - fx) + src[i10 + c] * fx) * (1 - fy) + (src[i01 + c] * (1 - fx) + src[i11 + c] * fx) * fy;
      }
      out[o + 3] = 255;
    }
  }
  return out;
}

// "Modo documento": gris, lo mas oscuro a negro y el papel a blanco
export function filtroDocumento(d) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
  const total = d.length / 4;
  let acum = 0, negro = 0, blanco = 255;
  for (let v = 0; v < 256; v++) { acum += hist[v]; if (acum > total * 0.02) { negro = v; break; } }
  acum = 0;
  for (let v = 255; v >= 0; v--) { acum += hist[v]; if (acum > total * 0.3) { blanco = v; break; } }
  const rango = Math.max(30, blanco - negro);
  const tabla = new Uint8ClampedArray(256);
  for (let y = 0; y < 256; y++) tabla[y] = Math.round(Math.pow(Math.min(1, Math.max(0, (y - negro) / rango)), 1.3) * 255);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = tabla[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8];
}

// Arma un PDF con una imagen JPEG por pagina (ancho A4, alto segun la imagen)
export function pdfDeJpegs(paginas) {
  const enc = new TextEncoder();
  const partes = [];
  let largo = 0;
  const offsets = [];
  const poner = p => { const b = typeof p === 'string' ? enc.encode(p) : p; partes.push(b); largo += b.length; };
  const n = paginas.length;
  // Objetos: 1 catalogo, 2 paginas, y por pagina: hoja (3+3i), contenido (4+3i), imagen (5+3i)
  const kids = paginas.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  const obj = (num, cuerpo) => { offsets[num] = largo; poner(`${num} 0 obj\n`); for (const c of [].concat(cuerpo)) poner(c); poner('\nendobj\n'); };
  poner('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  paginas.forEach((p, i) => {
    const ancho = 595.28, alto = Math.round(ancho * p.alto / p.ancho * 100) / 100;
    const dibujo = `q ${ancho} 0 0 ${alto} 0 0 cm /Im0 Do Q`;
    obj(3 + i * 3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ancho} ${alto}] /Resources << /XObject << /Im0 ${5 + i * 3} 0 R >> >> /Contents ${4 + i * 3} 0 R >>`);
    obj(4 + i * 3, [`<< /Length ${dibujo.length} >>\nstream\n`, dibujo, '\nendstream']);
    obj(5 + i * 3, [`<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream']);
  });
  const total = 3 + n * 3;
  const xref = largo;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) poner(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  poner(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}

// ---------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const aJpeg = async c => new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', CALIDAD))).arrayBuffer());

// Foto -> pixeles (achicada a MAX_FOTO)
async function leerFoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_FOTO / Math.max(bmp.width, bmp.height));
  const c = lienzo(Math.round(bmp.width * k), Math.round(bmp.height * k));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

// Esquinas automaticas sobre una copia chica de la foto
function esquinasDe(foto) {
  const k = Math.min(1, 360 / Math.max(foto.width, foto.height));
  const c = lienzo(Math.max(1, Math.round(foto.width * k)), Math.max(1, Math.round(foto.height * k)));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.filter = 'blur(2px)';
  g.drawImage(foto, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const gris = new Uint8Array(c.width * c.height);
  for (let i = 0; i < gris.length; i++) gris[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return detectarHoja(gris, c.width, c.height).map(([x, y]) => [x / k, y / k]);
}

// Pagina final: enderezada, girada y (si corresponde) en modo documento
function armarPagina(foto, q, giro, documento) {
  const [ancho, alto] = medidaHoja(q);
  const src = foto.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, foto.width, foto.height).data;
  const datos = enderezar(src, foto.width, foto.height, q, ancho, alto);
  if (documento) filtroDocumento(datos);
  const plano = lienzo(ancho, alto);
  plano.getContext('2d').putImageData(new ImageData(datos, ancho, alto), 0, 0);
  if (!giro) return plano;
  const vertical = giro % 180 !== 0;
  const c = lienzo(vertical ? alto : ancho, vertical ? ancho : alto);
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate(giro * Math.PI / 180);
  g.drawImage(plano, -ancho / 2, -alto / 2);
  plano.width = 0;
  return c;
}

/**
 * Abre el escaner. Devuelve un File PDF (o null si se cancela).
 * nombre: como se llama el papel (para el titulo y el nombre del archivo)
 */
export function escanear(nombre) {
  return new Promise(resolve => {
    const paginas = []; // { foto (canvas), q (esquinas), giro, url (miniatura) }
    let documento = true;
    let ajuste = null;  // pagina que se esta ajustando
    const d = document.createElement('dialog');
    d.className = 'dialogo dialogo-escaner';
    d.innerHTML = `<form method="dialog">
      <h2>Escanear: ${esc(nombre)}</h2>
      <div id="esc-lista">
        <p class="chico">Apoyá el papel sobre una mesa oscura, con buena luz, y sacale una foto a cada página.</p>
        <div class="escaner-paginas" id="esc-paginas"></div>
        <label class="btn btn-primario escaner-foto">${icono('foto')} <span id="esc-texto-foto">Sacar foto de la página 1</span>
          <input type="file" accept="image/*" capture="environment" id="esc-camara" hidden></label>
        <label class="btn escaner-subir">${icono('adjunto')} O elegir fotos ya sacadas<input type="file" accept="image/*" multiple id="esc-galeria" hidden></label>
        <label class="check"><input type="checkbox" id="esc-doc" checked> Modo documento (blanco y negro, más legible)</label>
      </div>
      <div id="esc-ajuste" hidden>
        <p class="chico">Si hace falta, arrastrá los círculos a las 4 esquinas del papel.</p>
        <canvas id="esc-lienzo" class="escaner-lienzo"></canvas>
        <div class="acciones">
          <button type="button" class="btn" id="esc-entera">Usar la foto entera</button>
          <button type="button" class="btn btn-primario" id="esc-ok">Listo</button>
        </div>
      </div>
      <div class="botones" id="esc-botones">
        <button type="button" class="btn" value="cancelar">Cancelar</button>
        <button type="submit" class="btn btn-primario" value="ok" id="esc-guardar" disabled>Guardar PDF</button>
      </div>
    </form>`;
    document.body.appendChild(d);
    const $ = s => d.querySelector(s);
    const cv = $('#esc-lienzo');

    // ---- Lista de paginas ----
    const dibujarLista = () => {
      $('#esc-paginas').innerHTML = paginas.map((p, i) => `<figure class="escaner-pag" data-i="${i}">
          <button type="button" class="escaner-mini" data-ajustar title="Corregir esquinas"><img src="${esc(p.url)}" alt="Página ${i + 1}" class="giro-${p.giro} ${documento ? 'modo-doc' : ''}"></button>
          <figcaption>${i + 1}
            <button type="button" class="btn-icono" data-girar title="Girar" aria-label="Girar página ${i + 1}">${icono('intercambio')}</button>
            <button type="button" class="btn-icono" data-quitar title="Quitar" aria-label="Quitar página ${i + 1}">${icono('basura')}</button>
          </figcaption></figure>`).join('');
      $('#esc-texto-foto').textContent = `Sacar foto de la página ${paginas.length + 1}`;
      const g = $('#esc-guardar');
      g.disabled = !paginas.length;
      g.textContent = paginas.length ? `Guardar PDF (${paginas.length} página${paginas.length === 1 ? '' : 's'})` : 'Guardar PDF';
    };
    const miniatura = async p => {
      const c = armarPagina(p.foto, p.q, 0, false);
      const k = Math.min(1, 300 / Math.max(c.width, c.height));
      const m = lienzo(Math.round(c.width * k), Math.round(c.height * k));
      m.getContext('2d').drawImage(c, 0, 0, m.width, m.height);
      c.width = 0;
      if (p.url) URL.revokeObjectURL(p.url);
      p.url = URL.createObjectURL(await new Promise(r => m.toBlob(r, 'image/jpeg', 0.7)));
    };
    const agregar = async files => {
      for (const f of files) {
        if (!f.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic)$/i.test(f.name)) continue;
        try {
          const foto = await leerFoto(f);
          const p = { foto, q: esquinasDe(foto), giro: 0, url: '' };
          paginas.push(p);
          await miniatura(p);
          if (files.length === 1) abrirAjuste(p);
        } catch (err) { console.warn('No se pudo leer la foto', err); }
      }
      dibujarLista();
    };

    // ---- Ajuste de esquinas (se dibuja todo en el canvas: foto, borde y circulos) ----
    let escala = 1, arrastrando = -1;
    const dibujarAjuste = () => {
      const p = ajuste;
      const g = cv.getContext('2d');
      g.drawImage(p.foto, 0, 0, cv.width, cv.height);
      const pts = p.q.map(([x, y]) => [x * escala, y * escala]);
      g.fillStyle = 'rgba(20, 24, 40, .45)';
      g.beginPath(); g.rect(0, 0, cv.width, cv.height);
      g.moveTo(...pts[0]); for (const q of [pts[3], pts[2], pts[1]]) g.lineTo(...q); g.closePath();
      g.fill('evenodd');
      g.strokeStyle = '#3ddc97'; g.lineWidth = Math.max(2, cv.width / 220);
      g.beginPath(); g.moveTo(...pts[0]); for (const q of pts.slice(1)) g.lineTo(...q); g.closePath(); g.stroke();
      const r = Math.max(10, cv.width / 32);
      for (const [x, y] of pts) {
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
        g.fillStyle = 'rgba(61, 220, 151, .35)'; g.fill(); g.stroke();
      }
    };
    const abrirAjuste = p => {
      ajuste = p;
      escala = Math.min(1, 900 / Math.max(p.foto.width, p.foto.height));
      cv.width = Math.round(p.foto.width * escala);
      cv.height = Math.round(p.foto.height * escala);
      $('#esc-lista').hidden = true; $('#esc-botones').hidden = true; $('#esc-ajuste').hidden = false;
      dibujarAjuste();
    };
    const cerrarAjuste = async () => {
      const p = ajuste;
      ajuste = null;
      $('#esc-ajuste').hidden = true; $('#esc-lista').hidden = false; $('#esc-botones').hidden = false;
      await miniatura(p);
      dibujarLista();
    };
    const punto = e => {
      const r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) * cv.width / r.width / escala, (e.clientY - r.top) * cv.height / r.height / escala];
    };
    cv.addEventListener('pointerdown', e => {
      if (!ajuste) return;
      const [x, y] = punto(e);
      const alcance = Math.max(ajuste.foto.width, ajuste.foto.height) * 0.12;
      let mejor = -1, md = Infinity;
      ajuste.q.forEach((q, i) => { const dd = dist(q, [x, y]); if (dd < md) { md = dd; mejor = i; } });
      if (md > alcance) return;
      arrastrando = mejor;
      cv.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    cv.addEventListener('pointermove', e => {
      if (arrastrando < 0 || !ajuste) return;
      const [x, y] = punto(e);
      ajuste.q[arrastrando] = [Math.min(ajuste.foto.width, Math.max(0, x)), Math.min(ajuste.foto.height, Math.max(0, y))];
      dibujarAjuste();
      e.preventDefault();
    });
    const soltar = () => { arrastrando = -1; };
    cv.addEventListener('pointerup', soltar);
    cv.addEventListener('pointercancel', soltar);
    $('#esc-entera').onclick = () => {
      const { width: w, height: h } = ajuste.foto;
      ajuste.q = [[0, 0], [w, 0], [w, h], [0, h]];
      cerrarAjuste();
    };
    $('#esc-ok').onclick = () => cerrarAjuste();

    // ---- Botones ----
    $('#esc-camara').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; agregar(f); });
    $('#esc-galeria').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; agregar(f); });
    $('#esc-doc').addEventListener('change', e => { documento = e.target.checked; dibujarLista(); });
    $('#esc-paginas').addEventListener('click', e => {
      const fig = e.target.closest('[data-i]');
      if (!fig) return;
      const i = Number(fig.dataset.i);
      const p = paginas[i];
      if (e.target.closest('[data-ajustar]')) { abrirAjuste(p); return; }
      if (e.target.closest('[data-girar]')) p.giro = (p.giro + 90) % 360;
      if (e.target.closest('[data-quitar]')) { URL.revokeObjectURL(p.url); p.foto.width = 0; paginas.splice(i, 1); }
      dibujarLista();
    });
    let listo = false;
    $('[value=cancelar]').onclick = () => d.close();
    $('form').onsubmit = async e => {
      e.preventDefault();
      if (!paginas.length || ajuste) return;
      const g = $('#esc-guardar');
      g.disabled = true;
      g.textContent = 'Armando el PDF…';
      try {
        const hojas = [];
        for (const p of paginas) {
          const c = armarPagina(p.foto, p.q, p.giro, documento);
          hojas.push({ jpeg: await aJpeg(c), ancho: c.width, alto: c.height });
          c.width = 0;
        }
        const fecha = new Date().toLocaleDateString('es-AR').replace(/\//g, '-');
        listo = true;
        resolve(new File([pdfDeJpegs(hojas)], `${nombre} escaneado ${fecha}.pdf`, { type: 'application/pdf' }));
        d.close();
      } catch (err) {
        console.warn('No se pudo armar el PDF', err);
        g.disabled = false;
        g.textContent = 'No se pudo: probá de nuevo';
      }
    };
    d.addEventListener('close', () => {
      for (const p of paginas) { URL.revokeObjectURL(p.url); p.foto.width = 0; }
      d.remove();
      if (!listo) resolve(null);
    });
    d.showModal();
    dibujarLista();
  });
}
