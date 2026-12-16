// Widgets de la clase 06: traductor de direcciones lineales y decodificador de entradas PDE/PTE
{
  const H = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');

  // ---- Traductor de direcciones lineales ----
  const lin = document.getElementById('lin-in');
  if (lin) {
    const bitsEl = document.getElementById('lin-bits'), out = document.getElementById('lin-out'), exp = document.getElementById('lin-exp');
    const cr3In = document.getElementById('cr3-in');
    let modo = '4k';
    // Campos de cada modo: [nombre, clase, bits]
    const MODOS = {
      '4k':  { ancho: 32, campos: [['Directorio', 'ix', 10], ['Tabla', 'tb', 10], ['Desplazamiento', 'of', 12]] },
      '4m':  { ancho: 32, campos: [['Directorio', 'ix', 10], ['Desplazamiento', 'of', 22]] },
      '64':  { ancho: 48, campos: [['PML4', 'ix', 9], ['PDPT', 'tb', 9], ['PD', 'pd', 9], ['PT', 'pt', 9], ['Desplazamiento', 'of', 12]] }
    };
    const f = (k, v, d, on) => '<div class="f' + (on ? ' on' : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p>' + (d ? '<p class="d">' + d + '</p>' : '') + '</div>';
    const run = () => {
      const m = MODOS[modo];
      const dig = m.ancho / 4;
      const t = lin.value.trim().replace(/^0x/i, '').replace(/[\s_h]/gi, '');
      if (!new RegExp('^[0-9a-f]{1,' + dig + '}$', 'i').test(t)) { bitsEl.innerHTML = ''; out.innerHTML = ''; exp.textContent = 'Escribí hasta ' + dig + ' dígitos hexadecimales.'; return; }
      const v = BigInt('0x' + t);
      // Tira de bits agrupada por campo
      let h = '', pos = m.ancho, vals = [];
      m.campos.forEach(([nom, cls, n]) => {
        const lo = pos - n;
        const val = Number((v >> BigInt(lo)) & ((1n << BigInt(n)) - 1n));
        vals.push(val);
        let b = '';
        for (let i = pos - 1; i >= lo; i--) b += ((v >> BigInt(i)) & 1n).toString();
        h += '<span class="' + cls + '" style="flex:' + n + ' 1 0"><b>' + b.replace(/(.{4})(?=.)/g, '$1 ') + '</b><small>' + nom + ' · ' + (pos - 1) + '–' + lo + '</small></span>';
        pos = lo;
      });
      bitsEl.innerHTML = h;
      bitsEl.classList.toggle('w48', m.ancho === 48);
      if (modo === '4k') {
        const cr3 = parseInt((cr3In.value || '0').replace(/^0x/i, ''), 16) >>> 0 & 0xFFFFF000;
        const pde = (cr3 + vals[0] * 4) >>> 0;
        out.innerHTML =
          f('Índice directorio', vals[0], 'entrada ' + vals[0] + ' de 1024', true) +
          f('Dirección de la PDE', H(pde, 8) + 'h', 'CR3 + ' + vals[0] + ' × 4') +
          f('Índice tabla', vals[1], 'entrada ' + vals[1] + ' de 1024', true) +
          f('Offset de la PTE', '+' + H(vals[1] * 4, 3) + 'h', 'base de la tabla + ' + vals[1] + ' × 4') +
          f('Desplazamiento', H(vals[2], 3) + 'h', 'byte ' + vals[2] + ' de la página de 4 KB', true);
        exp.textContent = 'Dos accesos a tablas antes del dato: la entrada ' + vals[0] + ' del directorio (en ' + H(pde, 8) + 'h) da la base de la tabla de páginas; su entrada ' + vals[1] + ' da el marco físico, y a ese marco se le suman ' + H(vals[2], 3) + 'h.';
      } else if (modo === '4m') {
        const cr3 = parseInt((cr3In.value || '0').replace(/^0x/i, ''), 16) >>> 0 & 0xFFFFF000;
        const pde = (cr3 + vals[0] * 4) >>> 0;
        out.innerHTML =
          f('Índice directorio', vals[0], 'entrada ' + vals[0] + ' de 1024', true) +
          f('Dirección de la PDE', H(pde, 8) + 'h', 'CR3 + ' + vals[0] + ' × 4') +
          f('Desplazamiento', H(vals[1], 6) + 'h', 'dentro de la página de 4 MB (22 bits)', true);
        exp.textContent = 'Un solo acceso a tabla: la entrada ' + vals[0] + ' del directorio tiene PS = 1 y apunta directo a una página de 4 MB; se le suman ' + H(vals[1], 6) + 'h.';
      } else {
        out.innerHTML =
          f('PML4', vals[0], 'nivel 4 (CR3 apunta acá)', true) +
          f('PDPT', vals[1], 'nivel 3') +
          f('PD', vals[2], 'nivel 2') +
          f('PT', vals[3], 'nivel 1') +
          f('Desplazamiento', H(vals[4], 3) + 'h', 'byte ' + vals[4] + ' de la página', true);
        exp.textContent = 'Cuatro accesos a tablas antes del dato, cada uno con 9 bits (512 entradas de 8 bytes = 4 KB por tabla). Por eso la TLB es todavía más importante en x86-64.';
      }
    };
    lin.addEventListener('input', run);
    if (cr3In) cr3In.addEventListener('input', run);
    document.querySelectorAll('#w-lin button[data-m]').forEach(b => b.addEventListener('click', () => {
      modo = b.dataset.m; lin.value = b.dataset.v;
      document.querySelectorAll('#w-lin button[data-m]').forEach(x => x.classList.toggle('sel', x === b));
      if (cr3In) cr3In.parentElement.style.visibility = modo === '64' ? 'hidden' : '';
      run();
    }));
    run();
  }

  // ---- Decodificador de entradas de directorio y de tabla de páginas ----
  const ein = document.getElementById('pte-in');
  if (ein) {
    const out = document.getElementById('pte-out'), exp = document.getElementById('pte-exp'), bitsEl = document.getElementById('pte-bits');
    const f = (k, v, d, on) => '<div class="f' + (on ? ' on' : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p>' + (d ? '<p class="d">' + d + '</p>' : '') + '</div>';
    let tipo = 'pte';
    const run = () => {
      const t = ein.value.trim().replace(/^0x/i, '').replace(/[\s_h]/gi, '');
      if (!/^[0-9a-f]{1,8}$/i.test(t)) { out.innerHTML = ''; bitsEl.innerHTML = ''; exp.textContent = 'Escribí hasta 8 dígitos hexadecimales (32 bits).'; return; }
      const e = parseInt(t, 16) >>> 0;
      const b = i => (e >>> i) & 1;
      const P = b(0), RW = b(1), US = b(2), PWT = b(3), PCD = b(4), A = b(5), D = b(6), PS = b(7), G = b(8), AVL = (e >>> 9) & 7;
      const grande = tipo === 'pde' && PS === 1;
      const base = grande ? (e & 0xFFC00000) >>> 0 : (e & 0xFFFFF000) >>> 0;
      // Tira de 32 bits
      const nombres = { 0: 'P', 1: 'R/W', 2: 'U/S', 3: 'PWT', 4: 'PCD', 5: 'A', 6: 'D', 7: tipo === 'pde' ? 'PS' : 'PAT', 8: 'G', 9: 'AVL', 10: 'AVL', 11: 'AVL' };
      let h = '';
      for (let i = 31; i >= 0; i--) {
        const cls = i >= 12 ? 'ix' : i >= 9 ? 'av' : 'at';
        h += '<span class="' + cls + '">' + b(i) + '<small>' + (i >= 12 ? i : nombres[i]) + '</small></span>';
      }
      bitsEl.innerHTML = h;
      if (!P) {
        out.innerHTML = f('P', 0, 'no presente', true);
        exp.textContent = 'P = 0: la página (o la tabla) no está en memoria. Cualquier acceso provoca un fallo de página (excepción 14) y CR2 guarda la dirección lineal. El procesador ignora los otros 31 bits, así que el SO puede usarlos para anotar dónde quedó la página en el disco.';
        return;
      }
      let html =
        f(grande ? 'Base (31–22)' : 'Base (31–12)', H(base, 8) + 'h', tipo === 'pte' ? 'marco físico de 4 KB' : grande ? 'página física de 4 MB' : 'tabla de páginas', true) +
        f('P', P, 'presente') +
        f('R/W', RW, RW ? 'lectura y escritura' : 'solo lectura') +
        f('U/S', US, US ? 'usuario (PL 3) puede entrar' : 'solo supervisor (PL 0, 1, 2)', true) +
        f('PWT · PCD', PWT + ' · ' + PCD, (PCD ? 'sin cache' : 'con cache') + ', ' + (PWT ? 'write-through' : 'write-back')) +
        f('A', A, A ? 'ya fue accedida' : 'no accedida todavía') +
        f('D', D, tipo === 'pde' && !grande ? 'se ignora en el directorio' : D ? 'sucia: fue escrita' : 'limpia');
      if (tipo === 'pde') html += f('PS', PS, PS ? 'página de 4 MB (con CR4.PSE = 1)' : 'apunta a una tabla de 4 KB', PS === 1);
      html += f('G · AVL', G + ' · ' + AVL, 'G: global (no se borra de la TLB al cambiar CR3). AVL: libres para el SO');
      out.innerHTML = html;
      const que = tipo === 'pte' ? 'Página de 4 KB en el marco ' + H(base, 8) + 'h' : grande ? 'Página de 4 MB en ' + H(base, 8) + 'h' : 'Tabla de páginas en ' + H(base, 8) + 'h';
      exp.textContent = que + ', presente, ' + (RW ? 'de lectura y escritura' : 'de solo lectura') + ', ' + (US ? 'accesible desde el nivel usuario' : 'solo para el sistema operativo') + (D && (tipo === 'pte' || grande) ? ', y modificada: antes de desalojarla hay que copiarla al disco.' : '.');
    };
    ein.addEventListener('input', run);
    document.querySelectorAll('#w-pte button[data-e]').forEach(bt => bt.addEventListener('click', () => {
      tipo = bt.dataset.t; ein.value = bt.dataset.e;
      document.querySelectorAll('#w-pte button[data-e]').forEach(x => x.classList.toggle('sel', x === bt));
      run();
    }));
    run();
  }
}
