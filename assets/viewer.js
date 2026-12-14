(function(){
  var deck=document.getElementById('deck');
  var slides=[].slice.call(deck.querySelectorAll(':scope > section'));
  var n=slides.length, i=0;
  var count=document.getElementById('count'), bar=document.getElementById('bar');
  var toc=document.getElementById('toc'), list=document.getElementById('toc-list');
  slides.forEach(function(s,k){
    var h=s.querySelector('h1,h2'); var li=document.createElement('li');
    li.textContent=h?h.textContent.replace(/\s+/g,' ').trim():('Diapositiva '+(k+1));
    li.onclick=function(){go(k);toc.hidden=true;}; list.appendChild(li);
  });
  // Achica el contenido de una diapositiva si no entra en el alto disponible
  function fitAll(){
    slides.forEach(function(s){
      var box=s.querySelector('.fitbox'); if(!box) return;
      var was=s.classList.contains('active');
      if(!was){s.style.visibility='hidden';s.style.display='flex';}
      box.style.transform='none'; box.style.width='';
      var foot=s.querySelector('.foot');
      var avail=(foot?foot.offsetTop-24:1080-160)-box.offsetTop;
      var h=box.scrollHeight;
      if(h>avail){var sc=Math.max(.48,avail/h);box.style.transform='scale('+sc+')';box.style.width=(100/sc)+'%';}
      if(!was){s.style.display='';s.style.visibility='';}
    });
  }
  function fit(){
    var st=document.getElementById('stage');
    var sc=Math.min(st.clientWidth/1920, st.clientHeight/1080);
    deck.style.transform='scale('+sc+')';
  }
  function go(k){
    k=Math.max(0,Math.min(n-1,k));
    slides[i].classList.remove('active'); i=k; slides[i].classList.add('active');
    count.textContent=(i+1)+' / '+n; bar.style.width=((i+1)/n*100)+'%';
    [].forEach.call(list.children,function(li,j){li.classList.toggle('cur',j===i);});
    if(location.hash!=='#'+(i+1)) history.replaceState(null,'','#'+(i+1));
  }
  function fromHash(){var h=parseInt(location.hash.slice(1),10);return isNaN(h)?0:h-1;}
  document.getElementById('next').onclick=function(){go(i+1);};
  document.getElementById('prev').onclick=function(){go(i-1);};
  document.getElementById('toc-btn').onclick=function(){toc.hidden=!toc.hidden;};
  document.getElementById('print').onclick=function(){window.print();};
  document.getElementById('fs').onclick=function(){
    if(document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
  };
  document.addEventListener('keydown',function(e){
    if(e.metaKey||e.ctrlKey||e.altKey) return;
    var k=e.key;
    if(k==='ArrowRight'||k==='PageDown'||k===' '){e.preventDefault();go(i+1);}
    else if(k==='ArrowLeft'||k==='PageUp'){e.preventDefault();go(i-1);}
    else if(k==='Home') go(0); else if(k==='End') go(n-1);
    else if(k==='f'||k==='F') document.getElementById('fs').click();
    else if(k==='i'||k==='I') toc.hidden=!toc.hidden;
    else if(k==='Escape') toc.hidden=true;
  });
  var tx=null;
  deck.addEventListener('touchstart',function(e){tx=e.touches[0].clientX;},{passive:true});
  deck.addEventListener('touchend',function(e){
    if(tx===null)return; var dx=e.changedTouches[0].clientX-tx; tx=null;
    if(Math.abs(dx)>40) go(i+(dx<0?1:-1));
  });
  window.addEventListener('resize',fit);
  window.addEventListener('hashchange',function(){go(fromHash());});
  slides[0].classList.add('active'); fit(); go(fromHash());
  fitAll(); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(fitAll);
})();
