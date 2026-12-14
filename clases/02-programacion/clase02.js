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

}
