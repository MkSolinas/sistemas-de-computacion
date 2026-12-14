// Autoevaluación multiple choice. Lee las preguntas de <script type="application/json" id="quiz-data">
// Formato: [{"q":"Pregunta","o":["opción A","opción B",...],"a":índice_correcto,"e":"explicación"}]
{
  const box = document.getElementById('quiz');
  const src = document.getElementById('quiz-data');
  if (box && src) {
    const data = JSON.parse(src.textContent);
    const letters = 'ABCDEF';
    const answers = new Array(data.length).fill(null);
    const list = document.createElement('ol');
    list.className = 'quiz-list';
    const score = document.createElement('div');
    score.className = 'quiz-score';
    score.setAttribute('aria-live', 'polite');

    const update = () => {
      const done = answers.filter(a => a !== null).length;
      const ok = answers.filter((a, i) => a === data[i].a).length;
      score.innerHTML = '';
      const p = document.createElement('p');
      if (done < data.length) {
        p.textContent = 'Respondiste ' + done + ' de ' + data.length + '. Correctas hasta ahora: ' + ok + '.';
        score.append(p);
      } else {
        const big = document.createElement('p');
        big.className = 'quiz-total';
        big.textContent = ok + ' / ' + data.length;
        p.textContent = ok === data.length ? '¡Excelente! Respondiste todo bien.'
          : ok >= data.length * 0.7 ? 'Muy bien. Repasá las preguntas marcadas en rojo.'
          : 'Conviene volver a leer la clase y reintentar.';
        const again = document.createElement('button');
        again.type = 'button';
        again.className = 'quiz-again';
        again.textContent = 'Reintentar';
        again.addEventListener('click', reset);
        score.append(big, p, again);
      }
    };

    const items = data.map((d, i) => {
      const li = document.createElement('li');
      li.className = 'quiz-q';
      const q = document.createElement('p');
      q.className = 'quiz-text';
      q.textContent = d.q;
      const opts = document.createElement('div');
      opts.className = 'quiz-opts';
      opts.setAttribute('role', 'group');
      opts.setAttribute('aria-label', 'Pregunta ' + (i + 1));
      const exp = document.createElement('p');
      exp.className = 'quiz-exp';
      exp.hidden = true;
      const btns = d.o.map((txt, k) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quiz-opt';
        const l = document.createElement('span');
        l.className = 'quiz-letter';
        l.textContent = letters[k];
        const t = document.createElement('span');
        t.textContent = txt;
        b.append(l, t);
        b.addEventListener('click', () => {
          if (answers[i] !== null) return;
          answers[i] = k;
          btns.forEach((x, j) => {
            x.disabled = true;
            if (j === d.a) x.classList.add('ok');
            else if (j === k) x.classList.add('bad');
          });
          li.classList.add(k === d.a ? 'right' : 'wrong');
          exp.textContent = (k === d.a ? 'Correcto. ' : 'Incorrecto. ') + (d.e || '');
          exp.hidden = false;
          update();
        });
        opts.append(b);
        return b;
      });
      li.append(q, opts, exp);
      list.append(li);
      return { li, btns, exp };
    });

    function reset() {
      answers.fill(null);
      items.forEach(({ li, btns, exp }) => {
        li.classList.remove('right', 'wrong');
        btns.forEach(b => { b.disabled = false; b.classList.remove('ok', 'bad'); });
        exp.hidden = true;
      });
      update();
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    box.append(list, score);
    update();
  }
}
