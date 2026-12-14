// Widgets de la clase 02: calculadora de modo real y pila paso a paso
{
  // Calculadora de direcciones en modo real
  const seg = document.getElementById('seg'), off = document.getElementById('off');
  const out = document.getElementById('calc-out'), steps = document.getElementById('calc-steps');
  const hex = v => /^[0-9a-f]{1,4}$/i.test(v) ? parseInt(v, 16) : null;
  const h = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
  const calc = () => {
    const s = hex(seg.value.trim()), o = hex(off.value.trim());
    if (s === null || o === null) { out.textContent = '¿?'; steps.textContent = 'Usá de 1 a 4 dígitos hexadecimales.'; return; }
    const phys = (s * 16 + o) & 0xFFFFF;
    steps.textContent = h(s, 4) + 'h × 16 = ' + h(s * 16, 5) + 'h, más ' + h(o, 4) + 'h';
    out.textContent = h(phys, 5) + 'h';
  };
  if (seg && off) { seg.addEventListener('input', calc); off.addEventListener('input', calc); calc(); }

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
