/* Close the story with the buyer's choice. Each trial is calculated on a copy of the same survivors. */
(() => {
  'use strict';
  const T = (en, zh) => window.TradeI18n?.language === 'zh' ? zh : en;
  let current = null;
  const handmadeCard = '<g class="ending-card" transform="translate(314 136) rotate(5)"><path d="M2 3L48 0L53 67L5 71Z" fill="#fff9ed" stroke="#333" stroke-width="2.8" stroke-linejoin="round"/><path d="M2 3L-3 9L1 73L5 71M8 8L44 5" fill="none" stroke="#333" stroke-width="1.5" stroke-linecap="round"/><path d="M26 25C16 14 8 26 17 34L28 43L38 31C45 21 33 16 26 25Z" fill="#df7866" stroke="#333" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 53Q28 50 39 52M20 59L35 58" fill="none" stroke="#b89878" stroke-width="1.7" stroke-linecap="round"/></g>';
  function shopWithCard() {
    const stand = '<g class="ending-card-stand"><path d="M302 211Q338 207 382 211L379 223L306 224Z" fill="#fff" stroke="#333" stroke-width="2.3" stroke-linejoin="round"/><path d="M313 225L311 251M370 224L373 250" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round"/></g>';
    return window.GiftStory.cover().replace('<g class="gift-display">', stand + handmadeCard + '<g class="gift-display">');
  }

  function destroy() {
    if (!current) return;
    const scene = current;
    current = null;
    scene.destroyed = true;
    scene.resolveChase?.();
    scene.roaming.destroy();
    if(scene.frame)window.cancelAnimationFrame(scene.frame);
    scene.animations.forEach(animation => animation.cancel());
    scene.animations.clear();
    scene.observer?.disconnect();
    document.removeEventListener('visibilitychange', scene.sync);
    window.removeEventListener('blur', scene.blur);
    window.removeEventListener('focus', scene.focus);
    window.removeEventListener('resize', scene.resize);
    scene.preference.removeEventListener('change', scene.motionChange);
    scene.root.replaceChildren();
    scene.root.classList.remove('ending-choice-root');
    if (scene.previousAriaHidden !== null) scene.root.setAttribute('aria-hidden',scene.previousAriaHidden);
    delete scene.page.dataset.endingState;
    delete scene.page.dataset.endingPaused;
  }

  function mount({root, population, completed = false, previousOutcome = null, onRetry, onChoose, onComplete} = {}) {
    destroy();
    if (!root) return null;
    const count = Math.max(0, Math.floor(Number(completed && previousOutcome ? previousOutcome.remaining : population) || 0));
    const page = root.closest('.ending') || root;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const previousAriaHidden = root.getAttribute('aria-hidden');
    root.classList.add('ending-choice-root');
    // The parent used to mark this whole node decorative. The action inside it is interactive.
    root.removeAttribute('aria-hidden');
    root.innerHTML = `<div class="ending-choice-shopping" aria-hidden="true">${shopWithCard()}</div>
      <div class="ending-freedom" aria-hidden="true">${Array.from({length:count}, () => `<span class="trade-life-cell"><span class="trade-life-figure">${window.PolyArt.character('life')}</span></span>`).join('')}</div>
      <div class="gift-fork">
        <button class="next-button ending-choice-action card-option" type="button">${T('Handmade card','手工贺卡')}</button>
        <button class="next-button ending-choice-action product-option" type="button">${T('Wildlife souvenir','野生动物制品')}</button>
      </div>
      <div class="choice-account" hidden><p role="status"></p><button type="button" class="plain-button choose-again">${T('Choose again','重新选择')}</button></div>
      <span class="sr-only ending-choice-status" role="status" aria-live="polite" aria-atomic="true"></span>`;
    const field = root.querySelector('.ending-freedom');
    const button = root.querySelector('.ending-choice-action');
    const fork=root.querySelector('.gift-fork'), product=root.querySelector('.product-option');
    const account=root.querySelector('.choice-account'), again=root.querySelector('.choose-again');
    const R=window.TradeRules,Art=window.PolyArt;
    product.disabled=!count;
    const shopping = root.querySelector('.ending-choice-shopping');
    const buyer = shopping.querySelector('.gift-buyer');
    const coin = shopping.querySelector('.gift-choice-coin');
    const display = shopping.querySelector('.gift-display');
    const card = shopping.querySelector('.ending-card');
    const status = root.querySelector('.ending-choice-status');
    const roaming = new window.FreeLifeMotion(field, Array.from(field.querySelectorAll('.trade-life-cell')));
    const scene = current = {root,page,roaming,preference,previousAriaHidden,animations:new Set(),destroyed:false,paused:false,blurred:false,chosen:false};
    const alive = () => current === scene && !scene.destroyed;
    scene.sync = () => {
      if (!alive()) return;
      const paused = scene.paused || scene.blurred || document.hidden;
      page.dataset.endingPaused = String(Boolean(paused));
      scene.roaming.setPaused(paused);
      scene.animations.forEach(animation => {
        if (animation.playState === 'finished' || animation.playState === 'idle') return;
        if (paused) animation.pause(); else animation.play();
      });
    };
    scene.blur = () => { scene.blurred = true; scene.sync(); };
    scene.focus = () => { scene.blurred = false; scene.sync(); };
    scene.resize = () => { if (alive()) scene.roaming.resize(); };
    scene.motionChange = () => {
      if (preference.matches) scene.animations.forEach(animation => animation.finish());
      scene.sync();
    };
    async function animate(node, frames, duration, easing = 'ease-in-out') {
      if (!alive()) return false;
      if (!node) return true;
      if (preference.matches || typeof node.animate !== 'function') {
        Object.assign(node.style, frames.at(-1));
        return alive();
      }
      const animation = node.animate(frames, {duration,easing,fill:'forwards'});
      scene.animations.add(animation);
      scene.sync();
      try { await animation.finished; } catch { return false; }
      if (!alive()) return false;
      Object.assign(node.style, frames.at(-1));
      scene.animations.delete(animation);
      animation.cancel();
      return true;
    }
    const cells=Array.from(field.querySelectorAll('.trade-life-cell'));
    const subject=(cls,html)=>{
      const el=document.createElement('span');el.className='final-actor '+cls;el.innerHTML=html;root.append(el);return el;
    };
    const mark=(x,y)=>'translate('+x+'px,'+y+'px) translate(-50%,-50%)';
    const point=node=>{
      const a=node.getBoundingClientRect(),b=root.getBoundingClientRect();
      return [a.left-b.left+a.width/2,a.top-b.top+a.height/2];
    };
    const travel=(node,from,to,ms)=>animate(node,[{transform:mark(...from)},{transform:mark(...to)}],ms);
    async function finishTrial(result,wildlife) {
      if(!alive())return;
      shopping.hidden=true;
      const survivors=cells.filter(el=>!el.hidden);
      for(let i=0;i<result.born&&alive();i++){
        const child=document.createElement('span');
        child.className='trade-life-cell new-child';
        child.innerHTML='<span class="trade-life-figure">'+Art.character('life')+'</span>';
        field.append(child);survivors.push(child);
        const last=scene.roaming, saved=last.snapshot();
        last.destroy();scene.roaming=new window.FreeLifeMotion(field,survivors);
        scene.roaming.setActive(true);
        if(saved)scene.roaming.restore([...saved.filter((_,k)=>i||!wildlife||k!==scene.caught),saved[0]]);
        scene.roaming.spawnNear(survivors.length-1,0);
        scene.sync();
        if(!await animate(child.firstElementChild,[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'scale(1.15)'},{opacity:1,transform:'scale(.8)'}],540))return;
      }
      if(!alive())return;
      page.dataset.endingState='complete';
      const summary=T('Population after 12 rounds. Started with '+result.start+', ended with '+result.remaining+'.', '12 轮后，野外从 '+result.start+' 个生命变为 '+result.remaining+' 个。');
      account.querySelector('p').textContent=T('12 rounds · '+result.start+' start · '+result.captured+' caught · '+result.born+' born · '+result.remaining+' left','12 轮 · 起初 '+result.start+' · 捕获 '+result.captured+' · 新生 '+result.born+' · 现有 '+result.remaining);
      status.textContent=summary;account.hidden=false;
      onComplete?.({...result,wildlife});
    }
    async function buyProduct(){
      if(!alive()||scene.chosen||!count)return;
      scene.chosen=true;page.dataset.endingState='choosing';fork.hidden=true;
      onChoose?.();if(!alive())return;
      const result=R.giftTrial(count,true);
      status.textContent=T('The payment attracts a poacher.','付款吸引了一位偷猎者。');
      const bowl=subject('last-market',window.GiftStory.market()+'<b>'+result.paid+'</b>');
      const money=subject('last-coin',Art.coin()),home=point(coin),market=point(bowl);
      coin.style.animation='none';coin.style.opacity=0;
      if(!await travel(money,home,market,680))return;
      money.hidden=true;bowl.classList.add('funded');
      const poacher=subject('last-poacher',Art.character('seller','neutral'));
      const entry=[root.clientWidth+38,market[1]],stop=[market[0]+66,market[1]];
      if(!await travel(poacher,entry,stop,740))return;
      if(!await animate(poacher,[{opacity:1},{opacity:1}],400))return;
      const hoop=subject('last-net',Art.net());
      const target=cells.reduce((a,b)=>Math.abs(point(b)[0]-market[0])<Math.abs(point(a)[0]-market[0])?b:a);
      scene.caught=cells.indexOf(target);
      let dest,hand;
      // Read the animal's current centre every frame, including the contact frame.
      await new Promise(resolve=>{
        let prev=0,time=0;
        scene.resolveChase=resolve;
        function chase(now){
          if(!alive())return resolve();
          if(!scene.paused&&!scene.blurred&&!document.hidden)time+=prev?Math.min(now-prev,50):0;
          prev=now;
          const t=preference.matches?1:Math.min(1,time/1130),[x,y]=point(target);
          hand=[stop[0]+(x+40-stop[0])*t,stop[1]+(y-stop[1])*t];
          poacher.style.transform=mark(...hand);
          dest=[hand[0]-40,hand[1]];
          hoop.style.transform=mark(...dest);
          const rect=field.getBoundingClientRect(),base=root.getBoundingClientRect();
          scene.roaming.setThreat({x:hand[0]-rect.left+base.left,y:hand[1]-rect.top+base.top,target:scene.caught});
          if(t<1)scene.frame=window.requestAnimationFrame(chase);
          else{scene.roaming.hold(scene.caught);scene.frame=null;scene.resolveChase=null;resolve();}
        }
        if(preference.matches)chase(0);else scene.frame=window.requestAnimationFrame(chase);
      });
      if(!alive()||!await animate(hoop,[{opacity:1},{opacity:1}],360))return;
      target.hidden=true;hoop.hidden=true;scene.roaming.clearThreat();
      const parcel=subject('last-parcel',Art.token());
      await Promise.all([travel(poacher,hand,stop,770),travel(parcel,dest,market,770)]);
      if(!alive())return;
      bowl.querySelector('b').textContent=String(result.market);
      money.hidden=false;money.innerHTML=Art.coin();
      if(!await travel(money,market,stop,430))return;
      poacher.innerHTML=Art.character('seller','happy');
      display.querySelector('.gift-on-display').style.opacity=0;
      await Promise.all([travel(parcel,market,home,560),travel(poacher,stop,entry,850),travel(money,stop,entry,850)]);
      if(!alive())return;
      await Promise.all([shopping,bowl,parcel].map(node=>animate(node,[{opacity:1},{opacity:0}],330)));
      if(!alive())return;
      [poacher,money,bowl,hoop,parcel].forEach(el=>el.remove());
      await finishTrial(result,true);
    }
    async function choose() {
      if (!alive() || scene.chosen) return;
      scene.chosen = true;
      page.dataset.endingState = 'choosing';
      button.disabled = true;product.disabled=true;fork.hidden=true;
      onChoose?.();
      if (!alive()) return;
      status.textContent = T('She puts her money away and chooses a handmade card.','她收起了钱，选择一张手工贺卡。');
      buyer.style.animation = 'none';
      coin.style.animation = 'none';
      const spark = shopping.querySelector('.gift-spark');
      if (spark) { spark.style.animation = 'none'; spark.style.opacity = '0'; }
      display.querySelector('.gift-on-display').style.animation = 'none';
      // The original wildlife product stays on display. The buyer chooses the paper card.
      const leaving=subject('last-poacher',Art.character('seller','neutral'));
      travel(leaving,[root.clientWidth*.82,root.clientHeight*.5],[root.clientWidth+55,root.clientHeight*.48],900).then(()=>leaving.remove());
      const stored = await Promise.all([
        animate(button, [{opacity:1},{opacity:0}], 180),
        animate(coin, [
          {transform:'translate(0,0) scale(1)',opacity:1},
          {transform:'translate(-91px,14px) scale(.6)',opacity:1,offset:.7},
          {transform:'translate(-102px,19px) scale(.15)',opacity:0}
        ], 650)
      ]);
      if (!alive() || stored.some(value => !value)) return;
      button.hidden = true;
      shopping.classList.add('is-walking-to-card');
      if (!await animate(buyer, [
        {transform:'translate(0,0) rotate(0deg)'},
        {transform:'translate(31px,-3px) rotate(3deg)',offset:.5},
        {transform:'translate(62px,0) rotate(0deg)'}
      ], 600)) return;
      shopping.classList.remove('is-walking-to-card');
      if (!await animate(card, [
        {transform:'translate(314px,136px) rotate(5deg)'},
        {transform:'translate(318px,118px) rotate(-8deg)',offset:.55},
        {transform:'translate(310.2px,124.6px) rotate(0deg)'}
      ], 500)) return;
      if (!alive()) return;
      // Reparent the same card into her hand at its current screen position.
      // It then follows the buyer naturally, with no replacement or new wildlife.
      buyer.appendChild(card);
      card.removeAttribute('transform');
      card.style.transform = 'translate(104px,28px) scale(.83)';
      card.classList.add('is-held');
      status.textContent = T('She picks up the handmade card. The wildlife product stays on display.','她拿起手工贺卡，野生动物制品留在橱窗中。');
      shopping.classList.add('is-leaving-shop');
      if (!await animate(buyer, [
        {transform:'translate(62px,0) rotate(0deg)',opacity:1},
        {transform:'translate(-30px,-3px) rotate(-4deg)',opacity:1,offset:.45},
        {transform:'translate(-235px,3px) rotate(0deg)',opacity:0}
      ], 1150, 'ease-in')) return;
      if (!await animate(shopping, [{opacity:1},{opacity:0}], 400)) return;
      if (!alive()) return;
      await finishTrial(R.giftTrial(count,false),false);
    }
    button.addEventListener('click', choose);
    product.addEventListener('click',buyProduct);
    again.addEventListener('click',()=>{if(alive())onRetry?.();});
    document.addEventListener('visibilitychange', scene.sync);
    window.addEventListener('blur', scene.blur);
    window.addEventListener('focus', scene.focus);
    window.addEventListener('resize', scene.resize);
    preference.addEventListener('change', scene.motionChange);
    if (typeof ResizeObserver === 'function') {
      scene.observer = new ResizeObserver(scene.resize);
      scene.observer.observe(field);
    }
    page.dataset.endingState = completed ? 'complete' : 'ready';
    if (completed) {
      fork.hidden=true;account.hidden=false;account.querySelector('p').textContent=previousOutcome ? T('12 rounds · '+previousOutcome.start+' start · '+previousOutcome.captured+' caught · '+previousOutcome.born+' born · '+previousOutcome.remaining+' left','12 轮 · 起初 '+previousOutcome.start+' · 捕获 '+previousOutcome.captured+' · 新生 '+previousOutcome.born+' · 现有 '+previousOutcome.remaining) : T('Try a different gift from the same starting point.','从原来的起点再选一次。');
      scene.chosen = true;
      button.hidden = true;
      button.disabled = true;
      shopping.hidden = true;
      status.textContent = T('The story is complete. The wild remains as you left it.','故事已结束，野外仍保留着你离开时的生命。');
    }
    roaming.setActive(true);
    scene.sync();
    return {choose, focus:() => button.focus({preventScroll:true}), destroy};
  }

  function setPaused(value) {
    if (!current) return;
    current.paused = Boolean(value);
    current.sync();
  }
  window.EndingChoice = Object.freeze({mount,destroy,setPaused});
})();
