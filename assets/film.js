// A large Play button on each video guide. The video is only loaded when it is pressed.
document.querySelectorAll('video[poster]').forEach(v=>{
  const box=document.createElement('div'),b=document.createElement('button');
  box.className='player';v.before(box);box.append(v,b);v.controls=false;
  b.type='button';b.className='play';b.setAttribute('aria-label','Play: '+(v.getAttribute('aria-label')||'video guide'));
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  b.onclick=()=>{v.controls=true;b.remove();v.focus();v.play().catch(()=>{});};
});
document.addEventListener('play',e=>document.querySelectorAll('video').forEach(v=>{if(v!==e.target)v.pause();}),true);
