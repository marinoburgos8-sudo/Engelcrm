// Escanear un papel con la camara del celular: una foto por pagina -> un PDF.
// Todo pasa en el celular; despues se sube como cualquier archivo.
import { esc } from './util.js';
import { icono } from './iconos.js';

const MAX_LADO = 1800;   // pixeles del lado mas largo de cada pagina
const CALIDAD = 0.78;    // JPEG

// Arma un PDF con una imagen JPEG por pagina (ancho A4, alto segun la foto)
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
    obj(5 + i * 3, [`<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} /ColorSpace /${p.gris ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream']);
  });
  const total = 3 + n * 3;
  const xref = largo;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) poner(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  poner(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}

// Foto -> JPEG achicado (y girado), en color o "documento" (gris con mas contraste)
async function procesar(original, giro, documento) {
  const bmp = await createImageBitmap(original, { imageOrientation: 'from-image' });
  const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * escala), h = Math.round(bmp.height * escala);
  const vertical = giro % 180 !== 0;
  const c = document.createElement('canvas');
  c.width = vertical ? h : w;
  c.height = vertical ? w : h;
  const g = c.getContext('2d', { willReadFrequently: documento });
  g.imageSmoothingQuality = 'high';
  g.translate(c.width / 2, c.height / 2);
  g.rotate(giro * Math.PI / 180);
  g.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  if (documento) {
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    // Niveles automaticos: lo mas oscuro va a negro y el fondo (papel) a blanco
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
    const total = d.length / 4;
    let acum = 0, negro = 0, blanco = 255;
    for (let v = 0; v < 256; v++) { acum += hist[v]; if (acum > total * 0.02) { negro = v; break; } }
    acum = 0;
    for (let v = 255; v >= 0; v--) { acum += hist[v]; if (acum > total * 0.25) { blanco = v; break; } }
    const rango = Math.max(30, blanco - negro);
    for (let i = 0; i < d.length; i += 4) {
      const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      const v = Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, (y - negro) / rango), 1.2) * 255)));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    g.putImageData(img, 0, 0);
  }
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', CALIDAD));
  const res = { jpeg: new Uint8Array(await blob.arrayBuffer()), ancho: c.width, alto: c.height, gris: false };
  c.width = 0; c.height = 0;
  return res;
}

/**
 * Abre el escaner. Devuelve un File PDF (o null si se cancela).
 * nombre: como se llama el papel (para el nombre del archivo)
 */
export function escanear(nombre) {
  return new Promise(resolve => {
    const paginas = []; // { archivo, url, giro }
    let documento = true;
    const d = document.createElement('dialog');
    d.className = 'dialogo dialogo-escaner';
    d.innerHTML = `<form method="dialog">
      <h2>Escanear: ${esc(nombre)}</h2>
      <p class="chico">Sacale una foto a cada página, con buena luz y el papel derecho sobre una mesa. Al final se guarda todo junto como un PDF.</p>
      <div class="escaner-paginas" id="esc-paginas"></div>
      <label class="btn btn-primario escaner-foto">${icono('foto')} <span id="esc-texto-foto">Sacar foto de la página 1</span>
        <input type="file" accept="image/*" capture="environment" id="esc-camara" hidden></label>
      <label class="btn escaner-subir">${icono('adjunto')} O elegir fotos ya sacadas<input type="file" accept="image/*" multiple id="esc-galeria" hidden></label>
      <label class="check"><input type="checkbox" id="esc-doc" checked> Modo documento (blanco y negro, más legible)</label>
      <div class="botones">
        <button type="button" class="btn" value="cancelar">Cancelar</button>
        <button type="submit" class="btn btn-primario" value="ok" id="esc-guardar" disabled>Guardar PDF</button>
      </div>
    </form>`;
    document.body.appendChild(d);
    const $ = s => d.querySelector(s);
    const dibujar = () => {
      $('#esc-paginas').innerHTML = paginas.map((p, i) => `<figure class="escaner-pag" data-i="${i}">
          <img src="${esc(p.url)}" alt="Página ${i + 1}" class="giro-${p.giro} ${documento ? 'modo-doc' : ''}">
          <figcaption>${i + 1}
            <button type="button" class="btn-icono" data-girar title="Girar" aria-label="Girar página ${i + 1}">${icono('intercambio')}</button>
            <button type="button" class="btn-icono" data-quitar title="Quitar" aria-label="Quitar página ${i + 1}">${icono('basura')}</button>
          </figcaption></figure>`).join('');
      $('#esc-texto-foto').textContent = `Sacar foto de la página ${paginas.length + 1}`;
      const g = $('#esc-guardar');
      g.disabled = !paginas.length;
      g.textContent = paginas.length ? `Guardar PDF (${paginas.length} página${paginas.length === 1 ? '' : 's'})` : 'Guardar PDF';
    };
    const agregar = files => {
      for (const f of files) if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name)) paginas.push({ archivo: f, url: URL.createObjectURL(f), giro: 0 });
      dibujar();
    };
    $('#esc-camara').addEventListener('change', e => { agregar([...e.target.files]); e.target.value = ''; });
    $('#esc-galeria').addEventListener('change', e => { agregar([...e.target.files]); e.target.value = ''; });
    $('#esc-doc').addEventListener('change', e => { documento = e.target.checked; dibujar(); });
    $('#esc-paginas').addEventListener('click', e => {
      const fig = e.target.closest('[data-i]');
      if (!fig) return;
      const p = paginas[fig.dataset.i];
      if (e.target.closest('[data-girar]')) p.giro = (p.giro + 90) % 360;
      if (e.target.closest('[data-quitar]')) { URL.revokeObjectURL(p.url); paginas.splice(fig.dataset.i, 1); }
      dibujar();
    });
    let listo = false;
    const terminar = valor => { listo = true; resolve(valor); d.close(); };
    $('[value=cancelar]').onclick = () => d.close();
    $('form').onsubmit = async e => {
      e.preventDefault();
      if (!paginas.length) return;
      const g = $('#esc-guardar');
      g.disabled = true;
      g.textContent = 'Armando el PDF…';
      try {
        const hojas = [];
        for (const p of paginas) hojas.push(await procesar(p.archivo, p.giro, documento));
        const fecha = new Date().toLocaleDateString('es-AR').replace(/\//g, '-');
        terminar(new File([pdfDeJpegs(hojas)], `${nombre} escaneado ${fecha}.pdf`, { type: 'application/pdf' }));
      } catch (err) {
        console.warn('No se pudo armar el PDF', err);
        g.disabled = false;
        g.textContent = 'No se pudo: probá de nuevo';
      }
    };
    d.addEventListener('close', () => {
      for (const p of paginas) URL.revokeObjectURL(p.url);
      d.remove();
      if (!listo) resolve(null);
    });
    d.showModal();
  });
}
