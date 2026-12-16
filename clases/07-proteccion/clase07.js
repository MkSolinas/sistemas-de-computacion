// Widgets de la clase 07: verificador de privilegios y verificador de instrucciones
{
  const F = (k, v, cls) => '<div class="f' + (cls ? ' ' + cls : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p></div>';
  // Grupo de botones 0..n-1 (o con etiquetas) que guarda su valor en st[key]
  const grupo = (key, label, st, opts) => {
    const vals = opts || [0, 1, 2, 3];
    return '<div class="g"><span class="k">' + label + '</span>' + vals.map((v, i) => {
      const val = Array.isArray(v) ? v[0] : v, txt = Array.isArray(v) ? v[1] : v;
      return '<button type="button" data-k="' + key + '" data-v="' + val + '"' + (String(st[key]) === String(val) ? ' class="on"' : '') + '>' + txt + '</button>';
    }).join('') + '</div>';
  };
  const enganchar = (cont, st, run) => cont.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.v; st[b.dataset.k] = /^\d+$/.test(v) ? +v : v === 'true' ? true : v === 'false' ? false : v; run();
  }));
  const SINO = [['false', 'no'], ['true', 'sí']];

  // ---- Verificador de privilegios ----
  const wp = document.getElementById('w-priv');
  if (wp) {
    const lv = document.getElementById('priv-lv'), out = document.getElementById('priv-out'), exp = document.getElementById('priv-exp');
    const st = { op: 'datos', cpl: 3, rpl: 3, dpl: 3, gate: 3, c: false };
    const EJ = { datos: { cpl: 1, rpl: 1, dpl: 3, c: false }, pila: { cpl: 3, rpl: 3, dpl: 0 }, codigo: { cpl: 3, rpl: 3, dpl: 0, c: false }, puerta: { cpl: 3, rpl: 3, gate: 3, dpl: 0, c: false }, ret: { cpl: 0, rpl: 3, dpl: 3, c: false } };
    const run = () => {
      const { op, cpl, rpl, dpl, gate, c } = st;
      let h = grupo('cpl', 'CPL', st);
      if (op === 'datos') h += grupo('rpl', 'RPL selector', st) + grupo('dpl', 'DPL segmento', st) + grupo('c', 'Código ajustable legible', st, SINO);
      if (op === 'pila') h += grupo('rpl', 'RPL de SS', st) + grupo('dpl', 'DPL de SS', st);
      if (op === 'codigo') h += grupo('rpl', 'RPL selector', st) + grupo('dpl', 'DPL destino', st) + grupo('c', 'C ajustable', st, SINO);
      if (op === 'puerta') h += grupo('rpl', 'RPL selector', st) + grupo('gate', 'DPL puerta', st) + grupo('dpl', 'DPL destino', st) + grupo('c', 'C ajustable', st, SINO);
      if (op === 'ret') h += grupo('rpl', 'RPL del CS de retorno', st) + grupo('dpl', 'DPL destino', st) + grupo('c', 'C ajustable', st, SINO);
      lv.innerHTML = h; enganchar(lv, st, run);
      let ok, regla, cuenta, nuevo = cpl, pila = 'la misma', por;
      const epl = Math.max(cpl, rpl);
      if (op === 'datos' && c) {
        regla = 'Sin control de privilegio'; cuenta = 'C = 1 y R = 1'; ok = true;
        por = 'Caso especial: cargar en DS, ES, FS o GS un segmento de código ajustable y legible no revisa el privilegio. Tiene sentido: ese código ya se puede ejecutar desde cualquier nivel menos privilegiado, así que leerlo (por ejemplo, sus tablas de constantes) no revela nada nuevo.';
      } else if (op === 'datos') {
        regla = 'máx(CPL, RPL) ≤ DPL'; cuenta = 'máx(' + cpl + ', ' + rpl + ') = ' + epl + (epl <= dpl ? ' ≤ ' : ' > ') + dpl; ok = epl <= dpl;
        por = ok ? 'El nivel efectivo (' + epl + ') es igual o más privilegiado que el de los datos (' + dpl + '). Se carga el registro de segmento y los accesos siguientes solo revisan límite y tipo.'
          : (cpl <= dpl ? 'El CPL alcanzaría, pero el RPL del selector (' + rpl + ') rebaja el privilegio: es lo que hace ARPL para que el núcleo no use punteros de la aplicación contra sí mismo.' : 'Código de nivel ' + cpl + ' intentando usar datos de nivel ' + dpl + ', más privilegiados: degradaría su seguridad.');
      } else if (op === 'pila') {
        regla = 'CPL = RPL = DPL'; cuenta = cpl + (cpl === rpl ? ' = ' : ' ≠ ') + rpl + (rpl === dpl ? ' = ' : ' ≠ ') + dpl; ok = cpl === rpl && rpl === dpl;
        por = ok ? 'Cada nivel usa su propia pila, y esta es la del nivel ' + cpl + '.' : 'La pila tiene que ser exactamente del nivel del código: ni más privilegiada (la aplicación podría leer o pisar la del núcleo) ni menos (podría modificar las direcciones de retorno del núcleo).';
      } else if (op === 'codigo') {
        if (!c) { regla = 'DPL = CPL y RPL ≤ CPL'; cuenta = 'DPL ' + dpl + (dpl === cpl ? ' = ' : ' ≠ ') + 'CPL ' + cpl + ', RPL ' + rpl + (rpl <= cpl ? ' ≤ ' : ' > ') + cpl; ok = dpl === cpl && rpl <= cpl;
          por = ok ? 'Salto dentro del mismo nivel: el CPL no cambia.' : dpl !== cpl ? 'Un JMP o CALL directo no cambia de nivel, ni hacia arriba ni hacia abajo. Para entrar a un nivel más privilegiado hace falta una puerta.' : 'El RPL del selector es menos privilegiado que el CPL.';
        } else { regla = 'DPL ≤ CPL (RPL no se mira)'; cuenta = dpl + (dpl <= cpl ? ' ≤ ' : ' > ') + cpl; ok = dpl <= cpl;
          por = ok ? 'Segmento ajustable: se puede llamar desde el mismo nivel o uno menos privilegiado, pero se ejecuta con el CPL de quien llama (' + cpl + '). No da privilegio.' : 'Un segmento ajustable no puede ser llamado desde un nivel más privilegiado que el suyo.'; }
      } else if (op === 'puerta') {
        const p1 = epl <= gate, p2 = dpl <= cpl;
        regla = 'máx(CPL, RPL) ≤ DPL puerta y DPL destino ≤ CPL';
        cuenta = 'máx(' + cpl + ', ' + rpl + ') = ' + epl + (p1 ? ' ≤ ' : ' > ') + gate + ' · ' + dpl + (p2 ? ' ≤ ' : ' > ') + cpl;
        ok = p1 && p2;
        if (ok && !c && dpl < cpl) { nuevo = dpl; pila = 'la del nivel ' + dpl + ', del TSS'; }
        por = !p1 ? 'La puerta no está habilitada para el nivel ' + epl + ': el SO le puso DPL ' + gate + '.' : !p2 ? 'Una puerta sirve para subir de nivel o quedarse, nunca para bajar: el destino tiene DPL ' + dpl + ', menos privilegiado que el CPL ' + cpl + '.'
          : nuevo < cpl ? 'Se entra al código de nivel ' + dpl + ' por el punto fijo que define la puerta. El procesador cambia a la pila del nivel ' + dpl + ' (tomada del TSS) y guarda ahí el SS:ESP y el CS:EIP de la aplicación.' : c && dpl < cpl ? 'Destino ajustable: se ejecuta con el CPL de quien llama (' + cpl + '), sin cambiar de pila.' : 'Llamada por puerta dentro del mismo nivel: no cambia el CPL ni la pila.';
      } else {
        const p1 = rpl >= cpl, p2 = c ? dpl <= rpl : dpl === rpl;
        regla = c ? 'RPL ≥ CPL y DPL ≤ RPL' : 'RPL ≥ CPL y DPL = RPL';
        cuenta = 'RPL ' + rpl + (p1 ? ' ≥ ' : ' < ') + 'CPL ' + cpl + ' · DPL ' + dpl + (p2 ? (c ? ' ≤ ' : ' = ') : (c ? ' > ' : ' ≠ ')) + 'RPL ' + rpl;
        ok = p1 && p2;
        if (ok) { nuevo = rpl; if (rpl > cpl) pila = 'la de la aplicación, que se desapila'; }
        por = !p1 ? 'RET nunca puede volver a un nivel más privilegiado: así una aplicación no puede fabricar una dirección de retorno al núcleo.' : !p2 ? 'El segmento al que se vuelve tiene que ser del nivel que indica el RPL del selector apilado.'
          : rpl > cpl ? 'Retorno hacia afuera: el CPL pasa a ' + rpl + ', se recupera la pila de ese nivel y los registros DS, ES, FS y GS que apunten a segmentos más privilegiados se cargan con el selector nulo.' : 'Retorno dentro del mismo nivel.';
      }
      out.innerHTML = F('Regla', regla) + F('Con estos valores', cuenta) + F('Resultado', ok ? '✓ Permitido' : '✗ #GP', ok ? 'ok' : 'no') + (ok ? F('CPL después', nuevo) + F('Pila', pila) : '');
      exp.textContent = por;
    };
    wp.querySelectorAll('button[data-op]').forEach(b => b.addEventListener('click', () => {
      st.op = b.dataset.op; Object.assign(st, EJ[st.op]);
      wp.querySelectorAll('button[data-op]').forEach(x => x.classList.toggle('sel', x === b));
      run();
    }));
    Object.assign(st, EJ.datos);
    run();
  }

  // ---- Verificador de instrucciones ----
  const wi = document.getElementById('w-instr');
  if (wi) {
    const lv = document.getElementById('ins-lv'), tab = document.getElementById('ins-out');
    const st = { cpl: 3, iopl: 0, mapa: false, umip: true };
    const OK = 'Se ejecuta', NO = '#GP', IG = 'Se ignora';
    const run = () => {
      lv.innerHTML = grupo('cpl', 'CPL', st) + grupo('iopl', 'IOPL', st) + grupo('mapa', 'Puerto en el mapa de E/S', st, SINO) + grupo('umip', 'UMIP', st, SINO);
      enganchar(lv, st, run);
      const { cpl, iopl, mapa, umip } = st, cio = cpl <= iopl, c0 = cpl === 0;
      const filas = [
        ['IN, OUT, INS, OUTS', cio || mapa ? OK : NO, cio ? 'CPL ' + cpl + ' ≤ IOPL ' + iopl + '.' : mapa ? 'CPL > IOPL, pero el bit del puerto en el mapa de E/S del TSS vale 0: permitido.' : 'CPL ' + cpl + ' > IOPL ' + iopl + ' y el mapa de E/S no habilita el puerto.'],
        ['CLI, STI', cio ? OK : NO, cio ? 'CPL ≤ IOPL: puede apagar y prender las interrupciones.' : 'CPL > IOPL. El mapa de E/S no sirve para estas: solo cubre puertos.'],
        ['POPF (cambiar IF)', cio ? OK : IG, cio ? 'CPL ≤ IOPL: IF cambia.' : 'No hay excepción, pero IF queda como estaba.'],
        ['POPF (cambiar IOPL)', c0 ? OK : IG, c0 ? 'Solo el nivel 0 puede cambiar el IOPL.' : 'No hay excepción, pero el IOPL queda como estaba.'],
        ['HLT', c0 ? OK : NO, c0 ? 'Privilegiada, y CPL = 0.' : 'Privilegiada: exige CPL = 0.'],
        ['LGDT, LIDT, LLDT, LTR', c0 ? OK : NO, c0 ? 'Privilegiadas, y CPL = 0.' : 'Cargar las tablas del sistema exige CPL = 0.'],
        ['MOV CR0, MOV CR3', c0 ? OK : NO, c0 ? 'Privilegiada, y CPL = 0.' : 'Los registros de control exigen CPL = 0.'],
        ['RDMSR, WRMSR', c0 ? OK : NO, c0 ? 'Privilegiadas, y CPL = 0.' : 'Los registros del modelo exigen CPL = 0.'],
        ['SGDT, SIDT, SMSW', c0 || !umip ? OK : NO, c0 ? 'En el nivel 0 siempre se pueden.' : !umip ? 'No son privilegiadas: cualquier programa lee dónde están la GDT y la IDT.' : 'Con UMIP, #GP si CPL > 0. Linux la atrapa y la emula con valores falsos.'],
        ['INT 80h (puerta DPL 3)', OK, 'CPL ' + cpl + ' ≤ 3: la puerta acepta cualquier nivel y el código pasa al nivel 0.'],
        ['INT 0Eh (puerta DPL 0)', c0 ? OK : NO, c0 ? 'CPL 0 ≤ 0.' : 'CPL ' + cpl + ' > DPL 0 de la puerta. Código de error 72h.'],
        ['LAR, LSL, VERR, VERW', OK, 'No son privilegiadas. Si el selector no sirve, no hay excepción: ponen ZF en 0.']
      ];
      tab.innerHTML = '<tr><th>Instrucción</th><th>Resultado</th><th>Por qué</th></tr>' + filas.map(([i, r, p]) =>
        '<tr class="' + (r === OK ? 'ok' : r === NO ? 'no' : 'ig') + '"><td>' + i + '</td><td>' + r + '</td><td>' + p + '</td></tr>').join('');
    };
    run();
  }
}
