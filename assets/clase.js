// Barra de progreso de lectura, capítulo actual en el índice y tiempo de lectura
{
  const bar = document.getElementById('readbar');
  const links = [...document.querySelectorAll('.toc a')];
  const chaps = links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  const onScroll = () => {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    if (bar) bar.style.width = (max > 0 ? h.scrollTop / max * 100 : 0) + '%';
    let cur = 0;
    chaps.forEach((c, i) => { if (c.getBoundingClientRect().top < 140) cur = i; });
    links.forEach((a, i) => a.classList.toggle('cur', i === cur));
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const rt = document.getElementById('rtime');
  const main = document.querySelector('.content');
  if (rt && main) {
    const words = main.innerText.split(/\s+/).length;
    rt.textContent = 'lectura de ' + Math.max(1, Math.round(words / 200)) + ' min';
  }
}
