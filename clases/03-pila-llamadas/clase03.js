// Widgets de la clase 03: pila paso a paso y llamada a calc_sum
{
  const h = (n, w) => n.toString(16).toUpperCase().padStart(w, "0");
  // Pila paso a paso
  const prog = [
    { i: 'push dword 1', op: 'push', v: 1 },
    { i: 'push dword 2', op: 'push', v: 2 },
    { i: 'push dword 3', op: 'push', v: 3 },
    { i: 'pop eax', op: 'pop', r: 'EAX' },
    { i: 'pop ebx', op: 'pop', r: 'EBX' },
    { i: 'pop ecx', op: 'pop', r: 'ECX' }
  ];
  const view = document.getElementById('pila-vista');
  const instr = document.getElementById('pila-instr'), regs = document.getElementById('pila-regs');
  const prev = document.getElementById('pila-prev'), next = document.getElementById('pila-next'), reset = document.getElementById('pila-reset');
  const addrs = [0x1000, 0xFFC, 0xFF8, 0xFF4];
  let k = 0;
  const state = n => {
    const mem = {}, r = { EAX: '?', EBX: '?', ECX: '?' };
    let esp = 0x1000;
    for (let j = 0; j < n; j++) {
      const p = prog[j];
      if (p.op === 'push') { esp -= 4; mem[esp] = p.v; }
      else { r[p.r] = mem[esp]; esp += 4; }
    }
    return { mem, r, esp };
  };
  const render = () => {
    const s = state(k);
    view.innerHTML = '';
    addrs.forEach(a => {
      const live = a >= s.esp && a !== 0x1000;
      const row = document.createElement('div');
      row.className = 'cell' + (a === s.esp ? ' on' : '') + (live ? '' : ' free');
      const c1 = document.createElement('span'); c1.className = 'addr'; c1.textContent = h(a, 4) + 'h';
      const c2 = document.createElement('span'); c2.className = 'val';
      c2.textContent = a === 0x1000 ? '(fondo de la pila)' : (a in s.mem ? s.mem[a] + (live ? '' : '  (ya liberado)') : '');
      const c3 = document.createElement('span'); c3.className = 'ptr'; c3.textContent = a === s.esp ? '← ESP' : '';
      row.append(c1, c2, c3); view.appendChild(row);
    });
    instr.textContent = k === 0 ? 'Inicio: ESP = 1000h' : (k + '. ' + prog[k - 1].i + '   →   ESP = ' + h(s.esp, 4) + 'h');
    regs.textContent = 'EAX = ' + s.r.EAX + '   EBX = ' + s.r.EBX + '   ECX = ' + s.r.ECX;
    prev.disabled = k === 0; next.disabled = k === prog.length;
  };
  if (view) {
    prev.addEventListener('click', () => { if (k > 0) { k--; render(); } });
    next.addEventListener('click', () => { if (k < prog.length) { k++; render(); } });
    reset.addEventListener('click', () => { k = 0; render(); });
    render();
  }
}

// Animación de la llamada a calc_sum
{
  const code = document.getElementById('fr-code');
  if (code) {
    const stackEl = document.getElementById('fr-stack'), regs = document.getElementById('fr-regs'), exp = document.getElementById('fr-exp');
    const prev = document.getElementById('fr-prev'), next = document.getElementById('fr-next'), reset = document.getElementById('fr-reset');
    const lines = [
      ['; --- llamador ---', 1],
      ['push resultado      ; 2.º parámetro: &resultado'],
      ['push dword 3        ; 1.er parámetro: n = 3'],
      ['call calc_sum'],
      ['add  esp, 8         ; el llamador limpia'],
      ['; --- calc_sum ---', 1],
      ['push ebp'],
      ['mov  ebp, esp'],
      ['sub  esp, 4         ; espacio para sum'],
      ['mov  dword [ebp-4], 0'],
      ['...                 ; sum = 6, eax = sum, ecx = sump'],
      ['mov  [ecx], eax     ; *sump = sum'],
      ['mov  esp, ebp'],
      ['pop  ebp'],
      ['ret']
    ];
    const H = n => n.toString(16).toUpperCase().padStart(4, '0') + 'h';
    // Cada paso: línea ejecutada, cambios y explicación
    const steps = [
      { l: -1, e: 'Estado inicial: el llamador tiene su propio frame. ESP = 1000h y EBP = 1010h.' },
      { l: 1, esp: 0xFFC, w: [0xFFC, '&resultado'], e: 'Los parámetros se empujan de derecha a izquierda: primero el segundo, la dirección de resultado.' },
      { l: 2, esp: 0xFF8, w: [0xFF8, 'n = 3'], e: 'Después el primer parámetro, n. Queda más cerca de la cima.' },
      { l: 3, esp: 0xFF4, w: [0xFF4, 'dir. de retorno'], e: 'CALL empuja la dirección de la instrucción siguiente (add esp, 8) y salta a calc_sum.' },
      { l: 6, esp: 0xFF0, w: [0xFF0, 'EBP guardado (1010h)'], e: 'Prólogo: la función guarda el EBP del llamador para poder restaurarlo al salir.' },
      { l: 7, ebp: 0xFF0, e: 'EBP = ESP. Desde ahora EBP queda fijo: los parámetros están en [ebp+8] y [ebp+12].' },
      { l: 8, esp: 0xFEC, e: 'Se reservan 4 bytes para la variable local sum, en [ebp-4].' },
      { l: 9, w: [0xFEC, 'sum = 0'], e: 'Se inicializa sum. Las locales siempre se acceden con offsets negativos desde EBP.' },
      { l: 10, w: [0xFEC, 'sum = 6'], e: 'El bucle suma 1 + 2 + 3 leyendo n desde [ebp+8].' },
      { l: 11, res: 6, e: 'Se escribe el resultado a través del puntero sump, que estaba en [ebp+12].' },
      { l: 12, esp: 0xFF0, e: 'Epílogo: ESP vuelve a EBP y la variable local queda liberada (el dato sigue ahí, pero ya no es válido).' },
      { l: 13, esp: 0xFF4, ebp: 0x1010, e: 'POP restaura el EBP del llamador. Ahora la cima es la dirección de retorno.' },
      { l: 14, esp: 0xFF8, e: 'RET saca la dirección de retorno y salta a ella: la ejecución vuelve al llamador.' },
      { l: 4, esp: 0x1000, e: 'El llamador quita los dos parámetros sumando 8 a ESP. La pila queda como al principio.' }
    ];
    const addrs = [0x1000, 0xFFC, 0xFF8, 0xFF4, 0xFF0, 0xFEC];
    let k = 0;
    const state = n => {
      const s = { esp: 0x1000, ebp: 0x1010, mem: {}, res: '?' };
      for (let j = 0; j <= n; j++) {
        const st = steps[j];
        if (st.esp !== undefined) s.esp = st.esp;
        if (st.ebp !== undefined) s.ebp = st.ebp;
        if (st.w) s.mem[st.w[0]] = st.w[1];
        if (st.res !== undefined) s.res = st.res;
      }
      return s;
    };
    const span = (cls, txt) => { const e = document.createElement('span'); e.className = cls; e.textContent = txt; return e; };
    const render = () => {
      const s = state(k), st = steps[k];
      code.textContent = '';
      lines.forEach(([txt, sep], i) => {
        const ln = span('ln' + (sep ? ' sep' : '') + (i === st.l ? ' cur' : ''), txt);
        code.appendChild(ln);
      });
      stackEl.textContent = '';
      addrs.forEach(a => {
        const row = document.createElement('div');
        const live = a >= s.esp;
        row.className = 'cell' + (a === s.esp ? ' on' : '') + (live ? '' : ' free');
        let lab = H(a);
        if (s.ebp === 0xFF0 && a !== s.ebp) lab = 'EBP' + (a > s.ebp ? '+' : '−') + Math.abs(a - s.ebp);
        else if (s.ebp === 0xFF0) lab = 'EBP';
        row.appendChild(span('addr', lab));
        const v = a === 0x1000 ? '(frame del llamador)' : (s.mem[a] || '');
        row.appendChild(span('val', v + (!live && s.mem[a] ? '  (liberado)' : '')));
        const p = span('ptr', '');
        if (a === s.esp) p.appendChild(span('esp', '← ESP '));
        if (a === s.ebp) p.appendChild(span('ebp', '← EBP'));
        row.appendChild(p);
        stackEl.appendChild(row);
      });
      regs.textContent = 'ESP = ' + H(s.esp) + '   EBP = ' + H(s.ebp) + '   resultado = ' + s.res;
      exp.textContent = (k ? 'Paso ' + k + ' de ' + (steps.length - 1) + ': ' : '') + st.e;
      prev.disabled = k === 0; next.disabled = k === steps.length - 1;
    };
    prev.addEventListener('click', () => { if (k > 0) { k--; render(); } });
    next.addEventListener('click', () => { if (k < steps.length - 1) { k++; render(); } });
    reset.addEventListener('click', () => { k = 0; render(); });
    render();
  }
}
