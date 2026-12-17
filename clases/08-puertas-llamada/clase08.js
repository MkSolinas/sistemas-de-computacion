// Widgets de la clase 08: descriptor de puerta, CALL/JMP por puerta y pila expand-down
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
    const v = b.dataset.v; st[b.dataset.k] = /^\d+$/.test(v) ? +v : v === 'true' ? true : v === 'false' ? false : v; run();
  }));
  const SINO = [['false', 'no'], ['true', 'sí']];
  const hx = (n, d) => (n >>> 0).toString(16).toUpperCase().padStart(d, '0');
  const celda = (addr, val, ptr, cls) => '<div class="cell' + (cls ? ' ' + cls : '') + '"><span class="addr">' + addr + '</span><span class="val">' + val + '</span><span class="ptr">' + (ptr || '') + '</span></div>';

  // ---- 1. Armá una puerta de llamada ----
  const wg = document.getElementById('w-gate');
  if (wg) {
    const lv = document.getElementById('gate-lv'), out = document.getElementById('gate-out'), bits = document.getElementById('gate-bits'), exp = document.getElementById('gate-exp');
    const st = { sel: '0010', off: '00402A00', dpl: 3, p: 1, wc: 2, t: 386 };
    const run = () => {
      lv.innerHTML = '<div class="g"><span class="k">Selector</span><input id="g-sel" maxlength="4" value="' + st.sel + '" aria-label="Selector del código destino, en hexadecimal"></div>' +
        '<div class="g"><span class="k">Desplazamiento</span><input id="g-off" maxlength="8" value="' + st.off + '" aria-label="Desplazamiento del punto de entrada, en hexadecimal"></div>' +
        grupo('dpl', 'DPL puerta', st) + grupo('p', 'P', st, [0, 1]) +
        '<div class="g"><span class="k">WC</span><input id="g-wc" type="number" min="0" max="31" value="' + st.wc + '" aria-label="Contador de parámetros" style="width:5em"></div>' +
        grupo('t', 'Puerta de', st, [[386, '386 (32 bits)'], [286, '286 (16 bits)']]);
      enganchar(lv, st, run);
      const inp = (id, key, re, len) => {
        const e = document.getElementById(id);
        e.addEventListener('change', () => { const v = e.value.trim().toUpperCase(); if (re.test(v)) { st[key] = v.padStart(len, '0'); } run(); });
      };
      inp('g-sel', 'sel', /^[0-9A-F]{1,4}$/, 4); inp('g-off', 'off', /^[0-9A-F]{1,8}$/, 8);
      const ewc = document.getElementById('g-wc');
      ewc.addEventListener('change', () => { const v = parseInt(ewc.value, 10); if (v >= 0 && v <= 31) st.wc = v; run(); });

      const sel = parseInt(st.sel, 16), off = st.t === 286 ? parseInt(st.off, 16) & 0xFFFF : parseInt(st.off, 16) >>> 0;
      const tipo = st.t === 386 ? 0xC : 0x4;
      const alta = ((st.t === 386 ? (off >>> 16) : 0) << 16 | st.p << 15 | st.dpl << 13 | tipo << 8 | st.wc) >>> 0;
      const baja = (sel << 16 | (off & 0xFFFF)) >>> 0;
      const bytes = [baja & 255, baja >>> 8 & 255, baja >>> 16 & 255, baja >>> 24, alta & 255, alta >>> 8 & 255, alta >>> 16 & 255, alta >>> 24].map(b => hx(b, 2)).join(' ');
      bits.innerHTML =
        '<p class="bitlbl"><span>31 · doble palabra alta (+4)</span><span>0</span></p>' +
        '<div class="bits gate"><span class="' + (st.t === 386 ? 'k' : 'z') + '">' + (st.t === 386 ? hx(off >>> 16, 4) : '0000') + '<small>' + (st.t === 386 ? 'desplaz. 31–16' : 'reservado (286)') + '</small></span>' +
        '<span class="p">' + st.p + '<small>P</small></span><span class="p">' + st.dpl.toString(2).padStart(2, '0') + '<small>DPL</small></span>' +
        '<span class="z">0<small>S</small></span><span class="g">' + tipo.toString(2).padStart(4, '0') + '<small>TIPO</small></span>' +
        '<span class="z">000</span><span class="p">' + st.wc.toString(2).padStart(5, '0') + '<small>WC</small></span></div>' +
        '<p class="bitlbl"><span>31 · doble palabra baja (+0)</span><span>0</span></p>' +
        '<div class="bits gate2"><span class="g">' + hx(sel, 4) + '<small>selector del código</small></span><span class="k">' + hx(off & 0xFFFF, 4) + '<small>desplaz. 15–0</small></span></div>';
      out.innerHTML = F('Doble palabra alta', hx(alta, 8)) + F('Doble palabra baja', hx(baja, 8)) + F('En memoria (+0 … +7)', bytes) +
        F('Destino', 'índice ' + (sel >> 3) + ' de la ' + (sel & 4 ? 'LDT' : 'GDT') + ' : ' + hx(off, st.t === 386 ? 8 : 4) + 'h');
      const unidad = st.t === 386 ? 'dobles palabras (' + 4 * st.wc + ' bytes)' : 'palabras (' + 2 * st.wc + ' bytes)';
      exp.textContent = (st.p ? '' : 'Con P = 0 la puerta no es válida: el CALL da #NP con el selector de la puerta. ') +
        'Pueden usar esta puerta los códigos con máx(CPL, RPL) ≤ ' + st.dpl + (st.dpl === 3 ? ', o sea, todos los niveles' : st.dpl === 0 ? ', o sea, solo el nivel 0' : ', o sea, los niveles 0 a ' + st.dpl) + '. ' +
        'Si el CALL cambia de nivel, el procesador copia ' + st.wc + ' ' + unidad + ' de la pila de quien llama a la pila nueva. ' +
        (st.t === 286 ? 'La puerta de 286 tiene desplazamiento de 16 bits y apila valores de 16 bits.' : 'El TIPO 1100b (Ch) es la puerta de llamada de 32 bits; el bit S = 0 dice que es un descriptor del sistema.');
    };
    run();
  }

  // ---- 2. CALL o JMP a través de una puerta ----
  const wc = document.getElementById('w-call');
  if (wc) {
    const lv = document.getElementById('call-lv'), out = document.getElementById('call-out'), stk = document.getElementById('call-stk'), exp = document.getElementById('call-exp');
    const st = { op: 'call', cpl: 3, rpl: 3, gdpl: 3, tdpl: 0, c: false, wc: 2, paso: 0 };
    const run = () => {
      const { op, cpl, rpl, gdpl, tdpl, c, wc: n } = st;
      lv.innerHTML = grupo('cpl', 'CPL', st) + grupo('rpl', 'RPL selector', st) + grupo('gdpl', 'DPL puerta', st) + grupo('tdpl', 'DPL destino', st) + grupo('c', 'C ajustable', st, SINO) + grupo('wc', 'WC', st, [0, 1, 2, 3]);
      enganchar(lv, st, () => { st.paso = 0; run(); });
      const epl = Math.max(cpl, rpl), p1 = epl <= gdpl;
      const p2 = op === 'call' ? tdpl <= cpl : (c ? tdpl <= cpl : tdpl === cpl);
      const ok = p1 && p2, cambia = ok && op === 'call' && !c && tdpl < cpl, nuevo = cambia ? tdpl : cpl;
      const r2 = op === 'call' || c ? 'DPL destino ≤ CPL' : 'DPL destino = CPL';
      out.innerHTML = F('1 · ¿Puedo usar la puerta?', 'máx(' + cpl + ', ' + rpl + ') = ' + epl + (p1 ? ' ≤ ' : ' > ') + gdpl, p1 ? 'ok' : 'no') +
        F('2 · ¿El destino sirve? (' + r2 + ')', 'DPL ' + tdpl + (op === 'call' || c ? (p2 ? ' ≤ ' : ' > ') : (p2 ? ' = ' : ' ≠ ')) + 'CPL ' + cpl, p1 ? (p2 ? 'ok' : 'no') : '') +
        F('Resultado', ok ? '✓ ' + op.toUpperCase() + ' permitido' : '✗ #GP(' + (p1 ? 'selector del código' : 'selector de la puerta') + ')', ok ? 'ok' : 'no') +
        (ok ? F('CPL después', nuevo) + F('Pila', cambia ? 'cambia a la del nivel ' + tdpl + ' (SS' + tdpl + ':ESP' + tdpl + ' del TSS)' : 'la misma') : '');
      // Pilas, y el RET n paso a paso
      const pz = st.paso, nb = 4 * n;
      const params = k => { const a = []; for (let i = k; i >= 1; i--) a.push('parámetro ' + i); return a; };
      const pilaHTML = (titulo, filas, esp) => '<div><p class="tt">' + titulo + '</p><div class="stack">' + filas.map((x, i) =>
        celda('+' + 4 * i, x[0], i === esp ? '← ESP' : '', (x[1] || '') + (x[2] ? ' free' : ''))).join('') + '</div></div>';
      let h = '', pasos = [];
      if (ok && op === 'jmp') {
        h = '<div><p class="tt">Pila del nivel ' + cpl + '</p><div class="stack">' + celda('', 'sin cambios: JMP no apila nada', '← ESP') + '</div></div>';
      } else if (ok && cambia) {
        pasos = ['Desapila EIP y CS de retorno. El RPL del CS apilado (' + cpl + ') es mayor que el CPL (' + tdpl + '): es un retorno hacia afuera.',
          'Descarta ' + nb + ' bytes en la pila nueva: los parámetros copiados.',
          'Desapila ESP y SS viejos: vuelve a la pila del nivel ' + cpl + '.',
          'Descarta ' + nb + ' bytes también en la pila vieja: los parámetros originales.',
          'Pone el selector nulo en DS, ES, FS y GS si apuntan a segmentos que el nivel ' + cpl + ' no puede usar. CPL = ' + cpl + '.'];
        const vieja = params(n).map(p => [p, '', pz >= 4]).concat([['datos de quien llamó', '']]);
        const nueva = [['EIP de retorno', 'on', pz >= 1], ['CS de retorno (RPL ' + cpl + ')', 'on', pz >= 1]].concat(params(n).map(p => [p + ' (copia)', 'fr', pz >= 2])).concat([['ESP viejo', 'nw', pz >= 3], ['SS viejo (RPL ' + cpl + ')', 'nw', pz >= 3]]);
        const espN = pz === 0 ? 0 : pz === 1 ? 2 : pz === 2 ? 2 + n : -1, espV = pz < 3 ? -1 : pz === 3 ? 0 : n;
        h = pilaHTML('Pila vieja · nivel ' + cpl + (pz >= 3 ? ' (activa)' : ''), vieja, espV) + pilaHTML('Pila nueva · nivel ' + tdpl + (pz < 3 ? ' (activa)' : ''), nueva, espN);
      } else if (ok) {
        pasos = ['Desapila EIP y CS de retorno: mismo nivel, misma pila.', 'Descarta ' + nb + ' bytes: los parámetros que apiló quien llamó.'];
        const f = [['EIP de retorno', 'on', pz >= 1], ['CS de retorno (RPL ' + cpl + ')', 'on', pz >= 1]].concat(params(n).map(p => [p, '', pz >= 2])).concat([['datos de quien llamó', '']]);
        h = pilaHTML('La misma pila · nivel ' + cpl, f, pz === 0 ? 0 : pz === 1 ? 2 : 2 + n);
      }
      if (pasos.length) {
        h += '<div style="flex-basis:100%"><div class="ctrl"><button type="button" id="ret-paso"' + (pz >= pasos.length ? ' disabled' : '') + '>RET ' + nb + ' · paso ' + Math.min(pz + 1, pasos.length) + ' de ' + pasos.length + ' ▶</button><button type="button" id="ret-reset"' + (pz ? '' : ' disabled') + '>Volver al CALL</button></div>' +
          (pz ? '<ol class="pasos">' + pasos.slice(0, pz).map(t => '<li>' + t + '</li>').join('') + '</ol>' : '') + '</div>';
      }
      stk.innerHTML = h;
      const bp = document.getElementById('ret-paso'), br = document.getElementById('ret-reset');
      if (bp) bp.addEventListener('click', () => { st.paso++; run(); });
      if (br) br.addEventListener('click', () => { st.paso = 0; run(); });
      exp.textContent = !p1 ? 'La puerta tiene DPL ' + gdpl + ' y quien llama tiene nivel efectivo ' + epl + ': el SO no habilitó esta puerta para ese nivel.'
        : !p2 ? (op === 'jmp' && !c && tdpl < cpl ? 'Un JMP por puerta nunca cambia de nivel: no apila dirección de retorno, así que no habría forma de volver. Para subir hace falta CALL.' : 'Una puerta lleva a código del mismo nivel o más privilegiado, nunca a uno menos privilegiado: para bajar está RET.')
        : op === 'jmp' ? 'JMP por puerta: se usa el punto de entrada fijo de la puerta, pero el CPL no cambia y no se apila nada. WC se ignora.'
        : cambia ? 'El procesador toma SS' + tdpl + ':ESP' + tdpl + ' del TSS, apila el SS:ESP viejo, copia ' + n + ' parámetro' + (n === 1 ? '' : 's') + ' y apila CS:EIP. Para volver, el servicio termina con RET ' + 4 * n + ' (RET lejano con 4 · WC), que también descarta los parámetros de la pila vieja.'
        : c && tdpl < cpl ? 'Destino ajustable: se entra por la puerta pero se sigue ejecutando con CPL ' + cpl + '. Sin cambio de nivel no hay cambio de pila ni copia: WC se ignora.'
        : 'CALL por puerta dentro del mismo nivel: misma pila, y los parámetros ya están ahí (WC se ignora). Se vuelve con RET ' + 4 * n + '.';
    };
    wc.querySelectorAll('button[data-op]').forEach(b => b.addEventListener('click', () => {
      st.op = b.dataset.op; st.paso = 0;
      wc.querySelectorAll('button[data-op]').forEach(x => x.classList.toggle('sel', x === b));
      run();
    }));
    run();
  }

  // ---- 3. Pila convencional o con expansión hacia abajo ----
  const we = document.getElementById('w-ed');
  if (we) {
    const lv = document.getElementById('ed-lv'), bar = document.getElementById('ed-bar'), out = document.getElementById('ed-out'), exp = document.getElementById('ed-exp');
    const TOP = 0x10000;
    const st = { ed: 1, lim: 0xDFFF, sp: 0xF000, top: 0x10000, msg: '', bad: false };
    const valido = o => st.ed ? o > st.lim && o <= 0xFFFF : o >= 0 && o <= st.lim;
    const reset = () => { if (st.ed) { st.lim = 0xDFFF; st.sp = 0xF000; st.top = TOP; } else { st.lim = 0x3FFF; st.sp = 0x3000; st.top = 0x4000; } st.msg = ''; st.bad = false; };
    const run = () => {
      lv.innerHTML = grupo('ed', 'Segmento', st, [[0, 'convencional (ED = 0)'], [1, 'expand-down (ED = 1)']]) +
        '<div class="g"><button type="button" data-a="push">PUSH × 1024</button><button type="button" data-a="pop">POP × 1024</button><button type="button" data-a="grow">Ampliar 4 KB</button><button type="button" data-a="reset">Reiniciar</button></div>';
      lv.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => { st.ed = +b.dataset.v; reset(); run(); }));
      lv.querySelectorAll('button[data-a]').forEach(b => b.addEventListener('click', () => accion(b.dataset.a)));
      const pct = o => (100 * o / TOP) + '%';
      const lo = st.ed ? st.lim + 1 : 0, hi = st.ed ? TOP : st.lim + 1;
      const usadoIni = st.top; // tope fijo: donde arrancó la pila
      bar.innerHTML = '<div class="ok" style="left:' + pct(lo) + ';width:' + pct(hi - lo) + '"></div>' +
        '<div class="used" style="left:' + pct(st.sp) + ';width:' + pct(Math.max(0, usadoIni - st.sp)) + '"></div>' +
        '<div class="mk t" style="left:' + pct(st.lim + 1) + '"><span>límite ' + hx(st.lim, 4) + '</span></div>' +
        '<div class="mk b" style="left:' + pct(st.sp) + '"><span>SP ' + hx(st.sp, 4) + '</span></div>';
      out.innerHTML = F('Desplazamientos válidos', st.ed ? hx(st.lim + 1, 4) + ' … FFFF' : '0000 … ' + hx(st.lim, 4)) +
        F('SP', hx(st.sp, 4)) + F('Pila usada', Math.max(0, usadoIni - st.sp) + ' bytes') + (st.msg ? F('Último paso', st.msg, st.bad ? 'no' : 'ok') : '');
      exp.textContent = st.ed
        ? 'Expand-down: el límite marca el borde de abajo. La pila crece hacia el límite, y para darle más lugar alcanza con bajarlo: la base no se mueve y ninguna dirección guardada en la pila cambia. Así funciona el paso 7 de la práctica.'
        : 'Convencional: los desplazamientos válidos van de 0 al límite, y la pila crece hacia el 0. Subir el límite agranda el segmento por arriba, donde la pila no lo necesita. Para crecer hacia abajo habría que mover todo el contenido y cambiaría cada desplazamiento guardado (ESP, EBP, punteros a variables locales).';
    };
    const accion = a => {
      st.bad = false;
      if (a === 'reset') { reset(); return run(); }
      if (a === 'push') {
        for (let i = 0; i < 1024; i++) {
          if (st.sp - 2 < 0 || !valido(st.sp - 2) || !valido(st.sp - 1)) { st.msg = '#SS en PUSH: SP − 2 = ' + hx(st.sp - 2 & 0xFFFF, 4) + ' queda fuera del segmento'; st.bad = true; return run(); }
          st.sp -= 2;
        }
        st.msg = '1024 PUSH: 2 KB más de pila';
      } else if (a === 'pop') {
        for (let i = 0; i < 1024; i++) {
          if (st.sp + 1 > 0xFFFF || !valido(st.sp) || !valido(st.sp + 1)) { st.msg = '#SS en POP: desbordamiento negativo (se sacó más de lo que se puso)'; st.bad = true; return run(); }
          st.sp += 2;
        }
        st.msg = '1024 POP: 2 KB menos';
      } else if (a === 'grow') {
        if (st.ed) {
          if (st.lim < 0x1000) { st.msg = 'No hay más lugar debajo'; st.bad = true; }
          else { st.lim -= 0x1000; st.msg = 'El SO bajó el límite a ' + hx(st.lim, 4) + 'h'; }
        } else {
          if (st.lim < 0xF000) { st.lim += 0x1000; st.msg = 'El límite subió a ' + hx(st.lim, 4) + 'h… pero la pila crece hacia el 0'; st.bad = true; }
          else { st.msg = 'El segmento ya ocupa 64 KB'; st.bad = true; }
        }
      }
      run();
    };
    reset(); run();
  }
}
