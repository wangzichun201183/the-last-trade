/* Close the story with the buyer's choice. This scene never changes the model. */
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
    scene.roaming.destroy();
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

  function mount({root, population, completed = false, onChoose, onComplete} = {}) {
    destroy();
    if (!root) return null;
    const count = Math.max(0, Math.floor(Number(population) || 0));
    const page = root.closest('.ending') || root;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const previousAriaHidden = root.getAttribute('aria-hidden');
    root.classList.add('ending-choice-root');
    // The parent used to mark this whole node decorative. The action inside it is interactive.
    root.removeAttribute('aria-hidden');
    root.innerHTML = `<div class="ending-choice-shopping" aria-hidden="true">${shopWithCard()}</div>
      <div class="ending-freedom" aria-hidden="true">${Array.from({length:count}, () => `<span class="trade-life-cell"><span class="trade-life-figure">${window.PolyArt.character('life')}</span></span>`).join('')}</div>
      <button class="next-button ending-choice-action" type="button">${T('Choose a handmade card','选一张手工贺卡')}</button>
      <span class="sr-only ending-choice-status" role="status" aria-live="polite" aria-atomic="true"></span>`;
    const field = root.querySelector('.ending-freedom');
    const button = root.querySelector('.ending-choice-action');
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
      roaming.setPaused(paused);
      scene.animations.forEach(animation => {
        if (animation.playState === 'finished' || animation.playState === 'idle') return;
        if (paused) animation.pause(); else animation.play();
      });
    };
    scene.blur = () => { scene.blurred = true; scene.sync(); };
    scene.focus = () => { scene.blurred = false; scene.sync(); };
    scene.resize = () => { if (alive()) roaming.resize(); };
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
    async function choose() {
      if (!alive() || scene.chosen) return;
      scene.chosen = true;
      page.dataset.endingState = 'choosing';
      button.disabled = true;
      onChoose?.();
      if (!alive()) return;
      status.textContent = T('She puts her money away and chooses a handmade card.','她收起了钱，选择一张手工贺卡。');
      buyer.style.animation = 'none';
      coin.style.animation = 'none';
      const spark = shopping.querySelector('.gift-spark');
      if (spark) { spark.style.animation = 'none'; spark.style.opacity = '0'; }
      display.querySelector('.gift-on-display').style.animation = 'none';
      // The original wildlife product stays on display. The buyer chooses the paper card.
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
      page.dataset.endingState = 'complete';
      shopping.hidden = true;
      status.textContent = count ? T(`She leaves with the handmade card. ${count} ${count===1?'life remains':'lives remain'} free in the wild.`,`她带着手工贺卡离开，野外的 ${count} 个生命仍自由生活。`) : T('She leaves with the handmade card. The lives already lost cannot be brought back.','她带着手工贺卡离开。已经失去的生命无法复原。');
      onComplete?.();
    }
    button.addEventListener('click', choose);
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
