// Widgets del anexo: selector y tablas del sistema, POPF y EFLAGS,
// registros de control (CR0, CR3, CR4) y registros de depuración (DR0 a DR7)
{
  const F = (k, v, cls) => '<div class="f' + (cls ? ' ' + cls : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p></div>';
  const hx = (n, d) => (n >>> 0).toString(16).toUpperCase().padStart(d, '0');
  const hexIn = (id, val, len, label) => '<div class="g"><span class="k">' + label + '</span><input id="' + id + '" maxlength="' + len + '" value="' + val + '" aria-label="' + label + ', en hexadecimal"></div>';
  const leerHex = (id, st, key, len, run) => {
    const e = document.getElementById(id);
    if (e) e.addEventListener('change', () => { const v = e.value.trim().toUpperCase().replace(/H$/, ''); if (/^[0-9A-F]+$/.test(v) && v.length <= len) st[key] = v.padStart(len, '0'); run(); });
  };
  const grupo = (key, label, st, opts) => '<div class="g"><span class="k">' + label + '</span>' + opts.map(o => {
    const val = Array.isArray(o) ? o[0] : o, txt = Array.isArray(o) ? o[1] : o;
    return '<button type="button" data-k="' + key + '" data-v="' + val + '"' + (String(st[key]) === String(val) ? ' class="on"' : '') + '>' + txt + '</button>';
  }).join('') + '</div>';
  const enganchar = (cont, st, run) => cont.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.v; st[b.dataset.k] = /^\d+$/.test(v) ? +v : v; run();
  }));
  const presets = (lista) => '<div class="g"><span class="k">Ejemplos</span>' + lista.map((p, i) => '<button type="button" data-p="' + i + '">' + p.n + '</button>').join('') + '</div>';
  // Una fila de bits que se pueden tocar. def: {bit: nombre}; resv: bits que no se pueden tocar
  const fila = (id, val, hi, lo, def, extra) => {
    let h = '<div class="regbits" id="' + id + '">';
    for (let i = hi; i >= lo; i--) {
      const n = def[i], on = val >>> i & 1;
      const cls = 'rb' + (on ? ' uno' : '') + (n === undefined ? ' res' : '') + (extra && extra(i) ? ' ' + extra(i) : '');
      h += '<button type="button" class="' + cls + '" data-b="' + i + '"' + (n === undefined ? ' disabled' : '') + ' aria-label="bit ' + i + (n ? ', ' + n : '') + ', vale ' + on + '"><span class="nm">' + (n || '') + '</span>' + on + '<small>' + i + '</small></button>';
    }
    return h + '</div>';
  };
  const clicBits = (id, fn) => { const e = document.getElementById(id); if (e) e.querySelectorAll('button[data-b]').forEach(b => b.addEventListener('click', () => fn(+b.dataset.b))); };

  // ---- 1. Selector: ¿dónde está su descriptor? ----
  const ws = document.getElementById('w-sel');
  if (ws) {
    const lv = document.getElementById('sel-lv'), out = document.getElementById('sel-out'), exp = document.getElementById('sel-exp');
    const st = { sel: '0023', gb: '00010000', gl: '00FF', lb: '00020000', ll: '0017' };
    const P = [{ n: 'datos del usuario', sel: '0023' }, { n: 'código del núcleo', sel: '0008' }, { n: 'LDT, RPL 3', sel: '000F' }, { n: 'nulo', sel: '0000' }, { n: 'fuera del límite', sel: '0103' }, { n: 'LDT, fuera', sel: '001C' }];
    const run = () => {
      lv.innerHTML = hexIn('s-sel', st.sel, 4, 'Selector') + hexIn('s-gb', st.gb, 8, 'GDTR.base') + hexIn('s-gl', st.gl, 4, 'GDTR.límite') +
        hexIn('s-lb', st.lb, 8, 'LDT base') + hexIn('s-ll', st.ll, 4, 'LDT límite') + presets(P);
      [['s-sel', 'sel', 4], ['s-gb', 'gb', 8], ['s-gl', 'gl', 4], ['s-lb', 'lb', 8], ['s-ll', 'll', 4]].forEach(a => leerHex(a[0], st, a[1], a[2], run));
      lv.querySelectorAll('button[data-p]').forEach(b => b.addEventListener('click', () => { st.sel = P[+b.dataset.p].sel; run(); }));
      const s = parseInt(st.sel, 16) & 0xFFFF, idx = s >>> 3, ti = s >> 2 & 1, rpl = s & 3;
      const base = parseInt(ti ? st.lb : st.gb, 16) >>> 0, lim = parseInt(ti ? st.ll : st.gl, 16);
      const dir = (base + idx * 8) >>> 0, dentro = idx * 8 + 7 <= lim, nulo = !ti && idx === 0;
      out.innerHTML = F('Índice', idx + ' (' + hx(idx, 4) + 'h)') + F('Tabla', ti ? 'LDT' : 'GDT') + F('RPL', rpl) +
        F('Descriptor en', nulo ? '—' : hx(dir, 8) + 'h') + F('¿Dentro del límite?', nulo ? 'nulo' : dentro ? 'sí' : 'no: #GP', nulo ? '' : dentro ? 'ok' : 'no');
      let t = 'El índice son los 13 bits altos: ' + hx(s, 4) + 'h >> 3 = ' + idx + '. El descriptor ocupa 8 bytes, así que está en la base ' + (ti ? 'de la LDT' : 'del GDTR') + ' + 8 × ' + idx + ' = ' + hx(base, 8) + 'h + ' + hx(idx * 8, 4) + 'h. ';
      if (nulo) t = 'Índice 0 en la GDT: es el <b>selector nulo</b>. La entrada 0 de la GDT no se usa. Se puede cargar en DS, ES, FS o GS (para marcar que no se usan), pero un acceso a memoria a través de ese registro da #GP(0). Cargarlo en CS o SS da #GP(0) enseguida.' + (rpl ? ' Con cualquier RPL (' + hx(s, 4) + 'h) sigue siendo nulo.' : '');
      else if (!dentro) t += 'Pero el descriptor termina en el byte ' + hx(idx * 8 + 7, 4) + 'h de la tabla y el límite es ' + hx(lim, 4) + 'h: el procesador da <b>#GP</b> con el código de error ' + hx(s & 0xFFFC, 4) + 'h (el selector sin el RPL). La tabla tiene ' + ((lim + 1) / 8 | 0) + ' descriptores.';
      else t += 'El límite es ' + hx(lim, 4) + 'h, así que la tabla tiene ' + ((lim + 1) / 8 | 0) + ' descriptores y el ' + idx + ' existe. El procesador lo lee y copia la base, el límite y los atributos en la parte oculta del registro de segmento.';
      if (!nulo && rpl) t += ' RPL = ' + rpl + ': el que pide el acceso dice tener nivel ' + rpl + '; para datos se exige max(CPL, RPL) ≤ DPL (Clase 07).';
      if (ti) t += ' TI = 1: la LDT de la tarea actual, la que apunta el LDTR.';
      exp.innerHTML = t;
    };
    run();
  }

  // ---- 2. EFLAGS y POPF ----
  const EFL = { 0: 'CF', 1: '1', 2: 'PF', 4: 'AF', 6: 'ZF', 7: 'SF', 8: 'TF', 9: 'IF', 10: 'DF', 11: 'OF', 12: 'IOPL', 13: 'IOPL', 14: 'NT', 16: 'RF', 17: 'VM', 18: 'AC', 19: 'VIF', 20: 'VIP', 21: 'ID' };
  const we = document.getElementById('w-efl');
  if (we) {
    const lv = document.getElementById('efl-lv'), regs = document.getElementById('efl-regs'), out = document.getElementById('efl-out'), exp = document.getElementById('efl-exp');
    const st = { cur: '00000202', nue: '00000002', cpl: 3 };
    const P = [{ n: 'CLI con POPF, en el nivel 3', cur: '00000202', nue: '00000002', cpl: 3 }, { n: 'el núcleo sube IOPL a 3', cur: '00000202', nue: '00003202', cpl: 0 },
      { n: 'prueba de CPUID', cur: '00000202', nue: '00200202', cpl: 3 }, { n: 'AC = 1', cur: '00000202', nue: '00040202', cpl: 3 }, { n: 'querer entrar a V86', cur: '00000202', nue: '00020202', cpl: 0 },
      { n: 'nivel 1 con IOPL 1', cur: '00001202', nue: '00000002', cpl: 1 }];
    const run = () => {
      const cur = parseInt(st.cur, 16) >>> 0, nue = parseInt(st.nue, 16) >>> 0, iopl = cur >>> 12 & 3, cpl = st.cpl;
      // Qué bits deja cambiar POPF (32 bits, modo protegido, fuera de V86)
      const NOPE = 1 << 19 | 1 << 20 | 1 << 17;              // VIF, VIP, VM: nunca
      let fijos = NOPE;
      if (cpl > 0) fijos |= 3 << 12;                          // IOPL: solo en el nivel 0
      if (cpl > iopl) fijos |= 1 << 9;                        // IF: solo si CPL <= IOPL
      const DEF = 0x3F7FD5;                                   // bits que existen (0 a 21, sin 3, 5, 15)
      let res = (nue & DEF & ~fijos) | (cur & fijos);
      res = (res & ~(1 << 16)) | 2;                           // POPF deja RF = 0; el bit 1 vale 1
      res &= DEF | 2;
      const ign = [];
      [[9, 'IF'], [12, 'IOPL'], [17, 'VM'], [19, 'VIF'], [20, 'VIP']].forEach(([b, n]) => {
        const m = b === 12 ? 3 << 12 : 1 << b;
        if ((nue & m) !== (cur & m) && (fijos & m)) ign.push([b, n]);
      });
      lv.innerHTML = hexIn('e-cur', st.cur, 8, 'EFLAGS antes') + hexIn('e-nue', st.nue, 8, 'En la pila') +
        '<div class="g"><span class="k">CPL</span>' + [0, 1, 2, 3].map(c => '<button type="button" data-k="cpl" data-v="' + c + '"' + (c === cpl ? ' class="on"' : '') + '>' + c + '</button>').join('') + '</div>' + presets(P);
      leerHex('e-cur', st, 'cur', 8, run); leerHex('e-nue', st, 'nue', 8, run); enganchar(lv, st, run);
      lv.querySelectorAll('button[data-p]').forEach(b => b.addEventListener('click', () => Object.assign(st, P[+b.dataset.p]) && run()));
      const ignMask = ign.reduce((m, [b]) => m | (b === 12 ? 3 << 12 : 1 << b), 0);
      regs.innerHTML = '<p class="regtt">El valor en la pila (tocá los bits)</p>' + fila('efl-b', nue, 21, 0, EFL, i => ignMask >>> i & 1 ? 'ign' : '') +
        '<p class="regtt">EFLAGS después de POPF</p>' + fila('efl-r', res, 21, 0, EFL);
      clicBits('efl-b', i => { if (i === 1) return; st.nue = hx(nue ^ 1 << i, 8); run(); });
      out.innerHTML = F('IOPL actual', iopl) + F('EFLAGS final', hx(res, 8) + 'h') + F('Bits ignorados', ign.length ? ign.map(x => x[1]).join(', ') : 'ninguno', ign.length ? 'no' : 'ok');
      const r = [];
      if (cpl > 0) r.push('Con CPL ' + cpl + ', POPF no cambia IOPL: solo el nivel 0 puede hacerlo.');
      if (cpl > iopl) r.push('CPL ' + cpl + ' > IOPL ' + iopl + ': POPF tampoco cambia IF. No hay excepción: el bit queda como estaba, sin aviso. CLI y STI, en cambio, darían #GP.');
      else r.push('CPL ' + cpl + ' ≤ IOPL ' + iopl + ': este código puede cambiar IF, con POPF, CLI o STI.');
      r.push('VM, VIF y VIP no se cambian nunca con POPF fuera de V86. A V86 se entra con IRET desde el nivel 0 o con una conmutación de tarea. RF queda siempre en 0.');
      if ((nue ^ cur) & 1 << 21) r.push('ID cambió: es la prueba clásica de que existe CPUID. En un 486 viejo o un 386, el bit no se puede cambiar.');
      if (res & 1 << 18) r.push('AC = 1: si además CR0.AM = 1, un acceso desalineado en el nivel 3 dará #AC (vector 17).');
      if (res & 1 << 8) r.push('TF = 1: después de la próxima instrucción habrá una trampa #DB de paso a paso.');
      exp.innerHTML = r.join(' ');
    };
    run();
  }

  // ---- 3. Registros de control ----
  const CR = {
    cr0: { def: { 0: 'PE', 1: 'MP', 2: 'EM', 3: 'TS', 4: 'ET', 5: 'NE', 16: 'WP', 18: 'AM', 29: 'NW', 30: 'CD', 31: 'PG' },
      txt: { 0: 'modo protegido', 1: 'WAIT respeta TS', 2: 'sin FPU: las instrucciones x87 dan #NM', 3: 'hubo conmutación de tarea: la próxima instrucción x87 da #NM', 4: 'coprocesador 387 (fijo en 1 en el Pentium)', 5: 'errores de la FPU por #MF (vector 16)', 16: 'el nivel 0 tampoco escribe páginas de solo lectura', 18: 'habilita el chequeo de alineación (con AC = 1 y CPL 3)', 29: 'sin escritura directa ni ciclos de invalidación', 30: 'caché deshabilitada (no se llena)', 31: 'paginación' },
      P: [{ n: 'después del RESET', v: '60000010' }, { n: 'modo protegido, caché activa', v: '00000011' }, { n: 'Linux', v: '80050033' }, { n: 'inválido: PG sin PE', v: '80000010' }, { n: 'inválido: NW sin CD', v: '20000011' }] },
    cr4: { def: { 0: 'VME', 1: 'PVI', 2: 'TSD', 3: 'DE', 4: 'PSE', 5: 'PAE', 6: 'MCE', 7: 'PGE', 8: 'PCE', 9: 'OSFXSR', 10: 'OSXMM', 11: 'UMIP', 12: 'LA57', 13: 'VMXE', 14: 'SMXE', 16: 'FSGS', 17: 'PCIDE', 18: 'OSXSV', 19: 'KL', 20: 'SMEP', 21: 'SMAP', 22: 'PKE', 23: 'CET' },
      txt: { 0: 'IF virtual en modo V86', 1: 'IF virtual en el nivel 3 del modo protegido', 2: 'RDTSC solo en el nivel 0', 3: 'puntos de ruptura de E/S; DR4 y DR5 dan #UD', 4: 'páginas de 4 MB', 5: 'paginación de 3 niveles con entradas de 64 bits (Pentium Pro)', 6: 'habilita #MC, el chequeo de la máquina', 7: 'páginas globales: su TLB sobrevive al cambio de CR3 (Pentium Pro)', 8: 'RDPMC en cualquier nivel (Pentium Pro y Pentium MMX)', 9: 'el SO guarda el estado SSE con FXSAVE', 10: 'el SO atiende #XM', 11: 'SGDT, SIDT, SLDT, STR y SMSW dan #GP en el nivel 3', 12: 'paginación de 5 niveles', 13: 'virtualización VT-x', 14: 'SMX (TXT)', 16: 'RDFSBASE y compañía en el nivel 3', 17: 'identificadores de contexto en la TLB', 18: 'XSAVE y XGETBV', 19: 'Key Locker', 20: 'el núcleo no ejecuta páginas de usuario', 21: 'el núcleo no lee ni escribe páginas de usuario sin avisar (STAC)', 22: 'claves de protección de páginas', 23: 'pila de sombra (CET)' },
      P: [{ n: 'después del RESET', v: '00000000' }, { n: 'Pentium: VME y PSE', v: '00000011' }, { n: 'Linux x86-64 actual', v: '00770EF0' }, { n: 'TSD: RDTSC protegido', v: '00000014' }] },
    cr3: { def: { 3: 'PWT', 4: 'PCD' }, P: [{ n: 'directorio en 1 MB', v: '00100000' }, { n: 'con PCD = 1', v: '00100010' }, { n: 'mal alineado', v: '00100800' }] }
  };
  const wc = document.getElementById('w-cr');
  if (wc) {
    const lv = document.getElementById('cr-lv'), regs = document.getElementById('cr-regs'), out = document.getElementById('cr-out'), exp = document.getElementById('cr-exp');
    const st = { r: 'cr0', cpu: 'hoy', cr0: '60000010', cr4: '00000011', cr3: '00100000' };
    const PENT4 = 0x5F;   // bits de CR4 en el Pentium (P5): VME, PVI, TSD, DE, PSE y MCE
    const run = () => {
      const R = CR[st.r], v = parseInt(st[st.r], 16) >>> 0;
      lv.innerHTML = grupo('r', 'Registro', st, [['cr0', 'CR0'], ['cr3', 'CR3'], ['cr4', 'CR4']]) + hexIn('c-v', st[st.r], 8, st.r.toUpperCase()) +
        (st.r === 'cr4' ? grupo('cpu', 'Procesador', st, [['p5', 'Pentium (1993)'], ['hoy', 'x86 actual']]) : '') + presets(R.P);
      enganchar(lv, st, run);
      const inp = document.getElementById('c-v');
      inp.addEventListener('change', () => { const x = inp.value.trim().toUpperCase().replace(/H$/, ''); if (/^[0-9A-F]{1,8}$/.test(x)) st[st.r] = x.padStart(8, '0'); run(); });
      lv.querySelectorAll('button[data-p]').forEach(b => b.addEventListener('click', () => { st[st.r] = R.P[+b.dataset.p].v; run(); }));
      const flip = i => { st[st.r] = hx(v ^ (1 << i) >>> 0, 8); run(); };
      const malas = [], lista = [];
      if (st.r === 'cr3') {
        const def = Object.assign({}, R.def); for (let i = 12; i < 32; i++) def[i] = i === 31 ? 'base' : '';
        regs.innerHTML = '<p class="regtt">Bits 31 a 0</p>' + fila('cr-b', v, 31, 0, def);
        clicBits('cr-b', flip);
        const base = v & 0xFFFFF000;
        out.innerHTML = F('Directorio de páginas en', hx(base, 8) + 'h') + F('PCD', v >> 4 & 1) + F('PWT', v >> 3 & 1);
        let t = 'Los 20 bits altos son la dirección <b>física</b> del directorio de páginas (siempre alineado a 4 KB, porque los 12 bits bajos se toman como 0). El directorio está en la memoria principal, no dentro de la unidad de paginación: la CPU lo lee de ahí en cada fallo de la TLB.';
        t += (v >> 4 & 1) ? ' PCD = 1: las lecturas del directorio no pasan por la caché.' : ' PCD = 0: el directorio se puede guardar en la caché.';
        t += (v >> 3 & 1) ? ' PWT = 1: las escrituras al directorio usan escritura directa (write-through).' : ' PWT = 0: escritura diferida (write-back) para el directorio.';
        if (v & 0xFE7) t += ' Los bits 11 a 5 y 2 a 0 se ignoran en el Pentium: no forman parte de la dirección.';
        t += ' Escribir CR3 vacía la TLB (salvo las páginas globales, si PGE = 1). Por eso un cambio de proceso es caro.';
        exp.innerHTML = t; return;
      }
      const hi = st.r === 'cr0' ? 31 : 23;
      regs.innerHTML = '<p class="regtt">Bits ' + hi + ' a 0 (tocá los que tienen nombre)</p>' + fila('cr-b', v, hi, 0, R.def,
        st.r === 'cr4' && st.cpu === 'p5' ? (i => (1 << i) & ~PENT4 && v >>> i & 1 ? 'ign' : '') : null);
      clicBits('cr-b', flip);
      Object.keys(R.def).forEach(i => { if (v >>> i & 1) lista.push('<b>' + R.def[i] + '</b>: ' + R.txt[i]); });
      if (st.r === 'cr0') {
        if (v >>> 31 && !(v & 1)) malas.push('PG = 1 con PE = 0: MOV CR0 da #GP. No hay paginación sin modo protegido.');
        if (v >> 29 & 1 && !(v >> 30 & 1)) malas.push('NW = 1 con CD = 0: MOV CR0 da #GP. Es la única combinación inválida de la caché.');
        if (!(v >> 4 & 1)) malas.push('ET = 0: en el Pentium este bit está fijo en 1; escribir 0 no lo cambia.');
        const cd = v >> 30 & 1, nw = v >> 29 & 1;
        lista.push('Caché: ' + (!cd && !nw ? 'normal (CD = 0, NW = 0).' : cd && !nw ? 'no se llena, pero lo que tiene se sigue usando y se mantiene coherente (CD = 1, NW = 0).' : cd && nw ? 'no se llena y tampoco se mantiene coherente: así queda después del RESET (CD = 1, NW = 1).' : 'combinación inválida.'));
        out.innerHTML = F('Modo', v & 1 ? (v >>> 31 ? 'protegido con paginación' : 'protegido sin paginación') : 'real', v & 1 ? 'ok' : '') + F('MSW (bits 15–0)', hx(v & 0xFFFF, 4) + 'h') + F('MOV CR0', malas.some(m => m.includes('#GP')) ? '#GP' : 'válido', malas.some(m => m.includes('#GP')) ? 'no' : 'ok');
      } else {
        if (st.cpu === 'p5' && v & ~PENT4) malas.push('El Pentium original solo tiene VME, PVI, TSD, DE, PSE y MCE: poner en 1 otro bit da #GP. Los marcados en rojo llegaron después.');
        if (v & 1 << 17 && !(v & 1 << 5)) lista.push('Ojo: PCIDE solo se puede poner en 1 en modo de 64 bits.');
        out.innerHTML = F('Bits en 1', lista.length) + F('Pentium (1993)', v & ~PENT4 ? 'no lo acepta' : 'lo acepta', v & ~PENT4 ? 'no' : 'ok') + F('MOV CR4', malas.length ? '#GP' : 'válido', malas.length ? 'no' : 'ok');
      }
      exp.innerHTML = '<ul class="wl">' + malas.map(m => '<li class="mal">' + m + '</li>').join('') + lista.map(m => '<li>' + m + '</li>').join('') + '</ul>' +
        (st.r === 'cr0' ? 'SMSW y LMSW leen y escriben solo los bits 15 a 0, la palabra de estado del 286. LMSW puede poner PE en 1, pero no en 0.' : 'Linux pone en 1 PAE (y PGE, MCE, PSE) apenas arranca, y en un x86 actual también SMEP, SMAP y UMIP para que el núcleo no use por error la memoria del usuario.');
    };
    run();
  }

  // ---- 4. Registros de depuración ----
  const wd = document.getElementById('w-dr');
  if (wd) {
    const lv = document.getElementById('dr-lv'), acc = document.getElementById('dr-acc'), out = document.getElementById('dr-out'), exp = document.getElementById('dr-exp');
    const st = {
      bp: [{ a: '00401000', rw: 0, len: 0, l: 1, g: 0 }, { a: '00402000', rw: 1, len: 3, l: 0, g: 1 }, { a: '00403000', rw: 3, len: 1, l: 0, g: 0 }, { a: '00000000', rw: 0, len: 0, l: 0, g: 0 }],
      de: 0, ge: 1, gd: 0, tipo: 'w', dir: '00402002', tam: 2
    };
    const RWN = ['ejecución', 'escritura', 'E/S', 'lect./escr.'], LENB = [1, 2, 0, 4];
    const run = () => {
      let d7 = (st.ge ? 3 << 8 : 0) | (st.gd ? 1 << 13 : 0);
      st.bp.forEach((b, n) => { d7 |= b.l << 2 * n | b.g << 2 * n + 1 | b.rw << 16 + 4 * n | b.len << 18 + 4 * n; });
      d7 >>>= 0;
      let h = '';
      st.bp.forEach((b, n) => {
        const t = (k, v, txt) => '<button type="button" data-n="' + n + '" data-f="' + k + '" data-v="' + v + '"' + (b[k] === v ? ' class="on"' : '') + '>' + txt + '</button>';
        h += '<div class="drrow"><span class="k">DR' + n + '</span><input id="dr-a' + n + '" maxlength="8" value="' + b.a + '" aria-label="DR' + n + ', dirección lineal en hexadecimal">' +
          '<span class="k">R/W</span>' + [0, 1, 2, 3].map(v => t('rw', v, v.toString(2).padStart(2, '0'))).join('') +
          '<span class="k">LEN</span>' + [0, 1, 2, 3].map(v => t('len', v, v.toString(2).padStart(2, '0'))).join('') +
          ['l', 'g'].map(k => '<button type="button" data-n="' + n + '" data-f="' + k + '" data-v="' + (b[k] ? 0 : 1) + '"' + (b[k] ? ' class="on"' : '') + '>' + k.toUpperCase() + n + ' = ' + b[k] + '</button>').join('') + '</div>';
      });
      h += '<div class="drrow"><span class="k">Además</span>' + grupo('de', 'CR4.DE', st, [[0, '0'], [1, '1']]) + grupo('ge', 'LE = GE', st, [[0, '0'], [1, '1']]) + grupo('gd', 'GD', st, [[0, '0'], [1, '1']]) + '</div>';
      lv.innerHTML = h;
      lv.querySelectorAll('button[data-n]').forEach(b => b.addEventListener('click', () => { st.bp[+b.dataset.n][b.dataset.f] = +b.dataset.v; run(); }));
      st.bp.forEach((b, n) => { const e = document.getElementById('dr-a' + n); e.addEventListener('change', () => { const x = e.value.trim().toUpperCase().replace(/H$/, ''); if (/^[0-9A-F]{1,8}$/.test(x)) b.a = x.padStart(8, '0'); run(); }); });
      enganchar(lv, st, run);
      acc.innerHTML = grupo('tipo', 'Acceso', st, [['x', 'ejecutar'], ['r', 'leer'], ['w', 'escribir'], ['io', 'IN/OUT']]) + hexIn('dr-dir', st.dir, 8, 'Dirección') + grupo('tam', 'Bytes', st, [1, 2, 4]);
      enganchar(acc, st, run); leerHex('dr-dir', st, 'dir', 8, run);
      // Validación de cada punto
      const avisos = [];
      st.bp.forEach((b, n) => {
        if (!b.l && !b.g) return;
        const a = parseInt(b.a, 16) >>> 0, L = LENB[b.len];
        if (b.rw === 2 && !st.de) avisos.push('DR' + n + ': R/W = 10 con CR4.DE = 0 no está definido. Con DE = 1 vigila puertos de E/S.');
        if (b.len === 2) avisos.push('DR' + n + ': LEN = 10 no está definido en el Pentium (en 64 bits quiere decir 8 bytes).');
        if (b.rw === 0 && b.len !== 0) avisos.push('DR' + n + ': un punto de ejecución tiene que tener LEN = 00.');
        if (L > 1 && a % L) avisos.push('DR' + n + ': con LEN = ' + L + ' bytes la dirección tiene que ser múltiplo de ' + L + '. El procesador ignora los bits bajos y vigila ' + hx(a & ~(L - 1), 8) + 'h; Linux rechaza esta configuración.');
      });
      // ¿Qué puntos dispara el acceso?
      const da = parseInt(st.dir, 16) >>> 0, dt = st.tipo === 'x' ? 1 : st.tam;
      let b6 = 0; const razon = [];
      st.bp.forEach((b, n) => {
        const a = parseInt(b.a, 16) >>> 0, L = Math.max(1, LENB[b.len] || 1), lo = a & ~(L - 1) >>> 0;
        const tipoOk = st.tipo === 'x' ? b.rw === 0 : st.tipo === 'w' ? (b.rw === 1 || b.rw === 3) : st.tipo === 'r' ? b.rw === 3 : (b.rw === 2 && st.de);
        const choca = st.tipo === 'x' ? da === a : da < lo + L && lo < da + dt;
        if (tipoOk && choca) {
          b6 |= 1 << n;
          razon.push('DR' + n + (b.l || b.g ? '' : ' (coincide, pero L' + n + ' = G' + n + ' = 0: no hay excepción)'));
        }
      });
      const hab = st.bp.reduce((m, b, n) => m | ((b.l || b.g) && b6 >> n & 1 ? 1 << n : 0), 0);
      out.innerHTML = F('DR7', hx(d7, 8) + 'h') + F('¿#DB?', hab ? 'sí' : 'no', hab ? 'ok' : '') + F('DR6', hab ? hx((0xFFFF0FF0 | b6) >>> 0, 8) + 'h' : '—') +
        F('Clase', hab ? (st.tipo === 'x' ? 'falta' : 'trampa') : '—');
      let t = '';
      if (avisos.length) t += '<ul class="wl">' + avisos.map(x => '<li class="mal">' + x + '</li>').join('') + '</ul>';
      if (hab) t += 'Coincide con ' + razon.join(', ') + '. ' + (st.tipo === 'x' ? 'Un punto de ejecución es una <b>falta</b>: el #DB llega <b>antes</b> de ejecutar la instrucción y el EIP apilado apunta a ella. Para seguir sin volver a parar, el manejador vuelve con RF = 1.' : 'Un punto de datos es una <b>trampa</b>: el #DB llega <b>después</b> del acceso, con el EIP en la instrucción siguiente.');
      else t += razon.length ? 'Coincide con ' + razon.join(', ') + '.' : 'Ningún punto vigila ese acceso' + (st.tipo === 'r' ? ' (ojo: R/W = 01 vigila solo escrituras; para lecturas hace falta 11)' : '') + '.';
      t += ' En DR6, los bits B0 a B3 dicen qué punto disparó; los bits reservados se leen en 1. El procesador no borra DR6: lo tiene que borrar el manejador.';
      if (st.gd) t += ' GD = 1: la próxima instrucción que lea o escriba un DRn dará #DB con BD = 1 (el procesador pone GD = 0 al entrar al manejador).';
      if (st.bp.some(b => b.l)) t += ' Los bits Ln se borran en cada conmutación de tarea por hardware; los Gn, no.';
      exp.innerHTML = t;
    };
    run();
  }
}
