// Widgets de la clase 05: decodificadores de descriptores y de selectores
{
  const H = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
  const sizeTxt = n => {
    if (n >= 2 ** 30 && n % 2 ** 30 === 0) return (n / 2 ** 30) + ' GB';
    if (n >= 2 ** 20 && n % 2 ** 20 === 0) return (n / 2 ** 20) + ' MB';
    if (n >= 1024 && n % 1024 === 0) return (n / 1024) + ' KB';
    return n + ' bytes';
  };

  // ---- Decodificador de descriptores ----
  const din = document.getElementById('desc-in');
  if (din) {
    const out = document.getElementById('desc-out'), exp = document.getElementById('desc-exp');
    const f = (k, v, d, on) => '<div class="f' + (on ? ' on' : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p>' + (d ? '<p class="d">' + d + '</p>' : '') + '</div>';
    const run = () => {
      const t = din.value.trim().replace(/[\s_h]/gi, '');
      if (!/^[0-9a-f]{16}$/i.test(t)) { out.innerHTML = ''; exp.textContent = 'Escribí exactamente 16 dígitos hexadecimales (8 bytes).'; return; }
      const d = BigInt('0x' + t);
      const bits = (lo, n) => Number((d >> BigInt(lo)) & ((1n << BigInt(n)) - 1n));
      const limit = bits(0, 16) | (bits(48, 4) << 16);
      const base = (bits(16, 24) | (bits(56, 8) << 24)) >>> 0;
      const type = bits(40, 4), S = bits(44, 1), DPL = bits(45, 2), P = bits(47, 1);
      const AVL = bits(52, 1), L = bits(53, 1), DB = bits(54, 1), G = bits(55, 1);
      const eff = G ? (limit * 4096 + 4095) : limit;   // (para expansión hacia abajo, ver nota en la tabla TIPO)
      const E = (type >> 3) & 1, b2 = (type >> 2) & 1, b1 = (type >> 1) & 1, A = type & 1;
      let tdesc;
      if (!S) tdesc = 'De sistema (TSS, puerta o LDT)';
      else if (E) tdesc = (b2 ? 'Código ajustable' : 'Código') + ', ' + (b1 ? 'ejecución y lectura' : 'solo ejecución');
      else tdesc = (b2 ? 'Datos, expansión hacia abajo' : 'Datos') + ', ' + (b1 ? 'lectura y escritura' : 'solo lectura');
      out.innerHTML =
        f('Base', H(base, 8) + 'h', 'dónde empieza el segmento', true) +
        f('Límite', H(limit, 5) + 'h', 'los 20 bits del descriptor') +
        f('G', G, G ? 'límite en páginas de 4 KB' : 'límite en bytes') +
        f('Límite efectivo', H(eff, 8) + 'h', 'tamaño: ' + sizeTxt(eff + 1), true) +
        f('P', P, P ? 'presente en memoria' : 'ausente: fallo de segmento') +
        f('DPL', DPL, DPL === 0 ? 'núcleo (el más alto)' : DPL === 3 ? 'aplicaciones (el más bajo)' : 'nivel intermedio') +
        f('S', S, S ? 'normal' : 'de sistema') +
        f('Tipo', type.toString(2).padStart(4, '0').slice(0, 3) + ' · A=' + A, tdesc, true) +
        f('D/B', DB, DB ? '32 bits' : '16 bits') +
        f('AVL · bit 21', AVL + ' · ' + L, L ? 'bit L: código de 64 bits (x86-64)' : 'AVL libre para el SO');
      exp.textContent = 'Segmento de ' + sizeTxt(eff + 1) + ' que va de ' + H(base, 8) + 'h a ' + H((base + eff) % 2 ** 32, 8) + 'h. ' + tdesc + ', con privilegio ' + DPL + '.';
    };
    din.addEventListener('input', run);
    document.querySelectorAll('#w-desc button[data-d]').forEach(b => b.addEventListener('click', () => { din.value = b.dataset.d; run(); }));
    run();
  }

  // ---- Decodificador de selectores ----
  const sin = document.getElementById('sel-in');
  if (sin) {
    const bitsEl = document.getElementById('sel-bits'), out = document.getElementById('sel-out');
    const run = () => {
      const t = sin.value.trim();
      if (!/^[0-9a-f]{1,4}$/i.test(t)) { bitsEl.innerHTML = ''; out.textContent = 'Usá de 1 a 4 dígitos hexadecimales.'; return; }
      const s = parseInt(t, 16);
      const idx = s >> 3, ti = (s >> 2) & 1, rpl = s & 3;
      let h = '';
      for (let i = 15; i >= 0; i--) {
        const cls = i >= 3 ? 'ix' : i === 2 ? 'ti' : 'rp';
        h += '<span class="' + cls + '">' + ((s >> i) & 1) + '<small>' + i + '</small></span>';
      }
      bitsEl.innerHTML = h;
      const tabla = ti ? 'LDT activa' : 'GDT';
      let txt = 'Índice ' + idx + ' · TI = ' + ti + ' (' + tabla + ') · RPL = ' + rpl + '. El descriptor está en ' + (ti ? 'LDTR' : 'GDTR') + '.base + ' + idx + ' × 8 = base + ' + H(idx * 8, 4) + 'h.';
      if (idx === 0 && ti === 0) txt += ' Es el selector nulo: se puede cargar en DS, ES, FS o GS, pero usarlo provoca una excepción.';
      out.textContent = txt;
    };
    sin.addEventListener('input', run);
    document.querySelectorAll('#w-sel button[data-s]').forEach(b => b.addEventListener('click', () => { sin.value = b.dataset.s; run(); }));
    run();
  }
}
