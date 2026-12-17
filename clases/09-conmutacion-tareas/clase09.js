// Widgets de la clase 09: descriptores de TSS y de puerta de tarea, simulador de
// conmutación de tareas y verificador del mapa de bits de E/S
{
  const F = (k, v, cls) => '<div class="f' + (cls ? ' ' + cls : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p></div>';
  const grupo = (key, label, st, opts) => {
    const vals = opts || [0, 1, 2, 3];
    return '<div class="g"><span class="k">' + label + '</span>' + vals.map(v => {
      const val = Array.isArray(v) ? v[0] : v, txt = Array.isArray(v) ? v[1] : v;
      return '<button type="button" data-k="' + key + '" data-v="' + val + '"' + (String(st[key]) === String(val) ? ' class="on"' : '') + '>' + txt + '</button>';
    }).join('') + '</div>';
  };
  const enganchar = (cont, st, run) => cont.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.v; st[b.dataset.k] = /^\d+$/.test(v) ? +v : v; run();
  }));
  const hx = (n, d) => (n >>> 0).toString(16).toUpperCase().padStart(d, '0');
  const hexIn = (id, val, len, label) => '<div class="g"><span class="k">' + label + '</span><input id="' + id + '" maxlength="' + len + '" value="' + val + '" aria-label="' + label + ', en hexadecimal"></div>';
  const leerHex = (id, st, key, len, run) => {
    const e = document.getElementById(id);
    if (e) e.addEventListener('change', () => { const v = e.value.trim().toUpperCase(); if (/^[0-9A-F]+$/.test(v) && v.length <= len) st[key] = v.padStart(len, '0'); run(); });
  };

  // ---- 1. Armá el descriptor: TSS o puerta de tarea ----
  const wd = document.getElementById('w-desc');
  if (wd) {
    const lv = document.getElementById('desc-lv'), bits = document.getElementById('desc-bits'), out = document.getElementById('desc-out'), exp = document.getElementById('desc-exp');
    const st = { k: 'tss', base: '00120000', lim: '00067', g: 0, dpl: 0, b: 0, p: 1, sel: '0030' };
    const run = () => {
      lv.innerHTML = grupo('k', 'Descriptor', st, [['tss', 'TSS de 32 bits'], ['pt', 'puerta de tarea']]) +
        (st.k === 'tss'
          ? hexIn('d-base', st.base, 8, 'Base') + hexIn('d-lim', st.lim, 5, 'Límite') + grupo('g', 'G', st, [0, 1]) + grupo('b', 'B ocupada', st, [0, 1])
          : hexIn('d-sel', st.sel, 4, 'Selector TSS')) +
        grupo('dpl', 'DPL', st) + grupo('p', 'P', st, [0, 1]);
      enganchar(lv, st, run);
      leerHex('d-base', st, 'base', 8, run); leerHex('d-lim', st, 'lim', 5, run); leerHex('d-sel', st, 'sel', 4, run);
      let alta, baja, avisos = [], ok = true;
      if (st.k === 'tss') {
        const base = parseInt(st.base, 16) >>> 0, lim = parseInt(st.lim, 16) & 0xFFFFF, tipo = st.b ? 0xB : 0x9;
        alta = ((base >>> 24) << 24 | st.g << 23 | (lim >>> 16) << 16 | st.p << 15 | st.dpl << 13 | tipo << 8 | (base >>> 16 & 255)) >>> 0;
        baja = ((base & 0xFFFF) << 16 | (lim & 0xFFFF)) >>> 0;
        const bytes = st.g ? lim * 4096 + 4095 : lim;
        bits.innerHTML = '<p class="bitlbl"><span>31 · doble palabra alta (+4)</span><span>0</span></p>' +
          '<div class="bits dtss"><span class="k">' + hx(base >>> 24, 2) + '<small>base 31–24</small></span><span class="p">' + st.g + '<small>G</small></span><span class="z">00<small>0 · 0</small></span><span class="z">0<small>AVL</small></span>' +
          '<span class="k">' + hx(lim >>> 16, 1) + '<small>lím. 19–16</small></span><span class="p">' + st.p + '<small>P</small></span><span class="p">' + st.dpl.toString(2).padStart(2, '0') + '<small>DPL</small></span><span class="z">0<small>S</small></span>' +
          '<span class="g">10' + st.b + '1<small>TIPO</small></span><span class="k">' + hx(base >>> 16 & 255, 2) + '<small>base 23–16</small></span></div>' +
          '<p class="bitlbl"><span>31 · doble palabra baja (+0)</span><span>0</span></p>' +
          '<div class="bits gate2"><span class="k">' + hx(base & 0xFFFF, 4) + '<small>base 15–0</small></span><span class="k">' + hx(lim & 0xFFFF, 4) + '<small>límite 15–0</small></span></div>';
        if (bytes < 0x67) { ok = false; avisos.push('El límite es ' + hx(bytes, 2) + 'h, menor que 67h: al conmutar a esta tarea el procesador da #TS con este selector. Un TSS de 32 bits ocupa como mínimo 104 bytes (0 a 67h).'); }
        else if (bytes === 0x67) avisos.push('Límite 67h: el TSS tiene los 104 bytes de la parte fija y nada más. No hay mapa de bits de E/S: si CPL > IOPL, toda instrucción IN u OUT da #GP(0).');
        else avisos.push('El TSS mide ' + (bytes + 1) + ' bytes: después de la parte fija (0 a 67h) queda lugar para datos del SO y el mapa de bits de E/S.');
        avisos.push(st.b ? 'TIPO 1011b (Bh): tarea ocupada. Un CALL o JMP a ella daría #GP; solo se puede volver con IRET si está en la cadena de anidamiento.' : 'TIPO 1001b (9): tarea disponible. Un CALL o JMP a ella puede conmutar.');
        avisos.push('Pueden hacer CALL o JMP directo a este TSS los códigos con máx(CPL, RPL) ≤ ' + st.dpl + '.');
      } else {
        const sel = parseInt(st.sel, 16) & 0xFFFF;
        alta = (st.p << 15 | st.dpl << 13 | 0x5 << 8) >>> 0;
        baja = (sel << 16) >>> 0;
        bits.innerHTML = '<p class="bitlbl"><span>31 · doble palabra alta (+4)</span><span>0</span></p>' +
          '<div class="bits gate"><span class="z">reservado<small>31–16</small></span><span class="p">' + st.p + '<small>P</small></span><span class="p">' + st.dpl.toString(2).padStart(2, '0') + '<small>DPL</small></span><span class="z">0<small>S</small></span><span class="g">0101<small>TIPO</small></span><span class="z">reservado<small>7–0</small></span></div>' +
          '<p class="bitlbl"><span>31 · doble palabra baja (+0)</span><span>0</span></p>' +
          '<div class="bits gate2"><span class="g">' + hx(sel, 4) + '<small>selector del TSS</small></span><span class="z">reservado<small>15–0</small></span></div>';
        if (sel & 4) { ok = false; avisos.push('El selector tiene TI = 1 (LDT): los descriptores de TSS solo pueden estar en la GDT. Al usar la puerta, #GP con el selector del TSS.'); }
        if ((sel & 0xFFF8) === 0) { ok = false; avisos.push('Selector nulo: la puerta no lleva a ningún TSS.'); }
        if (sel & 3) avisos.push('El RPL del selector (' + (sel & 3) + ') no se usa: en una puerta de tarea el procesador lo ignora.');
        avisos.push('Pueden usar la puerta (con CALL, JMP o INT n) los códigos con máx(CPL, RPL) ≤ ' + st.dpl + '. El DPL del TSS de destino no se revisa: la puerta es justamente la forma de dar acceso a un TSS con DPL más privilegiado.');
      }
      if (!st.p) { ok = false; avisos.unshift('P = 0: el descriptor no es válido; usarlo da #NP con su selector.'); }
      const bytes8 = [baja & 255, baja >>> 8 & 255, baja >>> 16 & 255, baja >>> 24, alta & 255, alta >>> 8 & 255, alta >>> 16 & 255, alta >>> 24].map(b => hx(b, 2)).join(' ');
      out.innerHTML = F('Doble palabra alta', hx(alta, 8)) + F('Doble palabra baja', hx(baja, 8)) + F('En memoria (+0 … +7)', bytes8) + F('¿Sirve para conmutar?', ok ? 'sí' : 'no', ok ? 'ok' : 'no');
      exp.innerHTML = avisos.join(' ');
    };
    run();
  }

  // ---- 2. Simulador de conmutación de tareas ----
  const ws = document.getElementById('w-sw');
  if (ws) {
    const lv = document.getElementById('sw-lv'), cfg = document.getElementById('sw-cfg'), tab = document.getElementById('sw-tab'), pasosEl = document.getElementById('sw-pasos'), out = document.getElementById('sw-out'), exp = document.getElementById('sw-exp');
    const SEL = { A: 0x28, B: 0x30, C: 0x38 }, PUERTA = 0x40, VEC = 0x50;
    const nombre = s => Object.keys(SEL).find(k => SEL[k] === s);
    const conf = { cA: 3, cB: 0, cC: 3, dA: 0, dB: 0, dC: 3, dP: 3, dI: 0 };
    const st = { op: 'call', dst: 'B' };
    let mundo, pasos = [], vista = 0, resultado = null;
    const inicial = () => ({
      run: 'A', ts: 0,
      t: { A: { b: 1, nt: 0, link: 0 }, B: { b: 0, nt: 0, link: 0 }, C: { b: 0, nt: 0, link: 0 } }
    });
    const clon = m => JSON.parse(JSON.stringify(m));
    mundo = inicial();
    const cpl = k => conf['c' + k], dtss = k => conf['d' + k];

    const ejecutar = () => {
      const m = clon(mundo), vieja = m.run, op = st.op;
      const L = [];   // [texto, estado después del paso, ok]
      const paso = (txt, ok = true) => L.push([txt, clon(m), ok]);
      let nueva = null, err = null;
      const c = cpl(vieja);
      // 1. de dónde sale el selector
      if (op === 'iret') {
        if (!m.t[vieja].nt) {
          paso('NT = 0 en EFLAGS: IRET es un retorno de interrupción común, dentro de la misma tarea. No hay conmutación.');
          return { L, err: null, nada: true };
        }
        nueva = nombre(m.t[vieja].link);
        paso('NT = 1: IRET es un retorno de tarea. El selector del TSS nuevo sale del campo de enlace del TSS actual: ' + hx(m.t[vieja].link, 4) + 'h (tarea ' + nueva + ').');
      } else if (op === 'pt') {
        nueva = 'B';
        paso('El selector ' + hx(PUERTA, 4) + 'h apunta a una puerta de tarea. La puerta da el selector del TSS: ' + hx(SEL.B, 4) + 'h (tarea B).');
      } else if (op === 'int' || op === 'irq') {
        nueva = 'C';
        paso((op === 'int' ? 'INT ' + hx(VEC, 2) + 'h' : 'Una interrupción de hardware con vector ' + hx(VEC, 2) + 'h') + ': la entrada de la IDT es una puerta de tarea, que da el selector ' + hx(SEL.C, 4) + 'h (tarea C).');
      } else {
        nueva = st.dst;
        paso('El operando de ' + op.toUpperCase() + ' (' + hx(SEL[nueva], 4) + 'h:0) apunta a un descriptor de TSS: conmutación directa a la tarea ' + nueva + '. El desplazamiento se ignora.');
      }
      // 2. privilegio
      if (op === 'jmp' || op === 'call') {
        const ok = c <= dtss(nueva);
        paso('Privilegio: máx(CPL, RPL) = ' + c + (ok ? ' ≤ ' : ' > ') + dtss(nueva) + ', el DPL del descriptor del TSS de ' + nueva + '.', ok);
        if (!ok) err = '#GP(' + hx(SEL[nueva], 4) + 'h)';
      } else if (op === 'pt') {
        const ok = c <= conf.dP;
        paso('Privilegio: máx(CPL, RPL) = ' + c + (ok ? ' ≤ ' : ' > ') + conf.dP + ', el DPL de la puerta. El DPL del TSS de B (' + dtss('B') + ') no se revisa.', ok);
        if (!ok) err = '#GP(' + hx(PUERTA, 4) + 'h)';
      } else if (op === 'int') {
        const ok = c <= conf.dI;
        paso('Privilegio: CPL = ' + c + (ok ? ' ≤ ' : ' > ') + conf.dI + ', el DPL de la puerta de la IDT (se revisa solo en INT n).', ok);
        if (!ok) err = '#GP(' + hx(VEC * 8 + 2, 4) + 'h)';
      } else {
        paso('Privilegio: ' + (op === 'irq' ? 'una interrupción de hardware' : 'IRET') + ' no revisa ningún DPL.');
      }
      if (err) return { L, err };
      // 3-4. descriptor y disponibilidad
      paso('El descriptor del TSS de ' + nueva + ' está presente (P = 1) y su límite es ≥ 67h.');
      if (nueva === vieja && op !== 'iret') {
        paso('Disponibilidad: el TSS de ' + nueva + ' es el de la tarea que se está ejecutando, y tiene B = 1. Una tarea no puede llamarse a sí misma.', false);
        return { L, err: '#GP(' + hx(SEL[nueva], 4) + 'h)' };
      }
      if (op === 'iret') {
        const ok = m.t[nueva].b === 1;
        paso('Disponibilidad: para IRET, la tarea de destino tiene que estar ocupada (B = 1), porque es la que quedó esperando en la cadena. B = ' + m.t[nueva].b + '.', ok);
        if (!ok) return { L, err: '#TS(' + hx(SEL[nueva], 4) + 'h)' };
      } else {
        const ok = m.t[nueva].b === 0;
        paso('Disponibilidad: la tarea nueva tiene que estar libre (B = 0). B = ' + m.t[nueva].b + (ok ? '.' : ': está en la cadena de anidamiento, esperando volver. Las tareas no son reentrantes.'), ok);
        if (!ok) return { L, err: '#GP(' + hx(SEL[nueva], 4) + 'h)' };
      }
      // 5-6. tarea vieja
      if (op === 'jmp' || op === 'iret') { m.t[vieja].b = 0; paso('Tarea vieja (' + vieja + '): B ← 0, porque con ' + op.toUpperCase() + ' no se va a volver a ella.'); }
      else paso('Tarea vieja (' + vieja + '): B queda en 1. Está suspendida, esperando que la nueva vuelva con IRET.');
      if (op === 'iret') { m.t[vieja].nt = 0; paso('IRET: NT ← 0 en la copia de EFLAGS de ' + vieja + ' que se va a guardar.'); }
      // 7. guardar
      paso('Guarda el estado de ' + vieja + ' en su TSS, el que apunta el TR actual (' + hx(SEL[vieja], 4) + 'h): EAX…EDI, ES…GS, EFLAGS y EIP. No guarda CR3 ni LDTR.');
      // 8. nueva: NT, enlace y B
      if (op === 'call' || op === 'pt' || op === 'int' || op === 'irq') {
        m.t[nueva].link = SEL[vieja]; m.t[nueva].nt = 1;
        paso('Tarea nueva (' + nueva + '): enlace ← ' + hx(SEL[vieja], 4) + 'h (el TSS de ' + vieja + ') y NT ← 1 en el EFLAGS que se va a cargar: queda anidada.');
      } else paso('Tarea nueva (' + nueva + '): ' + (op === 'jmp' ? 'JMP no anida: NT queda como estaba guardado en su TSS (' + m.t[nueva].nt + ') y el enlace no se toca.' : 'IRET no anida: NT queda como estaba guardado en su TSS.'));
      if (op !== 'iret') { m.t[nueva].b = 1; paso('Tarea nueva: B ← 1 en su descriptor de TSS.'); }
      else paso('Tarea nueva: B ya estaba en 1 y queda así.');
      // 9-10. TR y estado nuevo
      m.run = nueva; m.ts = 1;
      paso('Carga TR con ' + hx(SEL[nueva], 4) + 'h y su caché oculto con la base y el límite del TSS. Pone CR0.TS ← 1.');
      paso('Carga el estado de ' + nueva + ' desde su TSS: LDTR, CR3, EFLAGS, EIP, registros y selectores. Empieza con CPL ' + cpl(nueva) + ', el del CS cargado: no hereda el de ' + vieja + '.');
      return { L, err: null, final: m };
    };

    const tabla = m => '<div class="scroll"><table class="t tc sw"><tr><th>Tarea</th><th>Selector TSS</th><th>CPL</th><th>DPL TSS</th><th>B</th><th>NT</th><th>Enlace</th><th>Estado</th></tr>' +
      ['A', 'B', 'C'].map(k => {
        const t = m.t[k], corre = m.run === k;
        const estado = corre ? 'en ejecución' : t.b ? 'suspendida (anidada)' : 'disponible';
        return '<tr class="' + (corre ? 'run' : '') + '"><td>' + k + '</td><td>' + hx(SEL[k], 4) + 'h</td><td>' + cpl(k) + '</td><td>' + dtss(k) + '</td><td class="' + (t.b ? 'b1' : '') + '">' + t.b + '</td><td>' + t.nt + '</td><td>' + (t.link ? hx(t.link, 4) + 'h' : '—') + '</td><td>' + estado + '</td></tr>';
      }).join('') + '</table></div>';

    const cadena = m => {
      let k = m.run, s = k, g = 0;
      while (m.t[k].nt && m.t[k].link && g++ < 4) { k = nombre(m.t[k].link); s += ' → ' + k; }
      return s;
    };

    const pintar = () => {
      const tr = mundo.run;
      lv.innerHTML = '<div class="g"><span class="k">Instrucción</span>' +
        [['jmp', 'JMP a TSS'], ['call', 'CALL a TSS'], ['pt', 'CALL ' + hx(PUERTA, 4) + 'h (puerta → B)'], ['int', 'INT ' + hx(VEC, 2) + 'h (IDT → C)'], ['irq', 'IRQ ' + hx(VEC, 2) + 'h (IDT → C)'], ['iret', 'IRET']]
          .map(([v, t]) => '<button type="button" data-k="op" data-v="' + v + '"' + (st.op === v ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</div>' +
        (st.op === 'jmp' || st.op === 'call' ? grupo('dst', 'Destino', st, [['A', 'A (' + hx(SEL.A, 4) + 'h)'], ['B', 'B (' + hx(SEL.B, 4) + 'h)'], ['C', 'C (' + hx(SEL.C, 4) + 'h)']]) : '') +
        '<div class="g"><button type="button" id="sw-go">Ejecutar desde ' + tr + ' ▶</button><button type="button" id="sw-reset">Reiniciar</button></div>';
      enganchar(lv, st, () => { pasos = []; resultado = null; pintar(); });
      document.getElementById('sw-go').addEventListener('click', () => { resultado = ejecutar(); pasos = resultado.L; vista = 1; pintar(); });
      document.getElementById('sw-reset').addEventListener('click', () => { mundo = inicial(); pasos = []; resultado = null; pintar(); });
      const enCurso = resultado && pasos.length;
      const m = enCurso ? pasos[vista - 1][1] : mundo;
      tab.innerHTML = tabla(m);
      out.innerHTML = F('TR', hx(SEL[m.run], 4) + 'h (tarea ' + m.run + ')') + F('CR0.TS', m.ts) + F('Cadena de anidamiento', cadena(m)) +
        (enCurso && vista === pasos.length ? F('Resultado', resultado.err ? '✗ ' + resultado.err + ', sin conmutar' : resultado.nada ? 'sin conmutación' : '✓ ahora ejecuta ' + resultado.final.run, resultado.err ? 'no' : 'ok') : '');
      if (enCurso) {
        pasosEl.innerHTML = '<ol class="pasos">' + pasos.slice(0, vista).map(p => '<li' + (p[2] ? '' : ' class="mal"') + '>' + p[0] + '</li>').join('') + '</ol>' +
          '<div class="ctrl" style="margin-top:10px"><button type="button" id="sw-next"' + (vista >= pasos.length ? ' disabled' : '') + '>Paso ' + Math.min(vista + 1, pasos.length) + ' de ' + pasos.length + ' ▶</button><button type="button" id="sw-all"' + (vista >= pasos.length ? ' disabled' : '') + '>Todos los pasos</button></div>';
        const fin = () => { if (vista >= pasos.length && resultado.final) mundo = resultado.final; };
        document.getElementById('sw-next').addEventListener('click', () => { vista++; fin(); pintar(); });
        document.getElementById('sw-all').addEventListener('click', () => { vista = pasos.length; fin(); pintar(); });
      } else pasosEl.innerHTML = '';
      exp.textContent = enCurso && vista === pasos.length
        ? (resultado.err ? 'La comprobación que falló marca la excepción. Como el error es anterior a guardar el estado, el procesador vuelve todo atrás y la excepción se atiende en la tarea vieja (' + mundo.run + ').'
          : resultado.nada ? 'Para que IRET conmute, la tarea tiene que haber llegado anidada (NT = 1). Probá primero un CALL o una interrupción.'
          : (mundo.t[mundo.run].nt ? 'Ahora ' + mundo.run + ' está anidada (NT = 1): un IRET desde acá vuelve a ' + nombre(mundo.t[mundo.run].link) + ', la tarea del campo de enlace.' : 'Ahora ' + mundo.run + ' tiene NT = 0: un IRET sería un retorno común, sin conmutar. Para anidar, probá un CALL o una interrupción.'))
        : 'Elegí una instrucción y ejecutala desde la tarea en curso. La tabla muestra los descriptores de TSS de la GDT y lo que guarda cada TSS.';
    };

    // configuración: niveles y DPL
    const pintarCfg = () => {
      cfg.innerHTML = grupo('cA', 'CPL de A', conf) + grupo('cB', 'CPL de B', conf) + grupo('cC', 'CPL de C', conf) +
        grupo('dA', 'DPL TSS A', conf) + grupo('dB', 'DPL TSS B', conf) + grupo('dC', 'DPL TSS C', conf) +
        grupo('dP', 'DPL puerta ' + hx(PUERTA, 4) + 'h', conf) + grupo('dI', 'DPL IDT ' + hx(VEC, 2) + 'h', conf);
      enganchar(cfg, conf, () => { pasos = []; resultado = null; pintarCfg(); pintar(); });
    };
    pintarCfg(); pintar();
  }

  // ---- 3. El mapa de bits de E/S ----
  const wi = document.getElementById('w-io');
  if (wi) {
    const lv = document.getElementById('io-lv'), mapa = document.getElementById('io-map'), out = document.getElementById('io-out'), exp = document.getElementById('io-exp');
    const st = { cpl: 3, iopl: 0, tam: 1, puerto: '0080', base: '0068', lim: '2068', bits: {} };
    // por defecto: todos los puertos prohibidos menos 80h a 83h
    st.bits[0x80] = 0; st.bits[0x81] = 0; st.bits[0x82] = 0; st.bits[0x83] = 0;
    const bit = p => (p in st.bits ? st.bits[p] : 1);
    const run = () => {
      lv.innerHTML = grupo('cpl', 'CPL', st) + grupo('iopl', 'IOPL', st) +
        grupo('tam', 'Instrucción', st, [[1, 'IN AL (1 byte)'], [2, 'IN AX (2)'], [4, 'IN EAX (4)']]) +
        hexIn('io-p', st.puerto, 4, 'Puerto') + hexIn('io-b', st.base, 4, 'Base del mapa') + hexIn('io-l', st.lim, 4, 'Límite del TSS');
      enganchar(lv, st, run);
      leerHex('io-p', st, 'puerto', 4, run); leerHex('io-b', st, 'base', 4, run); leerHex('io-l', st, 'lim', 4, run);
      const p = parseInt(st.puerto, 16) & 0xFFFF, base = parseInt(st.base, 16), lim = parseInt(st.lim, 16), n = st.tam;
      const libre = st.cpl <= st.iopl;
      // bytes del mapa que lee el procesador: siempre dos, desde base + p/8
      const b0 = base + (p >> 3), b1 = b0 + 1;
      const fuera = b1 > lim;
      const puertos = []; for (let i = 0; i < n; i++) puertos.push((p + i) & 0xFFFF);
      const algunoEn1 = puertos.some(q => bit(q));
      // dibujo: 16 bits, los de los bytes b0 y b1
      const p0 = (p >> 3) << 3;
      let h = '<div class="iomap">';
      for (let byte = 0; byte < 2; byte++) {
        const off = b0 + byte, fl = off > lim;
        h += '<div class="iobyte' + (fl ? ' fl' : '') + '"><p class="tt">TSS + ' + hx(off, 4) + 'h' + (fl ? ' · fuera del límite' : '') + '</p><div class="iobits">';
        for (let i = 7; i >= 0; i--) {
          const q = p0 + byte * 8 + i, en = puertos.includes(q);
          h += '<button type="button" class="iob' + (bit(q) ? ' uno' : '') + (en ? ' sel' : '') + '" data-q="' + q + '"' + (fl ? ' disabled' : '') + ' title="Puerto ' + hx(q, 4) + 'h">' + (fl ? '?' : bit(q)) + '<small>' + hx(q, 2).slice(-2) + 'h</small></button>';
        }
        h += '</div></div>';
      }
      mapa.innerHTML = h + '</div>';
      mapa.querySelectorAll('button[data-q]').forEach(b => b.addEventListener('click', () => { const q = +b.dataset.q; st.bits[q] = bit(q) ? 0 : 1; run(); }));
      let res, cls;
      if (libre) { res = '✓ se ejecuta'; cls = 'ok'; }
      else if (base >= lim + 1 || fuera) { res = '✗ #GP(0)'; cls = 'no'; }
      else if (algunoEn1) { res = '✗ #GP(0)'; cls = 'no'; }
      else { res = '✓ se ejecuta'; cls = 'ok'; }
      out.innerHTML = F('¿CPL ≤ IOPL?', st.cpl + (libre ? ' ≤ ' : ' > ') + st.iopl, libre ? 'ok' : 'no') +
        F('Puertos que toca', puertos.map(q => hx(q, 4) + 'h').join(', ')) +
        F('Bytes del mapa que lee', libre ? '— (no mira el mapa)' : hx(b0, 4) + 'h y ' + hx(b1, 4) + 'h') + F('Resultado', res, cls);
      exp.textContent = libre ? 'Con CPL ≤ IOPL, IN y OUT se ejecutan sin mirar el mapa: el IOPL habilita todos los puertos. El mapa solo se consulta cuando CPL > IOPL (o en modo virtual 8086).'
        : base > lim ? 'La base del mapa (' + hx(base, 4) + 'h) queda más allá del límite del TSS: no hay mapa, y toda E/S con CPL > IOPL da #GP(0). Linux usa este truco para los procesos que no pidieron ioperm().'
        : fuera ? 'El procesador lee siempre dos bytes del mapa, y el segundo (' + hx(b1, 4) + 'h) queda fuera del límite del TSS: #GP(0). Por eso el mapa termina con un byte extra en FFh, dentro del límite.'
        : algunoEn1 ? 'Al menos uno de los ' + n + ' bits revisados vale 1: el acceso se prohíbe con #GP(0). Una instrucción de ' + n + ' byte' + (n > 1 ? 's' : '') + ' revisa un bit por cada puerto que toca.'
        : 'Todos los bits revisados valen 0: el acceso se permite aunque CPL > IOPL. Tocá los bits para habilitar o prohibir puertos.';
    };
    run();
  }
}
