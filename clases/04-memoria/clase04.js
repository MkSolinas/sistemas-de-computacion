// Widgets de la clase 04: simulador de cache de correspondencia directa
{
  // Secuencia clásica de Hennessy & Patterson: cache de 8 bloques, direcciones de palabra.
  // Cada referencia muestra índice (3 bits bajos), etiqueta (bits altos), acierto o fallo.
  const refs = [22, 26, 22, 26, 16, 3, 16, 18, 16];
  const bin = (n, w) => n.toString(2).padStart(w, '0');
  const seqEl = document.getElementById('cache-seq');
  if (seqEl) {
    const table = document.getElementById('cache-table');
    const ref = document.getElementById('cache-ref');
    const exp = document.getElementById('cache-exp');
    const counts = document.getElementById('cache-counts');
    const prev = document.getElementById('cache-prev');
    const next = document.getElementById('cache-next');
    const reset = document.getElementById('cache-reset');

    // Estado de la cache tras ejecutar las primeras n referencias.
    const stateAt = n => {
      const cache = Array.from({ length: 8 }, () => ({ v: 0, tag: null, from: null }));
      let hits = 0, misses = 0, touched = -1, verdict = '';
      for (let j = 0; j < n; j++) {
        const addr = refs[j];
        const idx = addr & 7;             // 3 bits bajos
        const tag = addr >> 3;            // bits altos
        touched = idx;
        if (cache[idx].v === 1 && cache[idx].tag === tag) {
          hits++; verdict = 'hit';
        } else {
          const replace = cache[idx].v === 1;
          misses++; verdict = replace ? 'miss-r' : 'miss';
          cache[idx] = { v: 1, tag, from: addr };
        }
      }
      return { cache, hits, misses, touched, verdict };
    };

    let k = 0;
    const render = () => {
      const s = stateAt(k);
      // tabla
      let rows = '';
      for (let i = 0; i < 8; i++) {
        const c = s.cache[i];
        const on = (k > 0 && i === s.touched) ? ' on' : '';
        const vtxt = c.v ? '1' : '0';
        const tag = c.v ? bin(c.tag, 2) : '—';
        const data = c.v ? 'Mem[' + c.from + ']' : '—';
        rows += '<div class="cell' + on + '"><span class="addr">' + bin(i, 3) + '</span>'
          + '<span class="val">' + vtxt + '</span>'
          + '<span class="val">' + tag + '</span>'
          + '<span class="val">' + data + '</span></div>';
      }
      table.innerHTML = rows;

      if (k === 0) {
        ref.innerHTML = 'Cache vacía. Pulsá <b>Siguiente</b> para la primera referencia.';
        exp.textContent = 'Los 3 bits bajos de la dirección eligen el índice; los bits altos son la etiqueta.';
      } else {
        const addr = refs[k - 1];
        const idx = addr & 7, tag = addr >> 3;
        const v = s.verdict;
        const label = v === 'hit' ? '✓ ACIERTO (hit)' : (v === 'miss-r' ? '✗ FALLO (miss) · reemplaza' : '✗ FALLO (miss)');
        ref.innerHTML = 'Ref. ' + k + ' de 9 — dirección <b>' + addr + '</b> = <code>' + bin(addr, 5) + '</code>'
          + '  →  etiqueta <code>' + bin(tag, 2) + '</code> · índice <code>' + bin(idx, 3) + '</code> (' + idx + ')'
          + '  →  <b>' + label + '</b>';
        if (v === 'hit')
          exp.textContent = 'La entrada ' + idx + ' es válida y su etiqueta coincide: el dato está en la cache.';
        else if (v === 'miss-r')
          exp.textContent = 'La entrada ' + idx + ' estaba ocupada por otra etiqueta: se trae el bloque de memoria y se reemplaza.';
        else
          exp.textContent = 'La entrada ' + idx + ' estaba vacía (o sin esa etiqueta): se trae el bloque de memoria y se guarda.';
      }
      counts.textContent = 'Aciertos: ' + s.hits + '   ·   Fallos: ' + s.misses;
      prev.disabled = k === 0;
      next.disabled = k === refs.length;
    };

    prev.addEventListener('click', () => { if (k > 0) { k--; render(); } });
    next.addEventListener('click', () => { if (k < refs.length) { k++; render(); } });
    reset.addEventListener('click', () => { k = 0; render(); });
    render();
  }
}
