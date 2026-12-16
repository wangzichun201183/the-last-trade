(function(){
  'use strict';
  const T=(en,zh)=>window.TradeI18n?.language==='zh'?zh:en;
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const R=window.TradeRules,Art=window.PolyArt;
  const routes=['start','trade','rules','small','price','guard','pressure','demand','timing','lab','refuse','recovery','evidence','choice'];
  const pages=$$('.page'),guided=['small','price','guard','pressure','demand','timing'];
  const isComparison=key=>key==='price'||key==='guard';
  const COMPARISON_ROUNDS=6, PRESSURE_ROUNDS=120, STOP_CHECKPOINT=24, STOP_ROUNDS=40;
  const comparisonSteps=rounds=>[...Array.from({length:rounds},()=>({type:'wave'})),{type:'compare'}];
  const hasLiveControls=key=>key==='small'||key==='lab'||isComparison(key);
  let state=R.initialState(),visualState=state,pageIndex=0,price=100,regulation=0,busy=false;
  let smallSettings={price:100,regulation:0};
  let autoTimer=null,autoEpoch=0,transitioning=true,navigationPending=false,paused=false,suspended=false,turn=0,queuedPage=null,guide=null,pressureOrigin=null,quietTarget=null;
  const route=()=>routes[pageIndex],activePage=()=>pages[pageIndex];
  const copy=s=>({...s,received:[...s.received],refused:[...s.refused]});
  let narrationCue=null,instantResult=false,conclusionSerial=0,refusalConclusion=null,tradeConclusionRead=false,refusalFromPressure=false,labStarted=false;
  let endingCompleted=false,endingOutcome=null,endingPopulation=null,stopCheckpoint=null,stopTrial=null,pressureOutcome=null;
  const narrationSeen=new Map();
  // Keep the real range input: the ink, arrows and value are visual affordances,
  // never an extra hit target or a second copy of the current value.
  const sliderGroups=$$('[data-parameter]').map(input=>{
    const group=input.closest('.control-group'),value=$('[data-parameter-value]',group);
    const previewHint=document.createElement('span');previewHint.className='slider-preview-hint sr-only';previewHint.id=input.id+'-preview-hint';previewHint.textContent=T('Preview · Run to see the hunt','预览 · 点击运行开始模拟');previewHint.hidden=true;$('.control-label',group).appendChild(previewHint);
    const rail=document.createElement('div');rail.className='slider-rail';group.appendChild(rail);
    const ink=document.createElement('span');ink.className='slider-fill';ink.setAttribute('aria-hidden','true');rail.appendChild(ink);
    rail.appendChild(input);value.classList.add('slider-value');rail.appendChild(value);
    const cue=document.createElement('span');cue.className='slider-drag-cue';cue.setAttribute('aria-hidden','true');
    cue.innerHTML='<svg viewBox="0 0 112 28" fill="none"><g class="drag-left"><path d="M29 15Q20 12 8 15M15 7L6 15L15 22"/></g><g class="drag-right"><path d="M83 14Q94 17 104 13M97 6L106 13L98 22"/></g></svg>';
    rail.appendChild(cue);
    const touch=()=>{
      group.dataset.sliderTouched='true';
      if(narrationCue?.aim==='slider')clearNarration();
    };
    input.addEventListener('pointerdown',()=>{if(!input.disabled){if(guide?.comparison)guide.keyboardPreview=false;touch();group.dataset.sliderDragging='true';}});
    input.addEventListener('input',touch);
    input.addEventListener('keydown',event=>{
      if(input.disabled)return;
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){if(guide?.comparison)guide.keyboardPreview=true;touch();}
      if(event.key==='Enter'&&guide?.comparison){event.preventDefault();updateParameter(event,true);}
    });
    return {input,group,previewHint};
  });
  const releaseSliders=()=>sliderGroups.forEach(({group})=>delete group.dataset.sliderDragging);
  window.addEventListener('pointerup',releaseSliders);window.addEventListener('pointercancel',releaseSliders);window.addEventListener('blur',releaseSliders);
  for(const key of ['price','guard']){
    const page=pages[routes.indexOf(key)];
    $('[data-control-note]',page).id=key+'-instruction';
    const actions=document.createElement('div');actions.className='experiment-actions';
    const run=document.createElement('button');run.type='button';run.className='plain-button experiment-run';run.dataset.runExperiment='';
    run.addEventListener('click',()=>{
      if(transitioning||navigationPending)return;
      if(guide?.done&&!guide.preview){
        clearNarration();guide.conclusion=null;prepareSecond();resetSliderGuidance();controls();stats();
        $('[data-parameter]',page).focus({preventScroll:true});return;
      }
      updateParameter({target:$('[data-parameter]',page)},true);
    });
    const status=document.createElement('p');status.className='experiment-state sr-only';status.setAttribute('role','status');status.setAttribute('aria-live','polite');actions.appendChild(status);actions.appendChild(run);$('.controls',page).after(actions);
    const review=document.createElement('button');review.type='button';review.className='plain-button comparison-review';review.hidden=true;review.setAttribute('aria-controls',key+'-instruction');review.setAttribute('aria-expanded','false');
    review.addEventListener('click',()=>{
      if(transitioning||navigationPending||!guide?.done||guide.preview||!guide.conclusion?.read)return;
      if(guide.reviewing){clearNarration();stats();review.focus({preventScroll:true});return;}
      const current=guide;current.reviewing=true;
      narrate($('[data-control-note]',page),current.conclusion.text,'result',{...current.conclusion,id:'review-'+(++conclusionSerial),manual:true,onDismiss:()=>{current.reviewing=false;}});
      stats();
    });
    $('.page-navigation',page).appendChild(review);
  }
  const refusalPage=pages[routes.indexOf('refuse')],refusalReview=document.createElement('button');
  $('[data-refusal-caption]',refusalPage).id='refusal-instruction';
  refusalReview.type='button';refusalReview.className='plain-button comparison-review';refusalReview.hidden=true;
  refusalReview.setAttribute('aria-controls','refusal-instruction');refusalReview.setAttribute('aria-expanded','false');
  refusalReview.addEventListener('click',()=>{
    if(transitioning||navigationPending||!refusalConclusion?.read||stopTrial?.rounds<STOP_ROUNDS)return;
    if(stopTrial.reviewing){clearNarration();stats();refusalReview.focus({preventScroll:true});return;}
    const current=stopTrial;current.reviewing=true;
    narrate($('[data-refusal-caption]',refusalPage),refusalConclusion.text,'result',{...refusalConclusion,id:'refusal-review-'+(++conclusionSerial),manual:true,onDismiss:()=>{current.reviewing=false;}});
    stats();
  });
  $('.page-navigation',refusalPage).appendChild(refusalReview);
  function syncSliderGuidance(){
    sliderGroups.forEach(({input,group,previewHint})=>{
      const minimum=Number(input.getAttribute('min')),maximum=Number(input.getAttribute('max'));
      const fraction=(Number(input.value)-minimum)/(maximum-minimum);
      group.style.setProperty('--slider-position',`calc(${fraction*100}% + ${19-38*fraction}px)`);
      group.style.setProperty('--slider-fill',`calc((100% - 38px) * ${fraction})`);
      const width=input.getBoundingClientRect().width,position=19+(width-38)*fraction;
      group.dataset.sliderEdge=position<58?'start':position>width-58?'end':'middle';
      group.dataset.sliderReady=String(group.closest('.page')===activePage()&&!input.disabled&&(guide?.comparison&&!guide.done&&(!guide.started||guide.awaitingSecond)&&!guide.preview||route()==='lab'&&!labStarted));
      previewHint.hidden=!(group.closest('.page')===activePage()&&guide?.comparison&&guide.preview);
      previewHint.textContent=guide?.keyboardPreview?T('Preview · Enter to see the hunt','预览 · 按回车开始模拟'):T('Preview · Run to see the hunt','预览 · 点击运行开始模拟');
    });
  }
  function resetSliderGuidance(){sliderGroups.forEach(({group})=>{delete group.dataset.sliderTouched;delete group.dataset.sliderDragging;});}
  window.addEventListener('resize',syncSliderGuidance);
  // Measure the real controls after layout. A curved ink stroke connects the
  // sentence to the handle even when a track reflows or starts at either end.
  const inkLayer=document.createElement('div');
  inkLayer.className='instruction-ink';inkLayer.setAttribute('aria-hidden','true');
  document.body.appendChild(inkLayer);
  let inkFrame=null;
  function placeInk(){
    inkFrame=null;
    const cue=narrationCue;
    if(!cue?.aim||!cue.node.isConnected||cue.node.dataset.narrationState!=='visible')return;
    const page=activePage(),text=$('.narration-headline',cue.node)?.getBoundingClientRect();
    if(!text?.width)return;
    const targets=cue.aim==='slider'?$$('[data-parameter]',page).filter(input=>!input.disabled):[$(cue.aim==='coin'?'.trade-coin':'.experiment-run',page)];
    const width=window.innerWidth,height=window.innerHeight;
    const lines=targets.map((target,i)=>{
      if(!target)return '';
      const rect=target.getBoundingClientRect(),slider=cue.aim==='slider';
      if(!rect.width||!rect.height)return '';
      const fraction=slider?(Number(target.value)-Number(target.min))/(Number(target.max)-Number(target.min)):.5;
      const x=rect.left+(slider?19+(rect.width-38)*fraction:rect.width/2),y=rect.top+rect.height/2;
      if(y<0||y>height)return '';
      const cx=text.left+text.width/2,cy=text.top+text.height/2;
      const coin=cue.aim==='coin';
      const sx=cx+(targets.length>1?(i?1:-1)*text.width*.22:Math.max(-text.width*.25,Math.min(text.width*.25,(x-cx)*.33)));
      const sy=coin||y<cy?text.top-9:text.bottom+10;
      const distance=Math.hypot(x-sx,y-sy),r=slider?31:coin?Math.min(25,rect.height/2+2):rect.height/2+9;
      if(distance<r+12)return '';
      const bend=Math.min(86,distance*.31);
      const mx=coin?x:(sx+x)/2+(x<cx?-1:1)*bend,my=coin?Math.max(10,Math.min(y,sy)-Math.max(63,bend*1.6)):(sy+y)/2;
      const len=Math.hypot(x-mx,y-my),dx=(x-mx)/len,dy=(y-my)/len;
      const tx=x-r*dx,ty=y-r*dy,angle=Math.atan2(dy,dx)*180/Math.PI;
      const color=target.dataset.parameter==='regulation'?'#28739e':'#ab7313';
      const path=coin?`M${sx} ${sy} C${sx+12} ${my} ${mx} ${my} ${tx} ${ty}`:`M${sx} ${sy} Q${mx} ${my} ${tx} ${ty}`;
      return `<g stroke="${color}" fill="none"><path class="ink-tail" pathLength="1" d="${path}"/><path class="ink-tip" transform="translate(${tx} ${ty}) rotate(${angle})" d="M-15 -10 Q-9 -4 0 0 Q-8 3 -16 10"/></g>`;
    }).join('');
    inkLayer.innerHTML=`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${lines}</svg>`;
    inkLayer.classList.add('is-pointing');
  }
  function queueInk(){
    if(narrationCue?.aim&&inkFrame===null&&typeof window.requestAnimationFrame==='function')inkFrame=window.requestAnimationFrame(placeInk);
  }
  window.addEventListener('scroll',queueInk,{passive:true});
  window.addEventListener('resize',queueInk);
  document.fonts?.ready.then(queueInk);
  // Keep narration outside the scene: pausing the actors must not pause its fade.
  $$('.narrator-line').forEach(node=>{
    const board=$('.board-shell',node.closest('.page'));
    if(board){
      const center=document.createElement('div');center.className='narration-center';
      center.appendChild(node);center.appendChild($('.page-navigation',board.closest('.page')));board.appendChild(center);
      node.classList.add('scene-narration');node.dataset.narrationState='hidden';
    }
  });
  function clearNarration(reset=false){
    const cue=narrationCue;narrationCue=null;
    if(cue){
      cue.advance?.remove();
      delete cue.page.dataset.reading;
      delete cue.page.dataset.leadIn;
      inkLayer.classList.remove('is-pointing');
      inkLayer.innerHTML='';
    }
    if(cue){window.clearTimeout(cue.timer);cue.node.dataset.narrationState='hidden';if(cue.extinctionPage)cue.extinctionPage.dataset.extinctionPhase='ended';cue.scene?.setPaused(false,'narration');cue.onDismiss?.();}
    if(reset){narrationSeen.clear();pages.forEach(page=>{delete page.dataset.extinctionPhase;delete page.dataset.extinctionPaused;});}
  }
  function startNarrationTimer(cue){
    const held=document.hidden||suspended||(cue.pauseWithScene&&paused);
    if(cue.extinctionPage)cue.extinctionPage.dataset.extinctionPaused=String(Boolean(held));
    if(narrationCue!==cue||cue.timer!==null||cue.manual||held||navigationPending||transitioning)return;
    cue.started=performance.now();
    cue.timer=window.setTimeout(()=>{
      cue.timer=null;if(narrationCue!==cue)return;
      if(cue.extinctionPage&&cue.node.dataset.narrationState==='empty'){
        cue.node.dataset.narrationState='entering';cue.extinctionPage.dataset.extinctionPhase='entering';cue.remaining=900;startNarrationTimer(cue);
      }else if(cue.extinctionPage&&cue.node.dataset.narrationState==='entering'){
        cue.node.dataset.narrationState='visible';cue.extinctionPage.dataset.extinctionPhase='visible';cue.remaining=6000;startNarrationTimer(cue);
      }else if(cue.node.dataset.narrationState==='visible'){
        cue.node.dataset.narrationState='leaving';inkLayer.classList.remove('is-pointing');cue.remaining=360;startNarrationTimer(cue);
      }else{
        const returnFocus=document.activeElement===cue.node||document.activeElement===cue.advance;
        clearNarration();cue.onComplete?.();stats();scheduleAuto(180);
        if(returnFocus){const next=$('.next-button',activePage()),target=narrationCue?.advance||((next&&!next.hidden)?next:null)||$(`[data-parameter="${activePage().dataset.nextAction}"]`,activePage());target?.focus({preventScroll:true});}
      }
    },cue.remaining);
  }
  function syncNarrationTimer(){
    const cue=narrationCue;if(!cue)return;
    const held=document.hidden||suspended||(cue.pauseWithScene&&paused);
    if(cue.extinctionPage)cue.extinctionPage.dataset.extinctionPaused=String(Boolean(held));
    if(held){
      if(cue.timer!==null){window.clearTimeout(cue.timer);cue.timer=null;cue.remaining=Math.max(0,cue.remaining-(performance.now()-cue.started));}
    }else startNarrationTimer(cue);
  }
  function narrate(node,text,kind='action',options={}){
    if(!node)return;
    if(instantResult&&kind==='beat')kind='action';
    if(transitioning||navigationPending)return;
    const signature=kind+':'+(options.id??'')+':'+text;
    const seen=narrationSeen.get(node)||new Set();
    if(narrationCue?.node===node&&narrationCue.signature===signature)return;
    if(seen.has(signature))return;
    seen.add(signature);narrationSeen.set(node,seen);clearNarration();
    node.textContent='';
    const line=(className,value,parent=node)=>{const span=document.createElement('span');span.className=className;span.textContent=value;parent.appendChild(span);return span;};
    if(text&&options.lead)line('narration-headline',text);
    if(options.detail)line('narration-detail',options.detail);
    if(options.timeline){
      const timeline=line('narration-timeline','');
      line('timeline-start',options.timeline.start,timeline);
      line('timeline-duration',options.timeline.duration,timeline);
      line('timeline-end',options.timeline.end,timeline);
    }
    if(options.values){
      const values=line('narration-values','');
      options.values.forEach(value=>{const item=line('narration-value','',values);line('narration-label',value.label,item);const number=document.createElement('strong');number.textContent=value.count;item.appendChild(number);if(value.detail)line('narration-condition',value.detail,item);});
    }
    if(text&&!options.lead)line('narration-headline',text);
    node.dataset.narrationKind=kind;node.dataset.narrationState=kind==='extinction'?'empty':'visible';
    const readingLength=Array.from(text+(options.detail||'')+(options.timeline?Object.values(options.timeline).join(''):'')+(options.values||[]).map(value=>value.label+value.count+(value.detail||'')).join('')).length;
    // Allow time to find the central message before reading it; comparisons need longer.
    const detailed=Boolean(options.detail)||options.values?.length>1;
    const readingDuration=Math.min(detailed?12000:9000,Math.max(detailed?9000:6000,readingLength*100));
    const cue=narrationCue={node,signature,manual:Boolean(options.manual),scene:scenes[route()],extinctionPage:kind==='extinction'?activePage():null,blocked:kind==='beat'||kind==='result'||kind==='extinction',pauseWithScene:kind==='extinction',onComplete:options.onComplete,onDismiss:options.onDismiss,timer:null,remaining:kind==='extinction'?650:(options.duration??readingDuration),started:0};
    cue.page=activePage();cue.aim=options.aim;
    // Keep introductions in place until the reader is ready. If the scene
    // already has an action, use it instead of adding a second Next button.
    const instruction=options.aim==='slider'||options.aim==='coin';
    if(!options.manual&&(kind==='beat'||instruction||
      (kind==='result'&&['trade','price','guard','pressure'].includes(route())))){
      const advance=document.createElement('button');
      advance.type='button';advance.className='start-button narration-advance';
      advance.textContent=instruction?T('Got it','明白了'):route()==='pressure'&&options.startTest?T('Start test','开始测试')
        :route()==='choice'?T('Finish','完成'):T('Next','下一步');
      cue.advance=advance;cue.manual=true;
      advance.addEventListener('click',()=>{
        if(narrationCue!==cue||transitioning||navigationPending||advance.disabled)return;
        advance.disabled=true;cue.manual=false;node.dataset.narrationState='leaving';
        inkLayer.classList.remove('is-pointing');
        cue.remaining=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:360;
        startNarrationTimer(cue);
      });
      node.appendChild(advance);
    }
    cue.page.dataset.reading=options.aim||kind;
    if(kind==='result'&&text&&(!options.manual||!options.id))cue.page.dataset.leadIn='true';
    if(cue.aim)queueInk();
    if(cue.extinctionPage)cue.extinctionPage.dataset.extinctionPhase='empty';
    if(cue.blocked){stopAuto();cue.scene?.setPaused(true,'narration');}
    startNarrationTimer(cue);
  }
  // Walkthroughs introduce the next experiment before its button. Deep links
  // still get the question on entry because they have no preceding scene.
  const questions={price:T('Will a higher offer draw more people into poaching?','买家出价越高，会有更多人去偷猎吗？'),guard:T('At the same price, how many more poachers can stronger enforcement stop?','出价不变，加强监管能多拦下多少偷猎者？'),pressure:T('The highest price draws the most poachers. Can maximum enforcement keep up over time?','出价最高时，来偷猎的人最多。最严的监管能一直守住野外吗？'),refuse:T('What if we stop earlier?','如果更早停止购买呢？')};
  let introduced=null;
  function introduceNext(node){
    const target={trade:'price',price:'guard',guard:'pressure',pressure:'refuse'}[route()];
    if(!target)return;
    const question=target==='guard'&&!guide.results.some(r=>r?.settings.flat().some(v=>v.price>0))
      ?T('How many animals survive without enforcement?','没有监管，野外能留下多少生命？'):questions[target];
    instantResult=false;
    introduced=target;
    narrate(node,question,'result',{id:'next-'+(++conclusionSerial),manual:true});
  }
  function showConclusion(node,conclusion){
    if(conclusion.read)return;
    narrate(node,conclusion.text,'result',{...conclusion,onDismiss:()=>{conclusion.read=true;},onComplete:()=>introduceNext(node)});
  }
  function centerNext(ready){
    const center=$('.narration-center',activePage());
    if(center)center.dataset.nextAction=ready?(narrationCue?.node.dataset.narrationKind==='result'?'result':'continue'):'';
    if(center?.dataset.nextAction==='result'&&activePage().dataset.leadIn){
      const headline=$('.narration-headline',center);
      if(headline?.offsetHeight)center.style.setProperty('--lead-shift',Math.max(0,center.clientHeight/2-headline.offsetHeight/2-20)+'px');
    }
  }
  function metric(selector,value){
    $$(selector,activePage()).forEach(el=>{
      const text=String(value);if(el.textContent===text)return;el.textContent=text;
      const item=el.parentNode;item.classList.remove('is-changing');void item.offsetWidth;item.classList.add('is-changing');
      window.clearTimeout(item.metricTimer);item.metricTimer=window.setTimeout(()=>item.classList.remove('is-changing'),420);
    });
  }
  const canHunt=s=>R.canHunt(s);
  const livesRemaining=count=>T(`${count} ${count===1?'life remains':'lives remain'}`,`留下 ${count} 个生命`);
  const buyersRemaining=count=>T(`${count} ${count===1?'buyer is':'buyers are'} still buying`,`还有 ${count} 位买家在购买`);
  const demandStopped=()=>route()==='refuse'?state.refused.every(Boolean):route()==='lab'&&price===0;
  const canRecover=()=>demandStopped()&&!canHunt(state)&&state.population>=2&&state.population<(quietTarget??R.INITIAL);
  function recoverLife(scene){
    if(!canRecover())return;
    // A short glimpse of recovery, not a reset or an instant replacement of the lost lives.
    quietTarget??=Math.min(R.INITIAL,state.population+(route()==='refuse'?1:3));
    scene.setRecoveryMode(false);
    scene.playWave(turn++,{fund:false,rapid:true});
  }
  // The same three drawings and props appear in the simulation.
  window.TradeLesson?.install();
  const giftView=$('.gift-decision'),meetCast=$('[data-meet-cast]');
  let resetCast;
  if(giftView){
    const context=document.createElement('span');
    context.className='opening-context';
    context.textContent=T('Forty animals live in the wild. How could one gift change their lives?','故事开始时，野外有 40 只动物。一份礼物会改变什么？');
    const cast=$('.story-cast',pages[0]);
    const steps=[context,...$$('figure',cast)];
    const giftLabel=meetCast.textContent;
    cast.setAttribute('aria-live','polite');
    cast.setAttribute('aria-atomic','true');
    cast.appendChild(context);
    let step=0;
    function showCastStep(index){
      step=index;
      steps.forEach((item,i)=>{item.hidden=i!==step;});
      meetCast.textContent=step===steps.length-1?giftLabel:T('Next','下一步');
    }
    resetCast=()=>showCastStep(0);
    const roles=[
      T('She wants to buy a gift.','她想买一份礼物。'),
      T('He catches animals for money.','他靠捕猎动物赚钱。'),
      T('It roams free in the wild.','它在野外自由生活。')
    ];
    $$('.story-cast figcaption',pages[0]).forEach((caption,i)=>{
      const description=document.createElement('span');
      description.className='role-intro';description.textContent=roles[i];
      caption.appendChild(description);
    });
    $('.cover-question',giftView).textContent=T('She finds a souvenir made from a wild animal.','她看中了一件用野生动物制成的纪念品。');
    $('.gift-drawing',giftView).innerHTML=window.GiftStory.cover();
    meetCast.addEventListener('click',()=>{
      if(route()!=='start'||transitioning||!giftView.hidden)return;
      if(step<steps.length-1){showCastStep(step+1);return;}
      pages[0].dataset.gift='true';giftView.hidden=false;
      $('.cover-question',giftView).focus({preventScroll:true});
    });
  }
  $$('[data-cast]').forEach(el=>{
    const role=el.dataset.cast;
    const grass='<svg class="cast-grass" viewBox="0 0 172 45"><path d="M7 34Q10 27 3 21Q15 24 17 34Q16 21 26 13M140 27Q141 19 135 16M149 34Q148 13 160 4M154 34Q160 23 168 24" fill="none" stroke="#529d64" stroke-width="3" stroke-linecap="round"/></svg>';
    el.innerHTML=Art.character(role,role==='seller'?'neutral':'happy')+(role==='buyer'?Art.coin():role==='seller'?Art.net():grass);
  });
  $$('[data-intro-character]').forEach(el=>el.innerHTML=Art.character(el.dataset.introCharacter));
  const figure=kind=>Art.character(kind).replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'');
  $('[data-mechanism-art="buy"]').innerHTML=window.GiftStory.market();
  $('[data-mechanism-art="price"]').innerHTML=`<svg viewBox="0 0 180 130" aria-hidden="true">${[0,49,98].map(x=>`<g transform="translate(${x} 23) scale(.65)">${figure('seller')}</g>`).join('')}</svg>`;
  $('[data-mechanism-art="guard"]').innerHTML='<svg viewBox="0 0 90 90" aria-hidden="true"><path d="M20 72V21M70 72V21" stroke="#5295c4" stroke-width="7" stroke-linecap="round"/><path d="M15 34H75V51H15Z" fill="#eaf4fa" stroke="#5295c4" stroke-width="3"/><path d="M29 36L21 49M48 36L40 49M67 36L59 49" stroke="#5295c4" stroke-width="4"/></svg>';
  $('[data-rule-chain]').innerHTML=`<span>${window.GiftStory.market()}${T('Market','市场')}</span><i aria-hidden="true">·</i><span>${Art.character('seller')}${T('Poaching','偷猎')}</span><i aria-hidden="true">·</i><span><svg viewBox="0 0 120 130" aria-hidden="true"><path d="M60 13L104 46L86 99L33 99L14 46Z" fill="none" stroke="#8ca17f" stroke-width="4" stroke-dasharray="6 6"/></svg>${T('An empty space','留下的空位')}</span>`;
  function stats(){
    syncNarrationTimer();
    scenes[route()]?.setPaused(paused);
    metric('[data-population]',visualState.population);
    $$('[data-completed]').forEach(el=>el.textContent=visualState.completed);
    metric('[data-blocked]',visualState.blocked||0);
    metric('[data-pressure-round]',Math.max(1,turn));
    $$('[data-born]').forEach(el=>{el.textContent=visualState.totalBorn||0;el.parentNode.hidden=!visualState.totalBorn;});
    $('#active-buyers').textContent=state.refused.filter(value=>!value).length;
    $('.first-trade .page-navigation').hidden=busy||state.completed<1;
    const chain=$('[data-rule-chain]');if(chain)chain.hidden=busy||state.completed<1;
    const refusalNav=$('.refusal-page .page-navigation');refusalNav.hidden=false;
    const marketQuiet=state.refused.every(Boolean)&&!canHunt(state);
    const recoveryDone=route()==='refuse'&&stopTrial?stopTrial.started&&stopTrial.rounds>=STOP_ROUNDS:marketQuiet&&!canRecover();
    $('.next-button',refusalNav).hidden=busy||!recoveryDone;
    $('[data-skip]',refusalNav).hidden=!busy&&recoveryDone;
    if(route()==='refuse'&&stopTrial){
      const ready=!stopTrial.started;
      const next=$('.next-button',refusalNav);
      next.hidden=busy||(!ready&&!recoveryDone);
      next.dataset.label=ready?T('Stop new purchases','现在停止购买'):endingCompleted?T('Back to ending','回到结尾'):T('See the evidence','看看真实记录');
      $('[data-skip]',refusalNav).hidden=ready||recoveryDone;
      if(recoveryDone&&!busy){
        refusalConclusion??={id:++conclusionSerial,read:false,lead:true,
          text:T('Stopping earlier left more lives in the wild.','及时停止购买，留下了更多生命。'),
          detail:pressureOutcome?.population===0?T(`With continued buying, the last animal was lost in round ${pressureOutcome.turn}.`,`持续购买到第 ${pressureOutcome.turn} 轮，最后一个生命才消失。`):T('Enforcement stays at 500.','监管保持在 500。'),
          timeline:{start:T('Round 25','第 25 轮'),duration:T('40 rounds each','各运行 40 轮'),end:T('End of round 64','第 64 轮结束')},
          values:[{label:T('Buying continues','继续购买'),count:stopTrial.continued.population},{label:T('Buying stops','及时停止购买'),count:state.population}]};
        if(!refusalConclusion.read)showConclusion($('[data-refusal-caption]'),refusalConclusion);
        $('.next-button',refusalNav).hidden=false;
      }
      refusalReview.hidden=!(recoveryDone&&!busy&&refusalConclusion?.read);
      refusalReview.textContent=stopTrial.reviewing?T('Close results','收起结果'):T('Review results','回看结果');
      refusalReview.setAttribute('aria-expanded',String(Boolean(stopTrial.reviewing)));
    }
    $$('[data-parameter]').forEach(input=>input.disabled=Boolean(guide?.comparison&&input.closest('.page')===activePage()&&((guide.started&&!guide.awaitingSecond&&!guide.done)||(guide.baselineRequired&&guide.cohort===0&&!guide.awaitingSecond))));
    syncSliderGuidance();
    const labToggle=$('#simulation-toggle');labToggle.textContent=paused?T('Resume','继续'):T('Pause','暂停');labToggle.setAttribute('aria-pressed',String(paused));
    if(route()==='lab'){
      labToggle.hidden=!labStarted||state.population===0&&!busy;
      $('#lab-reset').hidden=!labStarted;
      activePage().dataset.labStarted=String(labStarted);
      activePage().dataset.nextAction=labStarted?'watch':'parameters';
      if(labStarted&&state.population===0&&!busy)narrate($('[data-lab-caption]'),'','result',{id:'lab-empty',values:[{label:T('Lives in the wild','野外生命'),count:0}]});
    }
    $$('[data-pause]').forEach(button=>{button.textContent=guide?.comparison?(guide.done?T('Try again','再试一次'):guide.awaitingSecond?T('Keep these settings','保持这些参数'):!guide.started?T('Try these settings','试试这些参数'):paused?T('Resume','继续'):T('Pause','暂停')):guide?.done?(route()==='small'&&state.population===0?T('Start over','重新开始'):T('Replay','重播')):guide&&!guide.started?(route()==='small'?T('Try these settings','试试这些参数'):T('Start','开始')):paused?T('Resume','继续'):T('Pause','暂停');button.setAttribute('aria-pressed',String(paused));});
    if(guide){
      activePage().dataset.playback=guide.done?'done':!guide.started?'ready':paused?'paused':'running';
      const playback=$('[data-pause]',activePage());
      playback.hidden=(guide.comparison&&(guide.awaitingSecond||guide.done||!guide.started))||(hasLiveControls(route())&&(!guide.started||guide.done)&&!(route()==='small'&&guide.done&&state.population===0))||(route()==='pressure'&&guide.done);
      const skip=$('[data-skip]',activePage());skip.hidden=guide.done||(guide.comparison&&(!guide.started||guide.awaitingSecond));
      skip.textContent=guide.comparison?T('Skip animation','跳过动画'):T('See results','看结果');
      if(guide.comparison){
        activePage().dataset.comparisonStage=guide.done?'done':guide.awaitingSecond?'second-ready':`${guide.cohort===0?'first':'second'}-${!guide.started?'ready':paused?'paused':'running'}`;
        const progress=$('[data-comparison-progress]',activePage());
        if(progress)progress.hidden=true;
        comparisonPrompt();
      }
      if(route()==='pressure'){
        const current=guide,pending=current.conclusion&&!current.conclusion.read,holding=pending&&!current.extinctionRead;
        activePage().dataset.resultPending=String(Boolean(pending));
        activePage().dataset.extinctionHold=String(Boolean(holding));
        if(holding)narrate($('[data-pressure-caption]',activePage()),'','extinction',{id:current.conclusion.id,values:[{label:T('Lives in the wild','野外生命'),count:0}],onComplete:()=>{current.extinctionRead=true;}});
        else if(pending)showConclusion($('[data-pressure-caption]',activePage()),current.conclusion);
      }
    }
    const next=$('.next-button',activePage());if(next){if(guide)next.hidden=!guide.done||Boolean(guide.preview)||(route()==='pressure'&&!guide.extinctionRead);next.disabled=queuedPage!==null||navigationPending;next.textContent=queuedPage!==null?T('Finishing this round','正在结束这一轮'):next.dataset.label||next.textContent;}
    if(next&&['price','guard','pressure'].includes(route()))next.closest('.page-navigation').hidden=false;
    if(route()==='trade'&&next)next.hidden=false;
    centerNext(Boolean(route()!=='lab'&&next&&!next.hidden&&!next.closest('.page-navigation')?.hidden&&!busy&&(!narrationCue?.blocked||narrationCue.node.dataset.narrationKind==='result')));
    if(next&&['trade','price','guard','pressure'].includes(route())){
      const nav=next.closest('.page-navigation');
      const waiting=narrationCue?.blocked&&(!narrationCue.manual||narrationCue.advance)&&(route()==='trade'||guide?.done);
      nav.hidden=Boolean(waiting||(route()==='trade'&&(busy||state.completed<1)));
      if(waiting)next.hidden=true;
      else if(route()==='trade')next.hidden=false;
    }
    activePage().dataset.sceneSettled=String(Boolean(narrationCue?.node.dataset.narrationKind==='result'||(route()==='trade'&&state.completed>0&&!busy)||(guide?.comparison&&(guide.awaitingSecond||guide.done))||(route()==='pressure'&&guide?.done)||(route()==='refuse'&&recoveryDone&&!busy)||(route()==='lab'&&labStarted&&state.population===0&&!busy)));
  }
  function stopAuto(){window.clearTimeout(autoTimer);autoTimer=null;autoEpoch++;}
  function canRun(){return !transitioning&&!narrationCue?.blocked&&!document.hidden&&!suspended&&!paused&&!busy&&queuedPage===null&&(!guide||guide.started);}
  function scheduleAuto(delay=180){
    stopAuto();const key=route();if(!canRun()||!scenes[key]||key==='trade'||guide?.done)return;
    if(key==='lab'&&(!labStarted||state.population===0||(price===0&&!canHunt(state)&&!canRecover())))return;
    if(key==='refuse'&&(!stopTrial?.started||stopTrial.rounds>=STOP_ROUNDS||state.population===0))return;
    const epoch=autoEpoch,index=pageIndex;
    autoTimer=window.setTimeout(()=>{
      autoTimer=null;if(epoch!==autoEpoch||pageIndex!==index||!canRun())return;
      if(guide){runGuideStep();return;}
      const scene=scenes[key];
      if(key==='lab'){scene.setMarket(price);if(price===0&&!canHunt(state))recoverLife(scene);else if(state.population){scene.setRecoveryMode(false);scene.playWave(turn++);}}
      else if(state.refused.every(Boolean)){
        if(!canHunt(state)&&!stopTrial.quietRead){
          stopTrial.quietRead=true;
          narrate($('[data-refusal-caption]'),T('As the money runs out, the poaching stops.','钱不够了，偷猎也停了。'),'beat');stats();return;
        }
        scene.playWave(turn++,{fund:false,rapid:!canHunt(state)});
      }
      else scene.withdrawCoin(state.refused.findIndex(value=>!value));
    },delay);
  }
  function recordHistory(){
    if(!guide||!$('[data-history]',activePage()))return;
    guide.history.push({round:turn,population:state.population});
    // The current round is already announced. Do not retain a second, hidden
    // transcript of every fast-forward round in the accessibility tree.
    if(route()==='pressure'){const history=$('[data-history]',activePage());history.hidden=true;history.setAttribute('aria-hidden','true');history.textContent='';return;}
    $('[data-history]',activePage()).innerHTML=guide.history.map((item,i)=>`<span${i===guide.history.length-1?' class="is-current"':''}><small>${item.round?T('Round '+item.round,`第 ${item.round} 轮`):T('Start','开始')}</small><b>${item.population}</b></span>`).join('');
  }
  function settled(){
    if(transitioning)return;
    if(guide?.active){
      const task=guide.active;guide.active=null;
      if(task.type==='wave'){guide.cursor++;recordHistory();}
      else if(task.type==='pressure')recordHistory();
      else if(task.type==='drain'){recordHistory();if(!canHunt(state))guide.cursor++;}
      else if(state.refused[task.buyer])guide.cursor++;
    }
    if(queuedPage!==null){const next=queuedPage;queuedPage=null;navigatePage(next);return;}
    if(route()==='lab'||route()==='small'||isComparison(route()))scenes[route()].setMarket(price);
    if(route()==='refuse'&&state.refused.every(Boolean))scenes.refuse.setMarket(0);
    scheduleAuto(route()==='pressure'?16:guide?180:route()==='refuse'?150:140);
  }
  function rememberCheckpoint(plan,wave){
    if(wave===STOP_CHECKPOINT&&!stopCheckpoint)stopCheckpoint={state:copy(plan.fundedState),turn:wave,positions:scenes.pressure.roaming.snapshot()};
  }
  function fallbackCheckpoint(){
    let seed=R.initialState();for(let i=0;i<STOP_CHECKPOINT;i++)seed=R.marketWave(seed,500,500,i).state;
    return {state:copy(R.fundMarket(seed,500).fundedState),turn:STOP_CHECKPOINT,positions:null};
  }
  function marketWave(wave,options={}){
    const plan=R.marketWave(state,route()==='trade'?100:price,route()==='trade'?0:regulation,wave,options);
    if(route()==='pressure')rememberCheckpoint(plan,wave);
    return plan;
  }
  function commitMarket(next){state=copy(next);if(route()==='refuse'&&stopTrial?.started)stopTrial.rounds++;}
  function refuse(buyer,declined){state=R.refuse(state,buyer,declined);visualState=state;stats();return state;}
  function sceneOptions(key,extra){return {...extra,onWave:marketWave,onCommit:commitMarket,onRefuse:refuse,
    onSettings(settings){
      if(route()!==key||!guide||guide.active?.type!=='wave'||!settings?.length)return;
      guide.lastSettings={...settings.at(-1)};
      if(guide.comparison)guide.waveSettings[guide.waveSettings.length-1]=settings.map(item=>({...item}));
    },
    onPhase(phase){
      if(key!=='trade'||route()!==key)return;
      if(phase==='finished'&&!tradeConclusionRead)narrate($('[data-origin-caption]'),T('Her gift cost one animal its life.','这份礼物的代价，是一个生命。'),'result',{id:'gift-result',onDismiss:()=>{tradeConclusionRead=true;},onComplete:()=>introduceNext($('[data-origin-caption]'))});
    },
    onVisualState(next){if(route()===key){visualState=next;stats();}},
    onBusyChange(value){if(route()===key){busy=value;stats();if(value)stopAuto();else settled();}}
  };}
  const scenes={};
  const sceneIds={trade:'first-scene',small:'small-scene',price:'price-scene',guard:'guard-scene',pressure:'pressure-scene',demand:'demand-scene',timing:'timing-scene',lab:'lab-scene',refuse:'refusal-scene'};
  for(const [key,id] of Object.entries(sceneIds))scenes[key]=new window.DragTradeScene($('#'+id),sceneOptions(key,key==='trade'?{buyerCount:1,sellerCount:1,intro:true}:{buyerCount:3,sellerCount:1,automatic:true,fastAfterFirst:isComparison(key)||key==='lab'||key==='refuse',refusal:['demand','timing','refuse'].includes(key)}));
  Object.values(scenes).forEach(scene=>scene.render(state));
  // Reveal the drop target as soon as the user takes the coin, including by keyboard.
  ['pointerdown','click','keydown'].forEach(type=>scenes.trade.root.addEventListener(type,event=>{
    if(route()==='trade'&&narrationCue?.node===$('[data-origin-caption]')&&!narrationCue.blocked&&event.target.closest('.trade-coin')&&(type!=='keydown'||['Enter',' ','Spacebar'].includes(event.key)))clearNarration();
  }));
  $$('.next-button').forEach(button=>button.dataset.label=button.textContent);
  function controls(){
    $$('[data-parameter]').forEach(input=>{const value=input.dataset.parameter==='price'?price:regulation;input.value=value;input.setAttribute('aria-valuetext',`${value} / 500`);});
    $$('[data-parameter-value]').forEach(output=>output.textContent=output.dataset.parameterValue==='price'?price:regulation);
    syncSliderGuidance();
    if(route()==='small'){
      $('[data-guide-step]',activePage()).textContent=T(`Price ${price} · Enforcement ${regulation}`,`愿付价格 ${price} · 监管力度 ${regulation}`);
      const note=$('[data-control-note]',activePage());if(note)note.textContent=state.population===0?T('Start over to try again.','重新开始，再试一次。'):T('Adjust a slider to see what changes.','拖动滑条，看看变化。');
    }
    if(isComparison(route())){
      comparisonPrompt();
    }
  }
  function comparisonPrompt(){
    const current=guide?.comparison?guide:null;if(!current)return;
    const page=activePage(),note=$('[data-control-note]',page),running=current.started&&!current.awaitingSecond&&!current.done;
    const finished=current.done&&!current.preview,baseline=current.baselineRequired&&current.cohort===0&&!current.awaitingSecond;
    // Saved trials stay in memory. Show their conditions and outcome only in the central comparison.
    $('.comparison-results',page).hidden=true;$('[data-guide-result]',page).hidden=true;
    const run=$('[data-run-experiment]',page),home=finished?$('.page-navigation',page):$('.experiment-actions',page);
    if(run.parentNode!==home)home.appendChild(run);
    run.hidden=running;
    const stage=$('.experiment-state',page);stage.hidden=finished;stage.textContent=running?T('Running · settings locked','模拟中 · 参数已锁定'):T('Preview · no lives change','预览中 · 不改变生命数量');
    run.classList.toggle('is-primary',!finished);
    run.textContent=finished?T('Try again','再试一次'):baseline?T('Run without enforcement','先试无监管'):current.awaitingSecond||current.done?(route()==='price'?T('Compare prices','比较两次出价'):T('Compare enforcement','比较监管效果')):T('Run 6 rounds','模拟 6 轮');
    const review=$('.comparison-review',page);review.hidden=!(finished&&current.conclusion?.read);review.textContent=current.reviewing?T('Close results','收起结果'):T('Review results','回看结果');review.setAttribute('aria-expanded',String(Boolean(current.reviewing)));
    page.dataset.resultPending=String(Boolean(finished&&current.conclusion&&(!current.conclusion.read||current.reviewing)));
    page.dataset.nextAction=running?'watch':finished?'continue':baseline?'run':route()==='price'?'price':'regulation';
    if(running||current.preview){
      note.hidden=true;if(narrationCue?.node===note)clearNarration();
    }else{
      note.hidden=false;
      // Keep the question in focus across stats updates, then reveal the target.
      const phase=current.awaitingSecond?'second':'first';
      if(current.asking&&narrationCue?.node===note)return;
      if(!finished&&!transitioning&&!navigationPending&&!current[phase+'Asked']){
        current[phase+'Asked']=true;
        const question=baseline?T('How many animals survive without enforcement?','没有监管，野外能留下多少生命？')
          :route()==='guard'?questions.guard
          :current.awaitingSecond?T('If only the price changes, how many animals survive the same six rounds?','只换出价，同样六轮后，能留下多少生命？')
          :questions.price;
        instantResult=false;current.asking=true;
        narrate(note,question,'beat',{id:phase,duration:Math.max(4000,question.length*70),onDismiss:()=>{current.asking=false;}});
        return;
      }
      if(finished&&current.conclusion)showConclusion(note,current.conclusion);
      else if(baseline)narrate(note,T('Run six rounds without enforcement.','先试六轮无监管。'),'action',{aim:'run'});
      else if(current.awaitingSecond)narrate(note,route()==='guard'?T('Drag the blue dot to change enforcement.','拖动蓝点调节监管。'):T('Drag the gold dot to try a different price.','拖动金色圆点，换个出价。'),'action',{aim:'slider'});
      else narrate(note,T('Drag the gold dot to set your price.','拖动金色圆点，决定出价。'),'action',{aim:'slider'});
    }
    $$('[data-parameter]',page).forEach(input=>input.setAttribute('aria-describedby',current.preview?input.id+'-preview-hint':note.id));
  }
  function freshWorld(nextPrice=100,nextRegulation=0){state=R.initialState();visualState=state;price=nextPrice;regulation=nextRegulation;turn=0;}
  function reference(nextPrice,nextRegulation,waves=2){
    let result=R.initialState();for(let wave=0;wave<waves;wave++)result=R.marketWave(result,nextPrice,nextRegulation,wave).state;
    return result;
  }
  function comparison(key,result,settings=null){
    const row=$(`[data-comparison="${key}"]`,activePage());if(!row)return;
    row.hidden=false;$('.comparison-fill',row).style.width=`${result.population/40*100}%`;
    $('[data-remaining]',row).textContent=result.population;$('[data-loss]',row).textContent=result.totalCaptured;
    if(settings){
      const history=settings.map(wave=>Array.isArray(wave)?wave:[wave]);
      const values=(items,parameter)=>items.map(item=>item[parameter]).filter((value,i,all)=>i===0||value!==all[i-1]).join(' → ');
      const brief=parameter=>{const all=history.flat().map(item=>item[parameter]),low=Math.min(...all),high=Math.max(...all);return low===high?String(low):`${low}–${high}`;};
      $('[data-comparison-settings]',row).textContent=T(`Price ${brief('price')} · Enforcement ${brief('regulation')} · ${history.length} rounds`,`愿付价格 ${brief('price')} · 监管力度 ${brief('regulation')} · ${history.length} 轮`);
      const name=$('[data-comparison-name]',row)?.textContent||$('.comparison-label',row).textContent;
      row.setAttribute('aria-label',T(`${name}; ${history.map((items,i)=>`Round ${i+1}, price ${values(items,'price')}, enforcement ${values(items,'regulation')}`).join('; ')}; ${result.population} lives remain`,`${name}；${history.map((items,i)=>`第 ${i+1} 轮，愿付价格 ${values(items,'price')}，监管力度 ${values(items,'regulation')}`).join('；')}；留下 ${result.population} 个生命`));
    }
  }
  function comparisonKey(cohort){return route()==='price'?(cohort?'high':'low'):(cohort?'strict':'open');}
  function prepareSecond(){
    guide.done=false;guide.started=false;guide.awaitingSecond=true;guide.inherited=false;guide.active=null;paused=false;
    $(`[data-comparison="${comparisonKey(1)}"]`,activePage()).hidden=true;
    $('[data-guide-result]',activePage()).hidden=true;
    guideCopy(T('Try different settings','换个参数试试'),T('First result saved. Start again with 40 lives.','第一次的结果已保存，重新从 40 个生命开始。'));
  }
  function beginSecond(){
    const current=guide,scene=scenes[route()];
    clearNarration();current.conclusion=null;
    freshWorld(price,route()==='price'?0:regulation);visualState=state;
    current.cohort=1;current.awaitingSecond=false;current.done=false;current.started=true;current.cursor=0;current.active=null;
    current.steps=comparisonSteps(current.rounds);current.waveSettings=[];current.lastSettings=null;
    scene.render(state);scene.setParameters(price,regulation);scene.roaming.restore(current.positions);scene.setActive(true);
    $('.trade-status',scene.root).textContent=T('New settings. Restarting with 40 lives.','参数变了，重新从 40 个生命开始。');
    guideCopy(T('Try different settings','换个参数试试'),T('Starting with the same 40 lives.','仍从相同的 40 个生命开始。'));controls();
  }
  function guideCopy(step,caption){$('[data-guide-step]',activePage()).textContent=step;$('[data-guide-caption]',activePage()).textContent=caption;}
  function makeGuide(key){
    const wave={type:'wave'},drain={type:'drain'},finish={type:'finish'},withdraw=[0,1,2].map(buyer=>({type:'withdraw',buyer}));let steps;
    if(key==='small')steps=[wave,wave,wave,wave,finish];
    if(isComparison(key))steps=comparisonSteps(COMPARISON_ROUNDS);
    if(key==='pressure')steps=[{type:'pressure'},finish];
    if(key==='demand')steps=[wave,{type:'record'},{type:'withdraw',buyer:0},wave,{type:'record'},{type:'withdraw',buyer:1},wave,{type:'record'},{type:'withdraw',buyer:2},drain,finish];
    if(key==='timing')steps=[wave,...withdraw,drain,{type:'record',key:'early'},{type:'reset',price:500,regulation:0},wave,wave,wave,...withdraw,drain,{type:'record',key:'late'},finish];
    return {cursor:0,done:false,started:key==='pressure',active:null,history:[],steps,comparison:isComparison(key),rounds:isComparison(key)?COMPARISON_ROUNDS:null,cohort:0,awaitingSecond:false,results:[],waveSettings:[]};
  }
  function runGuideStep(instant=false){
    const current=guide,task=current?.steps[current.cursor];if(!task||(!instant&&!canRun()))return;
    const key=route(),scene=scenes[key];
    if(task.type==='pressure'){
      if(instant){
        while(state.population>0&&turn<PRESSURE_ROUNDS){const wave=turn++,plan=R.marketWave(state,500,500,wave);rememberCheckpoint(plan,wave);state=plan.state;recordHistory();}
        current.cursor++;
      }else if(state.population===0||turn>=PRESSURE_ROUNDS){current.cursor++;runGuideStep();}
      else{current.active=task;scene.playWave(turn++,{rapid:true});}
      return;
    }
    if(task.type==='wave'){
      if(current.comparison)current.waveSettings.push([{price,regulation}]);
      if(hasLiveControls(key))current.lastSettings={price,regulation};
      if(key==='small')$('[data-control-note]',activePage()).textContent=T('Adjust a slider to see what changes.','拖动滑条，看看变化。');
      if(instant){
        state=R.marketWave(state,price,regulation,turn++).state;
        current.cursor++;recordHistory();
      }else{current.active=task;scene.setParameters(price,regulation);scene.playWave(turn++);}
      return;
    }
    if(task.type==='compare'){
      // Both cohorts observe the same fixed number of rounds; late edits never extend a trial.
      const result={state:copy(state),settings:current.waveSettings.map(wave=>wave.map(item=>({...item})))};
      const rounds=result.settings.length;
      current.results[current.cohort]=result;comparison(comparisonKey(current.cohort),result.state,result.settings);current.cursor++;
      if(current.cohort===0){
        current.awaitingSecond=true;current.started=false;
        resetSliderGuidance();
        guideCopy(T('First result saved','第一次的结果已保存'),T(`${livesRemaining(state.population)}. Change a setting and start again with 40.`,`${livesRemaining(state.population)}。调整参数，重新从 40 个生命开始。`));
        current.conclusion=null;
      }else{
        current.done=true;
        const difference=state.population-current.results[0].state.population;
        const first=current.results[0];
        const varied=key==='price'?T('Offer','出价'):T('Enforcement','监管力度'),allValues=record=>record.settings.flat().map(item=>item[key==='price'?'price':'regulation']),brief=record=>{const values=allValues(record),low=Math.min(...values),high=Math.max(...values);return low===high?String(low):`${low}–${high}`;};
        const fixed=key==='price'?T('Enforcement 0','监管力度 0'):T(`Offer ${price}`,`出价 ${price}`);
        current.conclusion={id:++conclusionSerial,read:false,tie:difference===0,lead:true,detail:T(`40 lives to start · ${rounds} rounds each · ${fixed}`,`均从 40 个生命开始 · 各 ${rounds} 轮 · ${fixed}`),values:[{label:T('Before','调整前'),count:first.state.population,detail:`${varied} ${brief(first)}`},{label:T('After','调整后'),count:state.population,detail:`${varied} ${brief(result)}`}],text:difference===0?T('The same number of lives remain.','两次留下的生命一样多。'):T(`${Math.abs(difference)} ${difference>0?'more':'fewer'} ${Math.abs(difference)===1?'life':'lives'} in the wild.`,`${difference>0?'多':'少'}留下 ${Math.abs(difference)} 个生命。`)};
        guideCopy(T('The comparison','看看对比'),T('Both trials started with 40 lives.','两次都从 40 个生命开始。'));
      }
      controls();stats();return;
    }
    if(task.type==='drain'){
      if(!canHunt(state)){current.cursor++;if(!instant)scheduleAuto(120);return;}
      guideCopy(T('No new money','不再投入新钱'),T('The remaining money still attracts poachers.','剩下的钱，仍然吸引着偷猎者。'));
      if(instant){while(canHunt(state)){state=R.marketWave(state,price,regulation,turn++,{fund:false}).state;recordHistory();}current.cursor++;}
      else{current.active=task;scene.playWave(turn++,{fund:false});}
      return;
    }
    if(task.type==='withdraw'){
      if(instant){state=R.refuse(state,task.buyer,true);current.cursor++;return;}
      const left=state.refused.filter(value=>!value).length-1;
      if(key==='demand')guideCopy(left?T('Some buyers continue','还有买家在购买'):T('The last buyer','最后一位买家'),left?T(`${buyersRemaining(left)}.`,`${buyersRemaining(left)}。`):T('The last buyer stops buying.','最后一位买家停止购买。'));
      else guideCopy(turn===1?T('Stop in round 1','第 1 轮停止购买'):T('Stop in round 3','第 3 轮停止购买'),T('No new payments. Money is still in the market.','不再投入新钱，但市场里还有钱。'));
      current.active=task;scene.withdrawCoin(task.buyer);return;
    }
    if(task.type==='reset'){
      freshWorld(task.price,task.regulation);scene.render(state);scene.setMarket(price);scene.roaming.restore(current.positions);
      guideCopy(key==='timing'?T('This time, stop in round 3','这一次，第 3 轮才停止'):T('Price 500 · Enforcement 0','愿付价格 500 · 监管力度 0'),key==='timing'?T('Another 40 lives. The same settings, but buying stops two rounds later.','仍从 40 个生命开始，参数相同，晚两轮才停止购买。'):T('Another 40 lives. A higher price for two rounds.','仍从 40 个生命开始，用更高的价格模拟两轮。'));
    }else if(task.type==='record'){
      if(task.key)comparison(task.key,state);
      const buyers=state.refused.filter(value=>!value).length;
      $('[data-guide-caption]',activePage()).textContent=key==='demand'?T(`${buyersRemaining(buyers)}. ${livesRemaining(state.population)}.`,`${buyersRemaining(buyers)}。${livesRemaining(state.population)}。`):key==='timing'?T(`Buying has stopped. ${livesRemaining(state.population)}; total losses: ${state.totalCaptured}.`,`购买停止了。${livesRemaining(state.population)}，共失去 ${state.totalCaptured} 个生命。`):T(`After two rounds, ${livesRemaining(state.population)}.`,`两轮后，${livesRemaining(state.population)}。`);
    }else if(task.type==='finish'){
      if(key==='small'&&state.population>0&&current.lastSettings&&(current.lastSettings.price!==price||current.lastSettings.regulation!==regulation)){
        current.steps.splice(current.cursor,0,{type:'wave'});if(!instant)scheduleAuto(180);return;
      }
      current.done=true;scene.setMarket(['demand','timing'].includes(key)?0:price);
      $('[data-guide-result]',activePage()).hidden=false;
      if(key==='small'){
        guideCopy(T(`Price ${price} · Enforcement ${regulation}`,`愿付价格 ${price} · 监管力度 ${regulation}`),T(`After ${turn} ${turn===1?'round':'rounds'}, ${livesRemaining(state.population)}.`,`${turn} 轮后，${livesRemaining(state.population)}。`));
        $('[data-guide-result]',activePage()).textContent=state.population?T('Move a slider to continue.','拖动滑条，继续看看。'):T('No lives remain.','没有生命留下。');controls();
      }
      if(key==='pressure'){
        pressureOutcome={population:state.population,turn};
        $('[data-guide-result]',activePage()).hidden=true;
        guideCopy(T('Scenario result','情景结果'),T(`Round ${turn}: ${state.population} lives remain.`,`第 ${turn} 轮：剩下 ${state.population} 个生命。`));
        current.extinctionRead=state.population>0;
        current.conclusion={id:++conclusionSerial,read:false,lead:true,text:state.population===0?T('In this model, even 85% interception couldn’t offset continued buying.','在这次模拟中，即使拦下 85% 的偷猎者，持续购买仍让种群走向灭绝。'):T(`${state.population} lives remain after ${turn} rounds.`,`${turn} 轮后，仍有 ${state.population} 个生命。`)};
      }
      if(key==='demand')guideCopy(T('No buyers left','不再有人购买'),T('The hunt stops. The empty spaces remain.','捕猎停了，空位还在。'));
      if(key==='timing')guideCopy(T('Both stopped. Different outcomes.','都停止了，结果却不同。'),T('Same rules. Two rounds apart.','相同的规则，只差两轮。'));
      stats();return;
    }
    current.cursor++;if(!instant){stats();scheduleAuto(task.type==='record'?1000:900);}
  }
  function skipSimulation(){
    if(transitioning||(!guide&&route()!=='refuse')||guide?.done||(route()==='refuse'&&!stopTrial?.started))return;
    if(guide?.comparison&&(!guide.started||guide.awaitingSecond))return;
    // Only an explicit skip finishes unseen events; environmental pause never settles a plan.
    transitioning=true;stopAuto();clearNarration();instantResult=true;queuedPage=null;paused=false;
    const scene=scenes[route()],active=guide?.active;
    scene.finish();busy=false;
    if(guide){
      guide.started=true;guide.active=null;
      if(active?.type==='wave'){guide.cursor++;recordHistory();}
      else if(active?.type==='pressure')recordHistory();
      else if(active?.type==='drain')recordHistory();
      else if(active?.type==='withdraw'&&state.refused[active.buyer])guide.cursor++;
      while(!guide.done&&guide.cursor<guide.steps.length)runGuideStep(true);
    }else{
      for(let buyer=0;buyer<R.BUYERS;buyer++)state=R.refuse(state,buyer,true);
      while(stopTrial.rounds<STOP_ROUNDS&&state.population>0){state=R.marketWave(state,0,regulation,turn++,{fund:false}).state;stopTrial.rounds++;}
    }
    visualState=state;scene.render(state);scene.setMarket(state.refused.every(Boolean)?0:price);
    scene.setActive(true);$('.trade-status',scene.root).textContent=guide?.comparison?T(`${guide.cohort?'New':'First'} result: ${livesRemaining(state.population)}.`,`${guide.cohort?'调整后':'第一次'}的结果：${livesRemaining(state.population)}。`):T(`Result: ${livesRemaining(state.population)}.`,`结果：${livesRemaining(state.population)}。`);
    transitioning=false;stats();const parameter=$(`[data-parameter="${activePage().dataset.nextAction}"]`,activePage()),focusTarget=guide?.done||route()==='refuse'?$('.next-button',activePage()):guide?.awaitingSecond&&!guide.asking?parameter:narrationCue?.node;if(focusTarget&&!focusTarget.hidden){if(focusTarget===narrationCue?.node)focusTarget.tabIndex=-1;focusTarget.focus({preventScroll:true});}
  }
  function populationArt(){
    const hole='<path d="M60 13L104 46L86 99L33 99L14 46Z" fill="none" stroke="#b8c9b2" stroke-width="3" stroke-dasharray="6 6"/>';
    return '<svg viewBox="0 0 440 270" aria-hidden="true">'+Array.from({length:40},(_,i)=>`<g transform="translate(${12+i%8*53},${8+Math.floor(i/8)*52}) scale(.4)">${i<state.population?Art.character('life'):hole}</g>`).join('')+'</svg>';
  }
  // Reuse the existing disclosure and controls so navigation stays intact.
  const more=$('.explore-more',pages[13]);
  if(more){
    const actions=$('.explore-actions',more);
    const evidence=$('[data-go="12"]',pages[13]);
    $('summary',more).textContent=T('More','更多');
    if(evidence)actions.appendChild(evidence);
    for(const item of $$('.sources',pages[13])){
      if(item!==more)more.appendChild(item);
    }
  }
  function endingArt(){
    if(more){
      more.open=false;
      $$('details',more).forEach(item=>{item.open=false;});
    }
    endingPopulation??=state.population;
    window.EndingChoice?.mount({root:$('#ending-art'),population:endingPopulation,completed:endingCompleted,previousOutcome:endingOutcome,onRetry:()=>{clearNarration(true);endingCompleted=false;endingOutcome=null;endingArt();document.querySelector('.ending-choice-action')?.focus({preventScroll:true});},onChoose:()=>clearNarration(true),onComplete:(outcome)=>{
      endingCompleted=true;endingOutcome=outcome;$('#ending-title').textContent=outcome?.wildlife?T('The cost of a souvenir','纪念品的代价'):T('A different gift','另一份礼物');
      if(route()==='choice')narrate($('.ending-main'),outcome?.wildlife?T('The purchase paid for another catch.','这笔钱又资助了一次偷猎。'):T('Refuse illegal wildlife products to cut funding for poaching.','拒买非法野生动物制品，让偷猎无利可图。'),'beat');
    }});
    $('#ending-title').textContent=endingCompleted?(endingOutcome?.wildlife?T('The cost of a souvenir','纪念品的代价'):T('A different gift','另一份礼物')):T('One last choice','最后一个选择');
  }
  function navigatePage(index){
    if(navigationPending||!Number.isInteger(index)||index<0||index>=pages.length)return;
    const heldResult=narrationCue?.node.dataset.narrationKind==='result';
    navigationPending=true;transitioning=true;stopAuto();
    const next=$('.next-button',activePage());if(next)next.disabled=true;
    const depart=()=>{
      clearNarration(true);scenes[route()]?.setActive(false);
      const center=$('.narration-center',activePage());if(center)delete center.dataset.departing;
      const complete=()=>{navigationPending=false;showPage(index);};
      if(routes[index]==='refuse'&&window.SketchMotion?.transition({rewind:true},complete))return;
      complete();
    };
    if(heldResult){
      window.clearTimeout(narrationCue.timer);narrationCue.timer=null;
      narrationCue.node.dataset.narrationState='leaving';
      const center=$('.narration-center',activePage());if(center)center.dataset.departing='true';
      window.setTimeout(depart,window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:360);
    }else depart();
  }
  function showPage(index,focus=true,labRestart=null){
    if(!Number.isInteger(index)||index<0||index>=pages.length)return;
    const alreadyAsked=introduced===routes[index];introduced=null;
    const previous=route(),next=routes[index],lifePositions=scenes[previous]?.roaming.snapshot(),completedSettings=guide?.comparison&&guide.done?guide.waveSettings.at(-1)?.at(-1):null;
    // Reuse only an observed trial with one positive, fixed price. A zero or
    // mixed-price run cannot be the control for an enforcement-only experiment.
    const eligible=record=>{const settings=record?.settings?.flat();return settings?.length&&settings[0].price>0&&settings.every(item=>item.price===settings[0].price&&item.regulation===0);};
    const prior=next==='guard'&&previous==='price'&&guide?.done?[...guide.results].reverse().find(eligible):null;
    const baseline=prior?{state:copy(prior.state),settings:prior.settings.map(wave=>wave.map(item=>({...item}))),positions:guide.positions}:null;
    // The stop-buying chapter explicitly branches from a saved earlier moment.
    refusalFromPressure=next==='refuse';stopTrial=null;
    transitioning=true;stopAuto();clearNarration(true);instantResult=false;refusalConclusion=null;tradeConclusionRead=false;queuedPage=null;paused=false;guide=null;quietTarget=null;
    window.EndingChoice?.destroy();
    Object.values(scenes).forEach(scene=>{scene.setActive(false);scene.cancel();});
    busy=false;pageIndex=index;pages.forEach((page,i)=>page.hidden=i!==index);
    resetSliderGuidance();
    if(['start','trade'].includes(next))freshWorld();
    if(next==='lab'){freshWorld(labRestart?.price??100,labRestart?.regulation??0);labStarted=Boolean(labRestart);}
    if(next==='choice'&&!endingCompleted&&state.population===0)endingPopulation=0;
    if(next==='start'){
      if(giftView){giftView.hidden=true;delete pages[0].dataset.gift;resetCast();}
      smallSettings={price:100,regulation:0};endingCompleted=false;endingOutcome=null;endingPopulation=null;stopCheckpoint=null;pressureOutcome=null;
    }
    if(next==='small')freshWorld(smallSettings.price,0);
    if(isComparison(next))freshWorld(price,next==='price'?0:regulation);
    if(next==='guard'&&!baseline)freshWorld(500,0);
    if(baseline){state=copy(baseline.state);price=baseline.settings.at(-1).at(-1).price;regulation=0;turn=baseline.settings.length;}
    if(next==='timing')freshWorld(500,0);
    if(next==='demand')freshWorld(price,regulation);
    if(next==='pressure'){
      if(previous!=='pressure'||!pressureOrigin)pressureOrigin={state:copy(state),turn,positions:lifePositions,price:completedSettings?.price??price,regulation:completedSettings?.regulation??regulation};
      freshWorld(500,500);stopCheckpoint=null;pressureOutcome=null;
    }
    if(refusalFromPressure){
      stopCheckpoint??=fallbackCheckpoint();
      state=copy(stopCheckpoint.state);price=500;regulation=500;turn=stopCheckpoint.turn;
      let continued=copy(state);for(let i=0;i<STOP_ROUNDS;i++)continued=R.marketWave(continued,500,500,turn+i,{fund:i>0}).state;
      stopTrial={started:false,rounds:0,quietRead:false,continued};
    }
    visualState=state;controls();
    if(scenes[next]){
      scenes[next].setPaused(false);scenes[next].render(state);scenes[next].setRecoveryMode(false);if(next!=='pressure')scenes[next].setParameters(price,regulation);scenes[next].setActive(true);
      if(next==='refuse'&&stopCheckpoint.positions)scenes[next].roaming.restore(stopCheckpoint.positions);
    }
    if(guided.includes(next)){
      guide=makeGuide(next);guide.positions=scenes[next].roaming.snapshot();
      $$('[data-comparison]',activePage()).forEach((row,i)=>{row.hidden=true;const name=$('[data-comparison-name]',row);if(name)name.textContent=i?T('New settings','调整后'):T('First run','第一次');});$('[data-guide-result]',activePage()).hidden=true;
      if(next==='small')guideCopy(T(`Price ${price} · Enforcement ${regulation}`,`愿付价格 ${price} · 监管力度 ${regulation}`),T('Start with 40 lives.','从 40 个生命开始。'));
      if(isComparison(next))guideCopy(T('Try it once','先试一次'),T('Both trials start with 40 lives.','两次都从 40 个生命开始。'));
      if(baseline){
        guide.inherited=true;guide.awaitingSecond=true;guide.cursor=guide.steps.length;guide.results[0]=baseline;guide.positions=baseline.positions;guide.rounds=baseline.settings.length;
        scenes.guard.roaming.restore(baseline.positions);$('[data-comparison="open"] [data-comparison-name]',activePage()).textContent=T('At the same price','相同价格下');comparison('open',baseline.state,baseline.settings);
        guideCopy(T('Change enforcement','调整监管力度'),T(`Restart with 40 lives for ${guide.rounds} rounds.`,`重新从 40 个生命开始，模拟 ${guide.rounds} 轮。`));
      }
      if(next==='guard'){guide.fixedPrice=price;guide.baselineRequired=!baseline;}
      if(next==='pressure')guideCopy(T('Fast forward','快进看看'),T('Another 40 lives. Buying continues.','仍从 40 个生命开始，购买持续下去。'));
      if(next==='demand')guideCopy(T('3 buyers still pay','3 位买家仍在付钱'),T('Another 40 lives. Buyers stop one by one.','仍从 40 个生命开始，买家逐一停止购买。'));
      if(next==='timing')guideCopy(T('First: stop in round 1','先试试：第 1 轮停止'),T('Both start with 40 lives and identical settings.','两次都从 40 个生命开始，参数完全相同。'));
      if(alreadyAsked&&guide.comparison)guide[guide.awaitingSecond?'secondAsked':'firstAsked']=true;
      recordHistory();
    }
    if(next==='recovery'||next==='evidence')$('#recovery-art').innerHTML=populationArt();if(next==='choice')endingArt();
    stats();window.scrollTo({top:0,behavior:'instant'});
    if(focus){const heading=$('h1,h2',activePage());heading.tabIndex=-1;heading.focus({preventScroll:true});}
    history.replaceState(null,'','#'+routes[index]);transitioning=false;window.SketchMotion?.enter(activePage());stats();
    if(isComparison(next))comparisonPrompt();
    if(next==='trade')narrate($('[data-origin-caption]'),T('Drag the coin into the bowl.','把金币拖进碗里。'),'action',{aim:'coin'});
    if(next==='lab')narrate($('[data-lab-caption]'),labRestart?T('Start again with 40 animals.','重新从 40 个生命开始。'):T('Drag either dot. Gold for price, blue for enforcement.','拖动金色圆点调价格，蓝色圆点调监管。'),labRestart?'beat':'action',{aim:labRestart?null:'slider'});
    if(next==='pressure'){
      const note=$('[data-pressure-caption]');
      const showSettings=()=>{
          scenes.pressure.setParameters(price,regulation);
          narrate(note,T('Offer 500 · Enforcement 500','出价 500 · 监管 500'),'beat',{startTest:true});
      };
      if(alreadyAsked)showSettings();
      else narrate(note,questions.pressure,'beat',{onComplete:showSettings});
    }
    if(next==='refuse'){
      narrate($('[data-refusal-caption]'),alreadyAsked?'':questions.refuse,'result',{manual:true,lead:true,
        detail:T('An alternate timeline · Round 25 · '+state.population+' animals · '+state.marketBalance+' in the market','另一条时间线 · 第 25 轮 · '+state.population+' 个生命 · 市场余额 '+state.marketBalance)});stats();
    }
    if(next==='evidence'){
      const table=$('[data-sensitivity-results]');
      if(table&&!table.children.length){
        for(const interception of [.85,.95,1]){
          let sample=R.initialState();for(let i=0;i<PRESSURE_ROUNDS;i++)sample=R.marketWave(sample,500,500,i,{interception}).state;
          const row=document.createElement('tr');
          for(const value of [Math.round(interception*100)+'%',String(sample.population)]){const cell=document.createElement('td');cell.textContent=value;row.appendChild(cell);}table.appendChild(row);
        }
      }
      queueEvidenceReveal();
    }
    scheduleAuto(guide?850:450);
  }
  $$('[data-go]').forEach(button=>button.addEventListener('click',()=>{
    if(navigationPending||transitioning||queuedPage!==null)return;
    const next=Number(button.dataset.go);
    if(route()==='refuse'&&button.classList.contains('next-button')){
      if(!stopTrial?.started){stopTrial.started=true;clearNarration();stats();scheduleAuto(100);return;}
      if(stopTrial.rounds>=STOP_ROUNDS&&!busy){navigatePage(endingCompleted?13:12);return;}
    }
    // Finishing the free experiment settles only its current round, even when paused.
    // There is no queued wait and no unseen next round before the final choice.
    if(route()==='lab'&&next===routes.indexOf('choice')){
      transitioning=true;stopAuto();clearNarration();scenes.lab.finish();busy=false;navigatePage(next);return;
    }
    if(busy&&scenes[route()]){queuedPage=next;stopAuto();stats();return;}navigatePage(next);
  }));
  $$('[data-pause]').forEach(button=>button.addEventListener('click',()=>{
    if(transitioning)return;
    if(guide?.comparison){
      if(guide.done){prepareSecond();beginSecond();}
      else if(guide.awaitingSecond)beginSecond();
      else if(!guide.started){guide.started=true;paused=false;controls();}
      else paused=!paused;
      stats();scheduleAuto(180);return;
    }
    if(guide?.done){showPage(pageIndex,false);return;}
    if(guide&&!guide.started){guide.started=true;paused=false;}else paused=!paused;
    stats();scheduleAuto(180);
  }));
  $$('[data-skip]').forEach(button=>button.addEventListener('click',skipSimulation));
  $('#simulation-toggle').addEventListener('click',()=>{
    if(transitioning)return;
    if(route()!=='lab'||!labStarted||state.population===0&&!busy)return;
    paused=!paused;stats();scheduleAuto(180);
  });
  $('#lab-reset').addEventListener('click',()=>{
    if(route()!=='lab'||transitioning)return;
    showPage(routes.indexOf('lab'),false,{price,regulation});
  });
  function updateParameter(event,commit=false){
    if(transitioning||navigationPending)return;
    instantResult=false;
    const baselineRun=commit&&route()==='guard'&&guide?.baselineRequired&&guide.cohort===0&&!guide.started&&!guide.awaitingSecond;
    const id=event.target.dataset.parameter,value=baselineRun?0:Number(event.target.value);
    if((event.target.disabled&&!baselineRun)||(guide?.comparison&&guide.started&&!guide.awaitingSecond&&!guide.done)){
      event.target.value=id==='price'?price:regulation;return;
    }
    if(route()==='guard'&&id!=='regulation')return;
    if(guide?.comparison&&!commit&&!guide.preview)guide.previewOrigin={price,regulation,conclusion:guide.conclusion};
    if(id==='price'){price=value;if(value>0)quietTarget=null;}else regulation=value;
    if(guide?.comparison){
      // Preview never commits a trial. Run (or Enter) fixes settings for all six rounds.
      clearNarration();guide.conclusion=null;guide.preview=!commit;
      if(!commit){
        guide.previewCancelled=false;
        scenes[route()].previewParameters(price,regulation,{baseState:R.initialState(),turn:0});
        controls();stats();return;
      }
      scenes[route()].clearParameterPreview();guide.preview=false;guide.previewOrigin=null;guide.keyboardPreview=false;
      if(guide.done)prepareSecond();
      if(guide.awaitingSecond)beginSecond();
      guide.started=true;paused=false;
      scenes[route()].setParameters(price,regulation);
      controls();stats();scheduleAuto(100);return;
    }
    if(route()==='lab'){labStarted=true;clearNarration();}
    if(route()==='small'){
      smallSettings={price,regulation:0};
      if(guide?.done&&state.population>0){guide.done=false;guide.started=true;guide.active=null;guide.cursor=0;guide.steps=[{type:'wave'},{type:'finish'}];paused=false;$('[data-guide-result]',activePage()).hidden=true;guideCopy(T(`Price ${price} · Enforcement ${regulation}`,`愿付价格 ${price} · 监管力度 ${regulation}`),T('Keep watching the same population.','继续观察这群生命。'));}
      if(!guide.done)guide.started=true;
    }
    if(hasLiveControls(route())){if(route()!=='lab')paused=false;scenes[route()].setParameters(price,regulation);}
    controls();stats();scheduleAuto(100);
  }
  function cancelParameterPreview(){
    if(!guide?.comparison||!guide.preview)return;
    const original=guide.previewOrigin;
    guide.preview=false;guide.previewCancelled=true;guide.previewOrigin=null;guide.keyboardPreview=false;
    scenes[route()].clearParameterPreview();
    if(original){price=original.price;regulation=original.regulation;guide.conclusion=original.conclusion;}
    releaseSliders();controls();stats();
  }
  $$('[data-parameter]').forEach(input=>{
    input.addEventListener('input',event=>updateParameter(event));
    input.addEventListener('change',()=>{if(guide?.previewCancelled)guide.previewCancelled=false;});
  });
  window.addEventListener('pointercancel',cancelParameterPreview);window.addEventListener('blur',cancelParameterPreview);
  document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if(guide?.reviewing||route()==='refuse'&&stopTrial?.reviewing){event.preventDefault();clearNarration();stats();$('.comparison-review',activePage()).focus({preventScroll:true});}else if(guide?.preview){event.preventDefault();cancelParameterPreview();}});
  document.addEventListener('visibilitychange',()=>{syncNarrationTimer();if(document.hidden)stopAuto();else scheduleAuto(650);});
  window.addEventListener('blur',()=>{suspended=true;syncNarrationTimer();stopAuto();});window.addEventListener('focus',()=>{suspended=false;syncNarrationTimer();scheduleAuto(650);});
  const facts=$('.reality-facts');
  const factPages=$$('.reality-fact',facts);
  factPages.forEach((fact,i)=>{
    const target=factPages[i+1]||$('.goal-note',facts.closest('.page'));
    if(!target)return;
    $('.scroll-ink',fact)?.remove();
    const next=document.createElement('button');
    next.type='button';next.className='start-button fact-next';next.textContent=T('Next','下一步');
    next.addEventListener('click',()=>{
      target.tabIndex=-1;target.focus({preventScroll:true});
      target.scrollIntoView({block:'center',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    });
    fact.appendChild(next);
  });
  let factFrame=null;
  function queueEvidenceReveal(){
    if(route()!=='evidence'||!facts.classList.contains('scroll-led')||factFrame!==null)return;
    factFrame=window.requestAnimationFrame(()=>{
      factFrame=null;if(route()!=='evidence')return;
      const height=window.innerHeight;
      $$('.reality-fact',facts).forEach(fact=>{
        if(fact.parentNode!==facts)return;
        const rect=fact.getBoundingClientRect(),distance=Math.abs(rect.top+rect.height/2-height/2)/height;
        fact.style.setProperty('--fact-opacity',String(Math.min(1,Math.max(0,(.5-distance)/.29))));
      });
    });
  }
  if(typeof window.requestAnimationFrame==='function'){
    facts.classList.add('scroll-led');
    window.addEventListener('scroll',queueEvidenceReveal,{passive:true});
    window.addEventListener('resize',queueEvidenceReveal);
    document.fonts?.ready.then(queueEvidenceReveal);
  }
  const aliases={grassland:'trade',market:'price',protection:'guard',rules:'trade',small:'price',demand:'refuse',timing:'refuse',recovery:'evidence'};
  const key=location.hash.slice(1),start=routes.indexOf(aliases[key]||key);showPage(start<0?0:start,false);
})();
