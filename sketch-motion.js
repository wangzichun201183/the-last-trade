/* Chapter marks and a brief navigation transition. Simulation timing stays separate. */
(() => {
  const mark='<svg class="sketch-flourish" viewBox="0 0 160 18" aria-hidden="true"><path d="M5 10 Q42 5 82 9 T153 7"/><path class="sketch-echo" d="M19 14 Q77 10 141 12"/></svg>';
  let pendingTransition=null;
  function clearTransition(current){
    current.timers.forEach(timer=>window.clearTimeout(timer));
    current.overlay.remove();
    if(current.main){
      if(current.inertBefore===null)current.main.removeAttribute('inert');
      else current.main.setAttribute('inert',current.inertBefore);
    }
    if(pendingTransition===current)pendingTransition=null;
  }
  function transition({hint='',rewind=false}={},onComplete){
    if(pendingTransition)return false;
    const complete=typeof onComplete==='function'?onComplete:()=>{};
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){complete();return true;}
    const overlay=document.createElement('div');overlay.className='chapter-transition';
    if(rewind)overlay.classList.add('is-rewind');
    const content=document.createElement('div');content.className='chapter-transition-content';
    const message=document.createElement('div');message.className='chapter-transition-message';
    message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.setAttribute('aria-atomic','true');
    const instruction=document.createElement('p');instruction.className='chapter-transition-hint';instruction.textContent=hint;
    if(rewind){
      const clock=document.createElement('div');clock.className='rewind-clock';clock.setAttribute('aria-hidden','true');
      clock.innerHTML='<svg viewBox="0 0 100 100"><path d="M49 10C72 8 91 29 89 52S69 91 47 88S9 68 11 47S27 12 49 10Z"/><g><path d="M50 24L49 51L69 61"/></g></svg>';
      message.append(clock);
    }else message.append(instruction);
    content.append(message);overlay.append(content);
    const main=document.querySelector('main');
    const current={overlay,main,inertBefore:main?.getAttribute('inert')??null,timers:[]};
    pendingTransition=current;
    if(main)main.setAttribute('inert','');
    document.body.append(overlay);
    current.timers.push(window.setTimeout(()=>{
      if(pendingTransition===current)overlay.classList.add('is-leaving');
    },820));
    current.timers.push(window.setTimeout(()=>{
      if(pendingTransition!==current)return;
      clearTransition(current);complete();
    },1000));
    return true;
  }
  function cancelTransition(){
    if(!pendingTransition)return false;
    clearTransition(pendingTransition);return true;
  }
  document.querySelectorAll('.page').forEach(page=>{
    const heading=page.querySelector('h1,h2');
    if(heading&&!heading.querySelector('.sketch-flourish'))heading.insertAdjacentHTML('beforeend',mark);
  });
  window.SketchMotion={
    transition,
    cancelTransition,
    enter(page){
      const heading=page.querySelector('h1,h2');
      if(heading&&!heading.querySelector('.sketch-flourish'))heading.insertAdjacentHTML('beforeend',mark);
      // Replaying a chapter restarts only our CSS ink reveal, never scene animations.
      page.classList.remove('is-sketch-entering');
      void page.offsetWidth;
      page.classList.add('is-sketch-entering');
    }
  };
})();
