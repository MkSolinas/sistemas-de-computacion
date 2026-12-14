// Autoevaluación: una pregunta por pantalla.
// Lee las preguntas de <script type="application/json" id="quiz-data">
// Formato: [{"q":"Pregunta","o":["opción A","opción B",...],"a":índice_correcto,"e":"explicación"}]
{
  const box = document.getElementById('quiz');
  const src = document.getElementById('quiz-data');
  if (box && src) {
    const data = JSON.parse(src.textContent);
    const L = 'ABCDEF';
    const classUrl = box.dataset.clase || 'index.html';
    let i = 0, picked = null;
    const answers = new Array(data.length).fill(null);

    const el = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    };
    const btn = (cls, text, fn) => {
      const b = el('button', cls, text);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    };

    const progress = () => {
      const bar = el('div', 'qz-progress');
      data.forEach((d, k) => {
        const s = el('span');
        if (answers[k] !== null) s.className = answers[k] === d.a ? 'ok' : 'bad';
        if (k === i) s.classList.add('cur');
        bar.append(s);
      });
      return bar;
    };

    const choose = k => {
      if (picked !== null) return;
      picked = k;
      answers[i] = k;
      render();
    };

    const next = () => {
      if (picked === null) return;
      i++;
      picked = null;
      render();
    };

    const restart = () => {
      answers.fill(null);
      i = 0;
      picked = null;
      render();
    };

    function render() {
      box.innerHTML = '';
      if (i >= data.length) return renderEnd();
      const d = data[i];
      box.append(progress());
      box.append(el('p', 'qz-count', 'Pregunta ' + (i + 1) + ' de ' + data.length));
      const q = el('h2', 'qz-q', d.q);
      q.tabIndex = -1;
      box.append(q);
      const opts = el('div', 'qz-opts');
      d.o.forEach((txt, k) => {
        const b = btn('qz-opt', null, () => choose(k));
        b.append(el('span', 'qz-letter', L[k] + ' -'), el('span', 'qz-txt', txt));
        if (picked !== null) {
          b.disabled = true;
          if (k === d.a) b.classList.add('ok');
          else if (k === picked) b.classList.add('bad');
        }
        opts.append(b);
      });
      box.append(opts);
      if (picked !== null) {
        const right = picked === d.a;
        const fb = el('div', 'qz-fb ' + (right ? 'ok' : 'bad'));
        fb.setAttribute('aria-live', 'polite');
        fb.append(el('p', 'qz-verdict', right ? '✓ Correcto' : '✗ Incorrecto'), el('p', null, d.e || ''));
        box.append(fb);
        const nb = btn('qz-next', i === data.length - 1 ? 'Ver resultado →' : 'Siguiente →', next);
        box.append(nb);
        nb.focus();
      } else {
        box.append(el('p', 'qz-hint', 'Elegí una opción (también con las teclas A, B, C, D).'));
        q.focus({ preventScroll: true });
      }
    }

    function renderEnd() {
      const ok = answers.filter((a, k) => a === data[k].a).length;
      box.append(progress());
      const end = el('div', 'qz-end');
      end.append(el('p', 'qz-count', 'Resultado'));
      end.append(el('p', 'qz-total', ok + ' / ' + data.length));
      end.append(el('p', 'qz-msg', ok === data.length ? '¡Excelente! Respondiste todo bien.'
        : ok >= data.length * 0.7 ? 'Muy bien. Repasá las que fallaste.'
        : 'Conviene volver a leer la clase y reintentar.'));
      const wrong = data.map((d, k) => ({ d, k })).filter(x => answers[x.k] !== x.d.a);
      if (wrong.length) {
        end.append(el('h3', 'qz-sub', 'Para repasar'));
        const ul = el('ol', 'qz-review');
        wrong.forEach(({ d, k }) => {
          const li = el('li');
          li.value = k + 1;
          li.append(el('p', 'qz-rq', d.q), el('p', 'qz-ra', 'Respuesta correcta: ' + d.o[d.a]), el('p', 'qz-re', d.e || ''));
          ul.append(li);
        });
        end.append(ul);
      }
      const row = el('div', 'qz-actions');
      row.append(btn('qz-next', 'Reintentar', restart));
      const back = el('a', 'qz-link', 'Volver a la clase');
      back.href = classUrl;
      row.append(back);
      end.append(row);
      box.append(end);
    }

    document.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || i >= data.length) return;
      const k = L.indexOf(e.key.toUpperCase());
      if (k >= 0 && k < data[i].o.length && picked === null) { e.preventDefault(); choose(k); }
    });

    render();
  }
}
