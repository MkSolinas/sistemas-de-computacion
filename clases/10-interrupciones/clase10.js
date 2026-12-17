// Widgets de la clase 10: tabla de vectores del modo real, simulador del 8259,
// recorrido de una interrupción por la IDT y decodificador del código de error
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
    if (e) e.addEventListener('change', () => { const v = e.value.trim().toUpperCase().replace(/H$/, ''); if (/^[0-9A-F]+$/.test(v) && v.length <= len) st[key] = v.padStart(len, '0'); run(); });
  };
  const EXC = ['#DE, error de división', '#DB, depuración', 'NMI', '#BP, punto de ruptura (INT3)', '#OF, desbordamiento (INTO)', '#BR, BOUND', '#UD, código de operación inválido', '#NM, coprocesador no disponible',
    '#DF, doble falta', 'desborde de segmento del coprocesador (solo 386)', '#TS, TSS inválido', '#NP, segmento no presente', '#SS, falta de la pila', '#GP, protección general', '#PF, fallo de página', 'reservado',
    '#MF, error de punto flotante x87', '#AC, alineación', '#MC, chequeo de la máquina', '#XM, punto flotante SIMD', '#VE, virtualización', '#CP, protección del flujo de control'];

  // ---- 1. Modo real: buscá la rutina ----
  const wv = document.getElementById('w-ivt');
  if (wv) {
    const lv = document.getElementById('ivt-lv'), out = document.getElementById('ivt-out'), exp = document.getElementById('ivt-exp');
    const st = { v: '00', b0: '50', b1: '8A', b2: '32', b3: 'F0' };
    const run = () => {
      lv.innerHTML = hexIn('v-v', st.v, 2, 'Vector') + hexIn('v-b0', st.b0, 2, 'Byte +0') + hexIn('v-b1', st.b1, 2, 'Byte +1') + hexIn('v-b2', st.b2, 2, 'Byte +2') + hexIn('v-b3', st.b3, 2, 'Byte +3');
      ['v', 'b0', 'b1', 'b2', 'b3'].forEach(k => leerHex('v-' + k, st, k, 2, run));
      const v = parseInt(st.v, 16), b = [st.b0, st.b1, st.b2, st.b3].map(x => parseInt(x, 16));
      const off = b[1] << 8 | b[0], seg = b[3] << 8 | b[2], fis = (seg * 16 + off) >>> 0;
      out.innerHTML = F('Entrada (modo real)', '0000:' + hx(4 * v, 4)) + F('Salta a CS:IP', hx(seg, 4) + ':' + hx(off, 4)) +
        F('Dirección física', hx(fis, fis > 0xFFFFF ? 6 : 5) + 'h') + F('En la IDT de 32 / 64 bits', 'base + ' + hx(8 * v, 3) + 'h / + ' + hx(16 * v, 3) + 'h');
      let qué;
      if (v < 22) qué = 'En modo protegido, el vector ' + v + ' es ' + EXC[v] + '.';
      else if (v < 32) qué = 'Vector reservado por Intel.';
      else qué = 'Vector libre para el SO.';
      if (v >= 8 && v <= 0x0F) qué += ' En el PC, con el BIOS, es la IRQ ' + (v - 8) + ' del 8259 maestro: el conflicto de IBM.';
      if (v >= 0x70 && v <= 0x77) qué += ' Con el BIOS, es la IRQ ' + (v - 0x70 + 8) + ' del 8259 esclavo.';
      const bios = { 0x05: 'imprimir la pantalla', 0x10: 'video', 0x13: 'disco', 0x16: 'teclado', 0x19: 'arranque', 0x1A: 'reloj', 0x21: 'los servicios del MS-DOS' };
      if (bios[v]) qué += ' En el PC, es la interrupción de software de ' + bios[v] + '.';
      exp.innerHTML = 'Los bytes +0 y +1 forman el desplazamiento (' + st.b1 + st.b0 + 'h) y los +2 y +3 el segmento (' + st.b3 + st.b2 + 'h), en <i>little endian</i>. La física es ' + hx(seg, 4) + 'h × 16 + ' + hx(off, 4) + 'h' +
        (fis > 0xFFFFF ? ': pasa de FFFFFh; en el 8086 da la vuelta a ' + hx(fis & 0xFFFFF, 5) + 'h, y desde el 286 depende de la línea A20.' : '.') + ' ' + qué;
    };
    run();
  }

  // ---- 2. Simulador del 8259 ----
  const wp = document.getElementById('w-pic');
  if (wp) {
    const lv = document.getElementById('pic-lv'), prioEl = document.getElementById('pic-prio'), regs = document.getElementById('pic-regs'),
      btns = document.getElementById('pic-btns'), out = document.getElementById('pic-out'), logEl = document.getElementById('pic-log');
    const st = { modo: 'fnm', aeoi: 0, base: 8, sti: 0, irr: 0, imr: 0, isr: 0, IF: 1, low: 7, n: 0, last: null, log: [] };
    const MODOS = { fnm: 'anidado completo', rot: 'rotación automática', smm: 'máscara especial' };
    const orden = () => Array.from({ length: 8 }, (_, k) => (st.low + 1 + k) % 8);
    const rank = i => orden().indexOf(i);
    const bit = i => 1 << i;
    const log = s => { st.log.push(s); if (st.log.length > 60) st.log.shift(); };
    const enServicioMayor = () => orden().find(j => st.isr & bit(j));
    const estado = i => {
      if (st.isr & bit(i)) return ['en servicio', 'blk'];
      if (!(st.irr & bit(i))) return ['', ''];
      if (st.imr & bit(i)) return ['enmascarada', 'blk'];
      if (st.modo !== 'smm') {
        const j = enServicioMayor();
        if (j !== undefined && rank(j) <= rank(i)) return ['espera: IR' + j + ' en servicio', 'blk'];
      }
      return ['lista', 'ok'];
    };
    const candidata = () => orden().find(i => estado(i)[1] === 'ok');
    const hacer = {
      inta() {
        const i = candidata();
        if (i === undefined) { log('No hay ningún pedido listo: INT está inactiva.'); return; }
        if (!st.IF) { log('INT está activa, pero IF = 0: la CPU no responde.'); return; }
        st.isr |= bit(i); st.irr &= ~bit(i); st.last = (st.base + i) & 255; st.n++;
        log('<b>INTA</b>: atiende IR' + i + '. ISR bit ' + i + ' = 1, IRR bit ' + i + ' = 0. Vector en el bus: ' + hx(st.last, 2) + 'h (' + hx(st.base, 2) + 'h + ' + i + ').');
        st.IF = 0; log('  La puerta de interrupción pone IF = 0.');
        if (st.sti) { st.IF = 1; log('  La rutina ejecuta STI: IF = 1.'); }
        if (st.aeoi) {
          st.isr &= ~bit(i); log('  AEOI: el bit ' + i + ' del ISR vuelve a 0 al final del segundo INTA.');
          if (st.modo === 'rot') { st.low = i; log('  Rotación: IR' + i + ' pasa a ser la de menor prioridad.'); }
        }
      },
      eoi() {
        const j = enServicioMayor();
        if (j === undefined) { log('EOI no específico: el ISR ya está en 0, no hace nada.'); return; }
        st.isr &= ~bit(j);
        log('<b>EOI no específico</b> (20h al puerto 20h): borra el bit de mayor prioridad del ISR, el de IR' + j + '.');
        if (st.modo === 'smm') log('  Ojo: en máscara especial conviene el EOI específico, porque la rutina que termina no es siempre la de mayor prioridad.');
        if (st.modo === 'rot') { st.low = j; log('  Rotación: IR' + j + ' pasa a ser la de menor prioridad.'); }
      },
      eoie() {
        const n = st.n2 || 0;
        if (!(st.isr & bit(n))) { log('EOI específico para IR' + n + ': ese bit del ISR ya estaba en 0.'); return; }
        st.isr &= ~bit(n); log('<b>EOI específico</b> (' + hx(0x60 + n, 2) + 'h al puerto 20h): borra el bit ' + n + ' del ISR.');
      },
      prio() {
        const n = st.n2 || 0; st.low = n;
        log('<b>Rotación específica</b> (' + hx(0xC0 + n, 2) + 'h al puerto 20h): IR' + n + ' pasa a ser la de menor prioridad; la mayor es IR' + ((n + 1) % 8) + '.');
      },
      iret() { st.IF = 1; log('<b>IRET</b>: vuelve al código interrumpido y restaura su EFLAGS, con IF = 1.'); },
      sti() { st.IF = 1; log('STI: IF = 1.'); },
      cli() { st.IF = 0; log('CLI: IF = 0. Los pedidos esperan en el 8259.'); },
      reset() { Object.assign(st, { irr: 0, isr: 0, IF: 1, low: 7, last: null, log: [] }); log('Estado inicial: IRR = ISR = 0, IF = 1.'); }
    };
    const run = () => {
      lv.innerHTML = grupo('modo', 'Modo', st, [['fnm', 'anidado completo'], ['rot', 'rotación automática'], ['smm', 'máscara especial']]) +
        grupo('aeoi', 'AEOI', st, [[0, 'no'], [1, 'sí']]) + grupo('base', 'Base ICW2', st, [[8, '08h'], [32, '20h'], [48, '30h'], [112, '70h']]) +
        grupo('sti', 'STI en cada rutina', st, [[0, 'no'], [1, 'sí']]);
      enganchar(lv, st, run);
      prioEl.innerHTML = '<span style="border:0;background:none;padding-left:0">Prioridad:</span>' + orden().map((i, k) => '<span class="' + (k === 0 ? 'hi' : k === 7 ? 'lo' : '') + '">IR' + i + '</span>').join('<span style="border:0;background:none;padding:0">›</span>');
      const fila = (nombre, val, tipo) => '<div class="rn">' + nombre + ' ' + hx(val, 2) + 'h</div>' + [7, 6, 5, 4, 3, 2, 1, 0].map(i => {
        const on = val & bit(i) ? 1 : 0;
        if (tipo === 'ver') return '<span class="pb' + (on ? ' uno' : '') + '">' + on + '</span>';
        return '<button type="button" class="pb' + (on ? (tipo === 'imr' ? ' msk' : ' uno') : '') + '" data-r="' + tipo + '" data-i="' + i + '" aria-label="' + nombre + ' bit ' + i + '">' + on + '</button>';
      }).join('');
      regs.innerHTML = '<div></div>' + [7, 6, 5, 4, 3, 2, 1, 0].map(i => '<div class="hd">IR' + i + '</div>').join('') +
        fila('IRR', st.irr, 'irr') + fila('IMR', st.imr, 'imr') + fila('ISR', st.isr, 'ver') +
        '<div></div>' + [7, 6, 5, 4, 3, 2, 1, 0].map(i => { const e = estado(i); return '<div class="st ' + e[1] + '">' + e[0] + '</div>'; }).join('');
      regs.querySelectorAll('button[data-r]').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.i;
        if (b.dataset.r === 'irr') {
          if (st.irr & bit(i)) { st.irr &= ~bit(i); log('El dispositivo de IR' + i + ' deja de pedir.'); }
          else if (st.isr & bit(i) && st.modo !== 'smm') { st.irr |= bit(i); log('IR' + i + ' pide otra vez mientras su rutina está en servicio: queda en el IRR.'); }
          else { st.irr |= bit(i); log('IR' + i + ' pide: IRR bit ' + i + ' = 1.'); }
        } else { st.imr ^= bit(i); log('OCW1: IMR = ' + hx(st.imr, 2) + 'h (IR' + i + (st.imr & bit(i) ? ' enmascarada).' : ' habilitada).')); }
        run();
      }));
      const sel = '<select id="pic-n" aria-label="Línea">' + [0, 1, 2, 3, 4, 5, 6, 7].map(i => '<option value="' + i + '"' + ((st.n2 || 0) === i ? ' selected' : '') + '>IR' + i + '</option>').join('') + '</select>';
      const cand = candidata(), int = cand !== undefined;
      btns.innerHTML = '<button type="button" data-a="inta"' + (int && st.IF ? '' : ' disabled') + '>INTA: la CPU atiende</button>' +
        '<button type="button" data-a="eoi">EOI no específico</button>' + sel +
        '<button type="button" data-a="eoie">EOI específico</button>' + '<button type="button" data-a="prio">Fijar como menor prioridad</button>' +
        '<button type="button" data-a="iret">IRET</button>' + (st.IF ? '<button type="button" data-a="cli">CLI</button>' : '<button type="button" data-a="sti">STI</button>') +
        '<button type="button" data-a="reset">Reiniciar</button>';
      document.getElementById('pic-n').addEventListener('change', e => { st.n2 = +e.target.value; });
      btns.querySelectorAll('button[data-a]').forEach(b => b.addEventListener('click', () => { hacer[b.dataset.a](); run(); }));
      out.innerHTML = F('Salida INT', int ? 'activa (IR' + cand + ')' : 'inactiva', int ? 'ok' : '') + F('IF en la CPU', st.IF ? '1' : '0', st.IF ? 'ok' : 'no') +
        F('Último vector en el bus', st.last === null ? '—' : hx(st.last, 2) + 'h') + F('Modo', MODOS[st.modo] + (st.aeoi ? ' + AEOI' : ''));
      logEl.innerHTML = st.log.slice(-14).join('\n') || 'Hacé clic en un bit del IRR para que un dispositivo pida.';
      logEl.scrollTop = logEl.scrollHeight;
    };
    run();
  }

  // ---- 3. Recorrido de una interrupción por la IDT ----
  const wi = document.getElementById('w-idt');
  if (wi) {
    const lv = document.getElementById('idt-lv'), out = document.getElementById('idt-out'), pila = document.getElementById('idt-pila'), pasosEl = document.getElementById('idt-pasos'), exp = document.getElementById('idt-exp');
    const st = { ev: 'int', cpl: 3, gate: 'int', gdpl: 3, cdpl: 0 };
    const EV = {
      int: { n: 'INT 80h', vec: 0x80, soft: 1, cl: 'trampa', len: 2, err: null },
      bp: { n: 'INT3', vec: 3, soft: 1, cl: 'trampa', len: 1, err: null },
      irq: { n: 'IRQ 1 (teclado)', vec: 0x31, soft: 0, cl: 'interrupción', len: 2, err: null },
      de: { n: '#DE (DIV por cero)', vec: 0, soft: 0, cl: 'falta', len: 2, err: null },
      gp: { n: '#GP (MOV DS, AX)', vec: 13, soft: 0, cl: 'falta', len: 2, err: '0000002Ch' },
      pf: { n: '#PF (escritura)', vec: 14, soft: 0, cl: 'falta', len: 3, err: '00000007h' }
    };
    const CS = l => l === 3 ? '001Bh' : l === 0 ? '0008h' : hx(8 * (2 + l) | l, 4) + 'h', SS = l => l === 3 ? '0023h' : l === 0 ? '0010h' : hx(8 * (5 + l) | l, 4) + 'h';
    const celda = (off, val, ptr, cls) => '<div class="cell' + (cls ? ' ' + cls : '') + '"><span class="addr">' + off + '</span><span class="val">' + val + '</span><span class="ptr">' + ptr + '</span></div>';
    const run = () => {
      const e = EV[st.ev];
      lv.innerHTML = grupo('ev', 'Ocurre', st, Object.keys(EV).map(k => [k, EV[k].n])) + grupo('cpl', 'CPL del programa', st, [0, 3]) +
        grupo('gate', 'Puerta en la IDT', st, [['int', 'interrupción (Eh)'], ['trap', 'trampa (Fh)'], ['task', 'tarea (5)']]) +
        grupo('gdpl', 'DPL de la puerta', st, [0, 3]) + (st.gate !== 'task' ? grupo('cdpl', 'DPL del código de la rutina', st, [0, 3]) : '');
      enganchar(lv, st, run);
      const eipI = st.cpl === 3 ? 0x08048120 : 0xC0101230, eipN = eipI + e.len;
      const pasos = [], mal = [];
      pasos.push(st.ev === 'irq' ? 'El 8259 (o el APIC) entrega el vector ' + hx(e.vec, 2) + 'h, entre dos instrucciones.' : e.soft ? 'El vector ' + hx(e.vec, 2) + 'h sale de la instrucción.' : 'El procesador detecta la excepción: vector ' + e.vec + ', fijo.');
      pasos.push('Lee la puerta en IDTR.base + ' + hx(8 * e.vec, 3) + 'h (8 × ' + hx(e.vec, 2) + 'h).');
      let ok = true, res = '', exc = '';
      if (e.soft) {
        if (st.cpl > st.gdpl) { ok = false; exc = '#GP(' + hx(e.vec * 8 + 2, 4) + 'h)'; pasos.push('Es una interrupción de software: CPL ' + st.cpl + ' > DPL ' + st.gdpl + ' de la puerta. No entra: ' + exc + ', con IDT = 1 en el código de error.'); }
        else pasos.push('Es de software: CPL ' + st.cpl + ' ≤ DPL ' + st.gdpl + ' de la puerta. Pasa.');
      } else pasos.push('No es de software: el DPL de la puerta (' + st.gdpl + ') no se controla.');
      let filas = [], titulo = '', flags = '';
      if (ok && st.gate === 'task') {
        pasos.push('Puerta de tarea: conmuta a la tarea de su TSS, como un CALL (Clase 09). La tarea nueva recibe NT = 1 y el enlace a la interrumpida.');
        if (e.err) pasos.push('El código de error se apila en la pila de la tarea nueva.');
        titulo = 'Pila de la tarea nueva';
        filas = e.err ? [['+0', e.err, '← ESP', 'err']] : [['', 'nada: el estado se guardó en el TSS', '← ESP', '']];
        res = 'conmuta de tarea'; flags = 'los de la tarea nueva, NT = 1';
      } else if (ok) {
        if (st.cdpl > st.cpl) {
          ok = false; exc = '#GP(' + CS(st.cdpl).replace('h', '') + 'h)';
          pasos.push('El código de la rutina tiene DPL ' + st.cdpl + ' > CPL ' + st.cpl + ': una interrupción no puede llevar a un nivel menos privilegiado. ' + exc + '.');
        } else {
          const cambia = st.cdpl < st.cpl;
          if (cambia) pasos.push('DPL ' + st.cdpl + ' < CPL ' + st.cpl + ': cambia de pila. Toma SS' + st.cdpl + ':ESP' + st.cdpl + ' del TSS y apila SS y ESP viejos.');
          else pasos.push('DPL ' + st.cdpl + ' = CPL: sigue en la misma pila.');
          pasos.push('Apila EFLAGS, CS y EIP' + (e.err ? ', y después el código de error.' : '. No hay código de error.'));
          pasos.push('Pone TF = NT = 0' + (st.gate === 'int' ? ' e IF = 0 (puerta de interrupción).' : '. IF queda como estaba (puerta de trampa).') + ' Carga CS:EIP de la puerta. CPL = ' + st.cdpl + '.');
          const eipAp = e.cl === 'falta' ? eipI : eipN;
          filas = [];
          if (cambia) filas.push(['+' + (e.err ? 20 : 16), SS(st.cpl) + ' (SS viejo)', '(ESP' + st.cdpl + ' − 4)', 'new'], ['+' + (e.err ? 16 : 12), (st.cpl === 3 ? 'BFFFF000h' : 'C0FFE000h') + ' (ESP viejo)', '', 'new']);
          else filas.push(['', '(lo que ya había en la pila)', '', '']);
          const b = e.err ? 4 : 0;
          filas.push(['+' + (8 + b), '00000202h (EFLAGS, IF = 1)', '', 'new'], ['+' + (4 + b), CS(st.cpl) + ' (CS viejo)', '', 'new'], ['+' + b, hx(eipAp, 8) + 'h (EIP)', e.err ? '' : '← ESP', 'new']);
          if (e.err) filas.push(['+0', e.err + ' (código de error)', '← ESP', 'err']);
          titulo = cambia ? 'Pila nueva, del nivel ' + st.cdpl : 'Misma pila, nivel ' + st.cpl;
          res = 'entra a la rutina'; flags = 'IF = ' + (st.gate === 'int' ? 0 : 1) + ', TF = 0, NT = 0';
        }
      }
      if (!ok) { titulo = 'Pila'; filas = [['', 'no se apila nada para el vector ' + hx(e.vec, 2) + 'h: se entrega ' + exc + ' en su lugar', '', 'err']]; res = exc; flags = '—'; }
      pila.innerHTML = '<div><p class="tt">' + titulo + '</p><div class="stack">' + filas.map(f => celda(f[0], f[1], f[2], f[3])).join('') + '</div></div>';
      pasosEl.innerHTML = '<ol class="pasos">' + pasos.map((p, i) => '<li' + (!ok && i === pasos.length - 1 ? ' class="mal"' : '') + '>' + p + '</li>').join('') + '</ol>';
      const vuelve = !ok ? '—' : st.gate === 'task' ? 'tarea anterior' : (e.cl === 'falta' ? hx(eipI, 8) + 'h (repite)' : hx(eipN, 8) + 'h (siguiente)');
      out.innerHTML = F('Resultado', res, ok ? 'ok' : 'no') + F('Clase', e.cl) + F('Banderas en la rutina', flags) + F('Después del IRET sigue en', vuelve);
      let x = '';
      if (ok && st.gate !== 'task') {
        x = 'El EIP apilado es ' + (e.cl === 'falta' ? 'el de la instrucción que falló (' + hx(eipI, 8) + 'h): es una falta, y si la rutina corrige la causa, se repite.' : 'el de la instrucción siguiente (' + hx(eipN, 8) + 'h), porque ' + (st.ev === 'irq' ? 'la interrupción llegó entre dos instrucciones.' : 'la instrucción ya terminó.'));
        if (e.err) x += ' Antes del IRET, la rutina tiene que sacar el código de error (add esp, 4): IRET no lo hace.';
        x += ' IRET desapila EIP, CS y EFLAGS' + (st.cdpl < st.cpl ? ', y como el CS apilado tiene RPL ' + st.cpl + ', también ESP y SS: vuelve a la pila del nivel ' + st.cpl + '.' : '.');
        if (st.ev === 'pf') x += ' La dirección que falló quedó en CR2.';
        if (st.ev === 'irq' && st.gate === 'trap') x += ' Con puerta de trampa, otra interrupción podría entrar antes de que la rutina mande el EOI: por eso las de hardware usan puertas de interrupción.';
      } else if (ok) x = 'La interrupción se atiende en otra tarea, con su propio espacio de direcciones y su pila. Su IRET, con NT = 1, vuelve a la tarea interrumpida.';
      else x = e.soft && st.cpl > st.gdpl ? 'Así se protegen los vectores del sistema: un programa del nivel 3 no puede ejecutar INT con una puerta de DPL 0. Las interrupciones de hardware y las excepciones no pasan por este control.' : 'Los manejadores tienen que estar en un nivel igual o más privilegiado que cualquier código que pueda ser interrumpido: en la práctica, el nivel 0.';
      exp.innerHTML = x;
    };
    run();
  }

  // ---- 4. Decodificador del código de error ----
  const we = document.getElementById('w-err');
  if (we) {
    const lv = document.getElementById('err-lv'), bitsEl = document.getElementById('err-bits'), out = document.getElementById('err-out'), exp = document.getElementById('err-exp');
    const st = { fmt: 'sel', val: '0000006A' };
    const PRE = {
      sel: [['0000006A', 'INT 0Dh desde el nivel 3'], ['0000018B', 'IRQ con la puerta 31h no presente'], ['0000002C', 'MOV DS con el selector 2Fh (LDT)'], ['00000030', '#TS del TSS 30h'], ['00000000', '#GP(0)']],
      pf: [['00000004', 'leer una página ausente'], ['00000006', 'escribir una página ausente'], ['00000007', 'escribir una de lectura'], ['00000005', 'leer el núcleo desde el nivel 3'], ['00000015', 'ejecutar una página NX']]
    };
    const run = () => {
      lv.innerHTML = grupo('fmt', 'Formato', st, [['sel', '#TS, #NP, #SS, #GP'], ['pf', '#PF']]) + hexIn('e-v', st.val, 8, 'Código') +
        '<div class="g"><span class="k">Ejemplos</span>' + PRE[st.fmt].map(p => '<button type="button" data-p="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>';
      enganchar(lv, st, () => { st.val = PRE[st.fmt][0][0]; run(); });
      lv.querySelectorAll('button[data-p]').forEach(b => b.addEventListener('click', () => { st.val = b.dataset.p; run(); }));
      leerHex('e-v', st, 'val', 8, run);
      const v = parseInt(st.val, 16) >>> 0, b = i => v >>> i & 1;
      let txt = '';
      if (st.fmt === 'sel') {
        const ext = b(0), idt = b(1), ti = b(2), idx = v >>> 3 & 0x1FFF;
        const val = v & 0xFFFF;
        bitsEl.innerHTML = '<p class="bitlbl"><span>31</span><span>0</span></p><div class="bits ec"><span class="z">' + hx(v >>> 16, 4) + '<small>31–16 reservado</small></span><span class="k">' + hx(idx, 4) + 'h<small>índice 15–3</small></span><span class="p">' + ti + '<small>TI</small></span><span class="p">' + idt + '<small>IDT</small></span><span class="p">' + ext + '<small>EXT</small></span></div>';
        const tabla = idt ? 'IDT' : ti ? 'LDT' : 'GDT';
        out.innerHTML = F('Tabla', val === 0 ? '—' : tabla) + F(idt ? 'Vector' : 'Índice', val === 0 ? '—' : idt ? hx(idx, 2) + 'h (' + idx + ')' : idx + (idx ? ' (selector ' + hx(idx << 3 | ti << 2, 4) + 'h)' : '')) + F('Origen', ext ? 'evento externo' : 'el programa');
        if (val === 0 && v === 0) txt = 'Código 0: el fallo no tiene que ver con un descriptor en particular. Es el caso de una instrucción privilegiada, un límite superado o un acceso que viola los permisos de un segmento ya cargado.';
        else if (idt) txt = 'IDT = 1: el problema está en la entrada ' + hx(idx, 2) + 'h de la IDT' + (idx < 22 ? ' (' + EXC[idx] + ')' : '') + '. ' + (ext ? 'EXT = 1: ocurrió al entregar un evento externo, por ejemplo una IRQ cuya puerta no está presente (#NP) o cae fuera del límite (#GP).' : 'EXT = 0: lo provocó el programa, por ejemplo con INT ' + hx(idx, 2) + 'h desde un nivel menos privilegiado que el DPL de la puerta.');
        else txt = 'IDT = 0: el problema está en el descriptor ' + idx + ' de la ' + tabla + ' (TI = ' + ti + '). Los bits 15 a 0 se leen como un selector con RPL 0: ' + hx(idx << 3 | ti << 2, 4) + 'h.' + (ext ? ' EXT = 1: ocurrió al entregar un evento externo.' : '');
        if (!idt && (v & 3) === 0 && ti) txt += ' Por ejemplo, MOV DS con el selector ' + hx(idx << 3 | 7, 4) + 'h (RPL 3): el código no lleva el RPL, porque en esos dos bits van IDT y EXT.';
      } else {
        const N = [['P', 'página presente (falta por protección)', 'página ausente'], ['W/R', 'escritura', 'lectura'], ['U/S', 'en el nivel 3', 'en el nivel 0'], ['RSVD', 'bit reservado en 1 en una tabla', ''], ['I/D', 'búsqueda de instrucción', ''], ['PK', 'clave de protección', ''], ['SS', 'pila de sombra (CET)', '']];
        bitsEl.innerHTML = '<p class="bitlbl"><span>31</span><span>0</span></p><div class="bits pf"><span class="z">' + hx(v >>> 16, 4) + '<small>31–16</small></span><span class="z">' + (b(15) ? 'SGX' : '0') + '<small>15–7</small></span>' +
          [6, 5, 4, 3, 2, 1, 0].map(i => '<span class="p">' + b(i) + '<small>' + N[i][0] + '</small></span>').join('') + '</div>';
        out.innerHTML = F('Página', b(0) ? 'presente' : 'ausente') + F('Acceso', b(4) ? 'ejecución' : b(1) ? 'escritura' : 'lectura') + F('Nivel', b(2) ? 'usuario (3)' : 'núcleo (0)');
        const extra = [3, 4, 5, 6].filter(i => b(i)).map(i => N[i][0] + ' = 1: ' + N[i][1]).join('; ');
        txt = (b(0) ? 'P = 1: la página está, pero el acceso viola sus permisos. ' : 'P = 0: la página no está en memoria; el SO puede traerla y repetir la instrucción. ') +
          'Fue una ' + (b(4) ? 'búsqueda de instrucción' : b(1) ? 'escritura' : 'lectura') + ' desde el nivel ' + (b(2) ? '3' : '0') + '.' + (extra ? ' ' + extra + '.' : '') + ' La dirección lineal que falló está en CR2 (Clase 07).';
      }
      exp.innerHTML = txt;
    };
    run();
  }
}
