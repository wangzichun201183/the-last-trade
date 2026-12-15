/* Money moves; buyers stay. Model commits once, visuals settle in order. */
(function () {
  'use strict';
  const T = (en, zh) => window.TradeI18n?.language === 'zh' ? zh : en;
  const Art = window.PolyArt, reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pose = (x, y, scale = 1, angle = 0) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${scale}) rotate(${angle}deg)`;
  const emptyLife = '<svg viewBox="0 0 120 130" aria-hidden="true"><path d="M60 13 L104 46 L86 99 L33 99 L14 46 Z" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 6" stroke-linejoin="round"/></svg>';
  // Each tuft has a fixed place, so replaying a comparison never changes the scene.
  const meadowInk = () => {
    const tufts = [[4,20],[19,4],[34,15],[50,5],[63,12],[82,6],[94,23],[11,46],[26,33],[45,39],[65,32],[81,43],[95,55],[4,72],[19,64],[35,75],[52,61],[71,75],[86,65],[11,90],[26,95],[46,87],[61,94],[79,89],[93,93]];
    const blades='<path d="M10 19Q8 10 2 9M10 19Q9 9 12 4M10 19Q13 11 19 10" fill="none" stroke="#88b67b" stroke-width="1.7" stroke-linecap="round"/>';
    const shapes=tufts.map(([x,y],i)=>{
      const petals=(i%5===1)?'<path d="M11 5Q4 5 7 1Q8 -1 11 1Q12 -5 16 -2Q18 0 15 2Q21 2 19 6Q18 8 14 6Q12 11 10 8Z" fill="'+(i%2?'#f4c76c':'#eba697')+'"/><circle cx="13" cy="4" r="1.8" fill="white"/>':'';
      return '<svg class="ink-tuft" viewBox="0 0 21 21" style="left:'+x+'%;top:'+y+'%;animation-delay:-'+(i*1.39%6)+'s;opacity:'+(petals?'.92':'.63')+'">'+blades+petals+'</svg>';
    });
    for(const [x,y,d] of [[11,27,1],[60,69,6]])shapes.push('<svg class="wind-stroke" viewBox="0 0 98 28" style="left:'+x+'%;top:'+y+'%;animation-delay:-'+d+'s"><path d="M3 14Q21 8 53 13T78 3Q72 1 73 7M21 21Q33 17 56 21" stroke="#80b597" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>');
    return shapes.join('');
  };
  const marks={
    deposit:'<path stroke="#e5a72b" d="M-18 3l-8 -4M-12 -9l-5 -9M12 -9l6 -10M19 3l8 -4"/><path fill="#ffd75f" stroke="none" d="M0 -9L2 -14L6 -16L2 -17L0 -22L-2 -17L-6 -16L-2 -14Z"/>',
    stop:'<path stroke="#448bb1" d="M-6 -13l-5 -9M4 -13l6 -12M10 -6l12 -5M11 5l9 2"/>',
    birth:'<path stroke="#4d9b63" d="M-19 1l-6 -3M-12 -10l-4 -7M13 -11l6 -7M19 1l6 -3"/><path stroke="#57a367" fill="#b5e094" d="M0 -14Q-12 -15 -11 -24Q-1 -24 0 -14Q0 -26 12 -26Q11 -16 0 -14Z"/>',
    dust:'<path stroke="#bc9d67" d="M-8 1q-2 -5 3 -5M0 3q1 -4 4 -3M6 -5l2 -1"/>'
  };
  class DragTradeScene {
    constructor(root, options = {}) {
      this.root = root; this.options = options;
      this.buyerCount = clamp(Math.round(options.buyerCount || 5), 1, 5);
      this.sellerCount = options.intro ? 1 : 0;
      this.refusalMode = Boolean(options.refusal); this.marketPrice = 100;this.marketRegulation=0; this.poolFunds = 0;this.recoveryMode=false;this.lifeMemories=[];
      this.state = { population: 40, marketBalance: 0,totalBorn:0, received: Array(this.buyerCount).fill(0), refused: Array(this.buyerCount).fill(false) };
      this.drag = null; this.selected = null; this.pending = null; this.busy = false; this.destroyed = false;
      this.parameterPreview = null;
      this.pauseReasons = new Set(); this.paused = false; this.active = false;
      this.pressureView=false;this.finalFocus=false;this.cameraFrame=null;this.cameraTarget=null;this.cameraSubject=null;this.cameraPoint=null;this.cameraPosition={x:0,y:0,scale:1};this.cameraElapsed=0;this.cameraPrevious=null;
      this.ignoreClickUntil = 0; this.animations = new Set(); this.waits = new Map(); this.motionTasks = new Set(); this.feedbackEpoch = 0; this.hintUsed = false;
      root.classList.add('polygon-scene', 'market-scene'); root.classList.toggle('automatic-scene', Boolean(options.automatic));
      root.innerHTML = `<div class="drag-trade-stage" role="group" aria-label="${T('Move a buyer’s coin into the market','把买家手中的金币放进市场')}"><div class="trade-role-labels" aria-hidden="true"><span>${T('Wild','野外')}</span><span>${T('Poachers','偷猎者')}</span><span>${T('Buyers','买家')}</span></div><div class="trade-life-grid" role="img"></div><div class="trade-seller-layer"></div><button type="button" class="trade-market" aria-label="${T('Market: add the selected coin','市场：投入选中的金币')}"><span class="trade-market-label">${T('Market','市场')}</span><span class="trade-market-coins" aria-hidden="true"></span><svg class="trade-market-bowl" viewBox="0 0 110 54" aria-hidden="true"><path d="M7 13Q28 4 57 7Q85 5 103 14L95 43Q55 52 15 43Z" fill="#fff" stroke="#333" stroke-width="2.8" stroke-linejoin="round"/><path d="M8 14Q50 24 102 14M18 45Q56 51 91 46" fill="none" stroke="#333" stroke-width="2" stroke-linecap="round"/></svg></button><button type="button" class="trade-home-target" aria-label="${T('Take back the coin and resume buying','取回金币，恢复购买')}"></button><button type="button" class="trade-refusal-zone" aria-label="${T('Put away the selected coin and stop buying','收起选中的金币，不再购买')}"><span>${T('Don’t buy','不买')}</span><span class="trade-withdrawn-zone" aria-hidden="true"></span></button><div class="trade-buyer-layer"></div><div class="trade-money-layer"></div><span class="trade-drag-hint" aria-hidden="true"><span class="trade-hint-coin">${Art.coin()}</span></span><div class="trade-feedback-layer" aria-hidden="true"></div><p class="trade-status" aria-live="polite" aria-atomic="true"></p></div>`;
      for (const [key, selector] of Object.entries({stage:'.drag-trade-stage',grid:'.trade-life-grid',sellerLayer:'.trade-seller-layer',market:'.trade-market',marketCoins:'.trade-market-coins',buyerLayer:'.trade-buyer-layer',moneyLayer:'.trade-money-layer',feedbackLayer:'.trade-feedback-layer',refusalZone:'.trade-refusal-zone',withdrawnZone:'.trade-withdrawn-zone',homeTarget:'.trade-home-target',hint:'.trade-drag-hint',status:'.trade-status'})) this[key] = root.querySelector(selector);
      if (!options.intro) this.market.querySelector('.trade-market-label').remove();
      this.stage.dataset.phase = 'idle';
      this.meadow=document.createElement('div');this.meadow.className='meadow-ink';
      this.meadow.setAttribute('aria-hidden','true');this.meadow.innerHTML=meadowInk();this.grid.append(this.meadow);
      this.marketBalanceLabel=document.createElement('span');this.marketBalanceLabel.className='trade-market-balance';this.marketBalanceLabel.setAttribute('aria-hidden','true');this.market.append(this.marketBalanceLabel);
      this.liveFence=document.createElement('div');this.liveFence.className='trade-live-fence';this.liveFence.setAttribute('aria-hidden','true');
      const rail='<svg viewBox="0 0 24 60" preserveAspectRatio="none"><path d="M6 2L17 1L18 58L5 59Z" fill="#dcebf1" stroke="#547f94" stroke-width="2.5" vector-effect="non-scaling-stroke"/><path d="M6 18L17 12M6 40L17 34" fill="none" stroke="#547f94" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>';
      this.liveFence.innerHTML=Array.from({length:4},()=>`<span class="trade-fence-lane"><span>${rail}</span><span>${rail}</span></span>`).join('');this.stage.append(this.liveFence);
      this.cells = Array.from({ length: 40 }, () => { const cell = document.createElement('span'); cell.className = 'trade-life-cell'; this.grid.append(cell); return cell; });
      this.roaming = new window.FreeLifeMotion(this.grid, this.cells);
      this.stage.setAttribute('aria-label', options.automatic ? T('Buyers fund the market. Poachers follow the money.','买家把钱投入市场，偷猎者被利益吸引而来。') : T('Move a buyer’s coin into the market','把买家手中的金币放进市场'));
      root.querySelector('.trade-role-labels span:nth-child(2)').textContent = '';
      this.sellers = Array.from({ length: this.sellerCount }, (_, index) => this._createSeller(index));
      this.buyers = Array.from({ length: this.buyerCount }, () => {
        const buyer = document.createElement('div'); buyer.className = 'trade-buyer'; buyer.setAttribute('aria-hidden', 'true');
        buyer.innerHTML = `<span class="trade-buyer-art">${Art.character('buyer')}</span><span class="trade-received" hidden></span>`;
        this.buyerLayer.append(buyer); return buyer;
      });
      this.coins = Array.from({ length: this.buyerCount }, (_, index) => {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'trade-coin'; button.innerHTML = Art.coin();
        button.addEventListener('pointerdown', event => this._pointerDown(event, index));
        button.addEventListener('pointermove', event => this._pointerMove(event));
        button.addEventListener('pointerup', event => this._pointerUp(event));
        button.addEventListener('pointercancel', () => this._cancelDrag());
        button.addEventListener('lostpointercapture', () => { if (this.drag?.index === index) this._cancelDrag(); });
        button.addEventListener('click', event => { if (!(event.detail > 0 && performance.now() < this.ignoreClickUntil)) this._selectCoin(index); });
        this.moneyLayer.append(button); return button;
      });
      this.refusalZone.addEventListener('click', () => { if (!this.busy && this.selected !== null) this._refuse(this.selected, true); });
      this.market.addEventListener('click', () => { if (!this.options.automatic && !this.busy && !this._introComplete() && this.selected !== null) this._invest(this.selected); });
      this.homeTarget.addEventListener('click', () => { if (!this.busy && this.selected !== null && this.state.refused[this.selected]) this._refuse(this.selected, false); });
      this.keyHandler = event => { if (event.key === 'Escape' && (this.drag || this.selected !== null)) { event.preventDefault(); this._cancelDrag(); this._announce(T('Cancelled.','已取消。')); } };
      this.visibilityHandler = () => this.setPaused(document.hidden, 'visibility');
      this.blurHandler = () => { this._cancelDrag(); this.setPaused(true, 'blur'); };
      this.focusHandler = () => this.setPaused(false, 'blur');
      this.resizeHandler = () => this._layout();
      document.addEventListener('keydown', this.keyHandler); document.addEventListener('visibilitychange', this.visibilityHandler);
      window.addEventListener('blur', this.blurHandler); window.addEventListener('focus', this.focusHandler); window.addEventListener('resize', this.resizeHandler);
      this.setRefusalMode(this.refusalMode); this.render(this.state);
    }
    _createSeller(index) {
      const button = document.createElement('span'); button.className = 'trade-seller';
      button.tabIndex=-1;button.setAttribute('aria-hidden','true');button.innerHTML = Art.character('seller', 'neutral');
      button.style.visibility='hidden';button.style.left='0px';button.style.top='0px';
      this.sellerLayer.append(button); return button;
    }
    setMarket(price) {
      if (this.destroyed || this.busy) return false;
      const amount = clamp(Number(price) || 0, 0, 500);
      this.marketPrice = amount;
      this.stage.dataset.marketPrice = amount;this._updateCandidates();this._marketAccess();return true;
    }
    _ensureSellers(count){
      while (this.sellers.length > count) this.sellers.pop().remove();
      while (this.sellers.length < count) {
        this.sellers.push(this._createSeller(this.sellers.length));
      }
      this.sellerCount=count;this.stage.dataset.crowdSize=String(count);
      this.stage.classList.toggle('has-crowd',count>4);
      const width=this.stage.clientWidth||900,stageHeight=this.stage.clientHeight||340,base=width<600?Math.min(48,width*.12):68;
      let size=base;this.crowdPositions=[];
      if(count>4){
        const mw=this.market.offsetWidth||(width<600?58:96),mh=this.market.offsetHeight||106,pool=this.stage.clientWidth?this._marketPoint():{x:width*.745,y:stageHeight*.5+mh*.12},left=width*.42+16,right=pool.x+mw*.3,top=29,bottom=stageHeight-12;
        const marketTop=pool.y-mh*.62-8,marketBottom=pool.y+mh*.38+35,zone=this.refusalMode&&!this.refusalZone.hidden&&this.stage.clientWidth?this._sceneRect(this.refusalZone):null,stage=this._sceneRect(this.stage);
        let places=[];
        do{
          const height=size*75/68,columns=Math.max(1,Math.floor((right-left)/(size*1.16))),rows=Math.max(1,Math.floor((bottom-top)/(height*1.16)));
          places=[];
          for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
            const x=left+(column+.5)*(right-left)/columns,y=top+(row+.5)*(bottom-top)/rows;
            if(x+size/2>pool.x-mw/2-8&&y+height/2>marketTop&&y-height/2<marketBottom)continue;
            if(zone&&x+size/2>zone.left-stage.left-5&&x-size/2<zone.right-stage.left+5&&y+height/2>zone.top-stage.top-5&&y-height/2<zone.bottom-stage.top+5)continue;
            places.push({x,y});
          }
          if(places.length<count)size*=.88;
        }while(places.length<count);
        places.sort((a,b)=>Math.hypot(a.x-pool.x,a.y-pool.y)-Math.hypot(b.x-pool.x,b.y-pool.y));this.crowdPositions=places.slice(0,count);
      }
      this.stage.style.setProperty('--hunter-size',`${size}px`);
      this.sellers.forEach(seller=>{seller.style.width=`${size}px`;seller.style.height=`${size*75/68}px`;});
    }
    setParameters(price,regulation){
      this.marketPrice=clamp(Number(price)||0,0,500);this.marketRegulation=clamp(Number(regulation)||0,0,500);
      this.stage.dataset.marketPrice=String(this.marketPrice);this.stage.dataset.regulation=String(this.marketRegulation);
      const batch=this.pending;
      if(batch?.dynamic){if(!batch.fundingClosed&&!this.options.intro)batch.livePrice=this.marketPrice;batch.liveRegulation=this.options.intro?0:this.marketRegulation;}
      this._updateCandidates();this._paintBuyers();this._updateLiveFence();
      return {price:this.marketPrice,regulation:this.marketRegulation,fundingOpen:Boolean(batch?.dynamic&&!batch.fundingClosed)};
    }
    previewParameters(price,regulation,{baseState=this.state,turn=0}={}){
      if(this.destroyed||this.busy||this.options.intro)return null;
      price=clamp(Number(price)||0,0,500);regulation=clamp(Number(regulation)||0,0,500);
      // Project a copy through the same rules. No money, life, or trial state is committed.
      const plan=window.TradeRules.marketWave(this._copy(baseState),price,regulation,turn);
      const summary={price,regulation,funds:plan.fundedBalance,hunters:plan.entries.length,blocked:plan.entries.filter(entry=>entry.kind==='blocked').length,entering:plan.entries.filter(entry=>entry.kind==='traded').length};
      if(!this.parameterPreview){
        const layer=document.createElement('div');layer.className='trade-parameter-preview';layer.setAttribute('aria-hidden','true');
        layer.innerHTML=`<div class="trade-market trade-preview-market"><span class="trade-market-coins"></span><svg class="trade-market-bowl" viewBox="0 0 110 54"><path d="M7 13Q28 4 57 7Q85 5 103 14L95 43Q55 52 15 43Z" fill="#fff" stroke="#333" stroke-width="2.8" stroke-linejoin="round"/><path d="M8 14Q50 24 102 14M18 45Q56 51 91 46" fill="none" stroke="#333" stroke-width="2" stroke-linecap="round"/></svg><span class="trade-market-balance"></span></div><div class="trade-live-fence trade-preview-fence">${this.liveFence.innerHTML}</div><div class="trade-preview-hunters"></div>`;
        this.stage.append(layer);this.parameterPreview={layer,market:layer.querySelector('.trade-preview-market'),coins:layer.querySelector('.trade-market-coins'),balance:layer.querySelector('.trade-market-balance'),fence:layer.querySelector('.trade-preview-fence'),hunters:layer.querySelector('.trade-preview-hunters'),actors:[]};
        this.root.classList.add('has-parameter-preview');
      }
      const preview=this.parameterPreview;preview.plan=plan;preview.summary=summary;
      preview.market.classList.toggle('is-funded',summary.funds>0);preview.balance.textContent=String(summary.funds);
      if(preview.funds!==summary.funds){this._paintMoneyStack(preview.coins,summary.funds);preview.funds=summary.funds;}
      preview.fence.hidden=regulation===0;preview.fence.style.setProperty('--fence-gap',`${94-regulation/500*74}%`);
      while(preview.actors.length>summary.hunters)preview.actors.pop().remove();
      while(preview.actors.length<summary.hunters){
        const actor=document.createElement('span');actor.className='trade-preview-hunter';
        actor.innerHTML=`<span class="trade-preview-figure">${Art.character('seller','neutral')}</span><span class="trade-preview-impact"><svg viewBox="0 0 32 42"><path d="M12 8L20 15M5 21H17M12 35L20 28" fill="none" stroke="#497b96" stroke-width="4" stroke-linecap="round"/></svg></span>`;
        preview.hunters.append(actor);preview.actors.push(actor);
      }
      preview.actors.forEach((actor,index)=>{actor.dataset.outcome=plan.entries[index].kind;});
      for(const [key,value] of Object.entries(summary))this.stage.dataset['preview'+key[0].toUpperCase()+key.slice(1)]=String(value);
      this._layoutParameterPreview();
      this.status.dataset.preview='true';this._announce(T(`Preview: ${summary.funds} coins, ${summary.hunters} poachers, ${summary.blocked} blocked. No lives have been taken.`,`预览：市场 ${summary.funds} 示意币，${summary.hunters} 名偷猎者，其中 ${summary.blocked} 名被拦下。尚未捕获任何生命。`));
      return summary;
    }
    _layoutParameterPreview(){
      const preview=this.parameterPreview;if(!preview)return;
      const width=this.stage.clientWidth||900,height=this.stage.clientHeight||460,field=this._sceneRect(this.grid),stage=this._sceneRect(this.stage),pool=this._marketPoint(),count=preview.actors.length;
      const fieldRight=field.right-stage.left,top=field.top-stage.top,fieldHeight=field.height||height*.84,zoneWidth=Math.max(40,pool.x-fieldRight-22),zoneHeight=Math.max(60,fieldHeight*.8);
      let size=Math.min(width<600?Math.min(44,width*.112):68,zoneWidth/1.4),columns=1;
      // All model entrants are shown; crowded previews shrink to fit instead of capping counts.
      while(count){columns=Math.max(1,Math.floor(zoneWidth/(size*1.2)));if(Math.ceil(count/columns)*size*1.2<=zoneHeight)break;size*=.88;}
      preview.actors.forEach((actor,index)=>{
        const rows=Math.ceil(count/columns),row=Math.floor(index/columns),column=index%columns;
        const gatherX=Math.max(fieldRight+size/2+12,count<=4?pool.x-size*1.55:fieldRight+size*.75+(column+.5)*zoneWidth/columns);
        const gatherY=count<=4?pool.y+(index-(count-1)/2)*size*1.3:top+fieldHeight*.1+(row+.5)*zoneHeight/rows;
        const edgeX=fieldRight+size/2+12,edgeY=top+(index+.5)/Math.max(1,count)*fieldHeight;
        // A preview shows interest and possible interception, never a pretend capture.
        const points={startX:gatherX,startY:-size,gatherX,gatherY,edgeX,edgeY,hitX:edgeX-6,endX:gatherX,endY:gatherY,outX:gatherX,outY:gatherY};
        for(const [key,value] of Object.entries(points))actor.style.setProperty('--preview-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),`${value}px`);
        actor.style.width=`${size}px`;actor.style.height=`${size*130/120}px`;actor.style.setProperty('--preview-delay',`${-((index*.43+.2)%2).toFixed(2)}s`);
      });
    }
    clearParameterPreview(){
      const preview=this.parameterPreview;if(!preview)return;
      preview.layer.remove();this.parameterPreview=null;this.root.classList.remove('has-parameter-preview');
      for(const name of ['Price','Regulation','Funds','Hunters','Blocked','Entering'])delete this.stage.dataset['preview'+name];
      if(this.status.dataset.preview){delete this.status.dataset.preview;this.status.textContent='';}
    }
    _setActiveHunters(count){this.stage.dataset.activeHunters=String(Math.max(0,count));this.options.onActivity?.({hunters:Number(this.stage.dataset.activeHunters),funds:this.poolFunds});}
    _updateLiveFence(){
      if(!this.liveFence)return;const regulation=this.options.intro?0:this.marketRegulation;
      this.liveFence.hidden=regulation===0;this.liveFence.dataset.regulation=String(regulation);this.liveFence.style.setProperty('--fence-gap',`${94-regulation/500*74}%`);
    }
    _boundaryY(y){
      const field=this._sceneRect(this.grid),stage=this._sceneRect(this.stage),height=field.height||this.grid.clientHeight,lane=clamp(Math.floor((y-field.top+stage.top)/height*4),0,3);
      return field.top-stage.top+(lane+.5)*height/4;
    }
    _introComplete() { return Boolean(this.options.intro && this.state.completed >= 1); }
    _recruitCount(balance=this.poolFunds,population=this.state.population,price=this.pending?.state.marketPrice??this.state.marketPrice??100){
      return window.TradeRules.recruitCount(balance,population,{intro:Boolean(this.options.intro),price});
    }
    _updateCandidates(){
      this.candidateCount=this._recruitCount();this.stage.dataset.candidateHunters=String(this.candidateCount);this.stage.dataset.hunterCount=String(this.candidateCount);
      if(this.poolFunds===0&&!this.busy&&!this.pending)this.stage.dataset.activeHunters='0';
      this.options.onActivity?.({hunters:Number(this.stage.dataset.activeHunters||0),funds:this.poolFunds});
    }
    setRecoveryMode(value){this.recoveryMode=Boolean(value);this.root.classList.toggle('is-recovery-mode',this.recoveryMode);this._marketAccess();this._paintBuyers();}
    _marketAccess() {
      if(!this.market)return;
      this.market.disabled=this.busy||this.recoveryMode||Boolean(this.options.automatic)||this._introComplete()||this.state.population===0;
      this.market.tabIndex=this.options.automatic?-1:0;
      this.market.setAttribute('aria-label',this._introComplete()?T('Market: gift delivered','市场：礼物已交付'):T(`Market: ${this.poolFunds} coins.${this.options.automatic?'':' Add the selected coin.'}`,`市场：${this.poolFunds} 示意币。${this.options.automatic?'':'投入选中的金币。'}`));
    }
    _marketPoint() { const point=this._point(this.market); return {x:point.x,y:point.y+this.market.offsetHeight*.12}; }
    _setPoolFunds(value) {
      const previous=this.poolFunds;this.poolFunds=Math.max(0,Number(value)||0);this.market.dataset.funds=String(this.poolFunds);
      this._updateCandidates();
      this.market.classList.toggle('is-funded',this.poolFunds>0);this.marketCoins.innerHTML='';
      this.marketBalanceLabel.textContent=String(this.poolFunds);
      this.market.setAttribute('aria-label',T(`Market: ${this.poolFunds} coins.${this._introComplete()?' Gift delivered.':this.options.automatic?'':' Add the selected coin.'}`,`市场：${this.poolFunds} 示意币。${this._introComplete()?'礼物已交付。':this.options.automatic?'':'投入选中的金币。'}`));
      this._paintMoneyStack(this.marketCoins,this.poolFunds);
      if(this.poolFunds>previous&&this.pending&&this.busy){
        const p=this._point(this.market);
        this._ink('deposit',p.x,p.y+this.market.offsetHeight*.15,Math.min(116,this.market.offsetWidth*1.2));
      }
      if(previous!==this.poolFunds&&this.pending?.dynamic)this._animate(this.marketBalanceLabel,[{opacity:.5},{opacity:1}],180);
    }
    _paintMoneyStack(container,funds){
      container.innerHTML='';
      const intro=Boolean(this.options.intro),count=Math.min(90,Math.ceil(funds/(intro?100:50))),rows=Math.ceil(count/5),stackHeight=Math.min(intro?44:66,Math.max(24,(container.clientHeight||76)-(this.market.offsetWidth<=60?18:22)-6)),step=Math.min(intro?8:11,stackHeight/Math.max(1,rows-1));
      for(let i=0;i<count;i++){
        const coin=document.createElement('span');coin.className='trade-market-coin';coin.innerHTML=Art.coin();
        const row=Math.floor(i/5),columns=Math.min(5,count-row*5);
        coin.style.left=`${50+(i%5-(columns-1)/2)*17+(row%2?2:0)}%`;coin.style.bottom=`${3+row*step}px`;coin.style.setProperty('--coin-tilt',`${(i*17)%19-9}deg`);
        container.append(coin);
      }
    }
    _copy(state) {
      const copy = { ...state }; copy.population = clamp(Math.floor(Number(state.population) || 0), 0, 40);copy.marketBalance=Math.max(0,Number(state.marketBalance)||0);copy.totalBorn=Math.max(0,Math.floor(Number(state.totalBorn)||0));copy.birthCarry=Number(state.birthCarry)||0;
      const count = Math.max(this.buyerCount, state.received?.length || 0, state.refused?.length || 0);
      copy.received = Array.from({ length: count }, (_, i) => Math.max(0, Math.floor(Number(state.received?.[i]) || 0)));
      copy.refused = Array.from({ length: count }, (_, i) => Boolean(state.refused?.[i])); return copy;
    }
    render(state) { if (!this.destroyed) { this.cancel(); this._applyState(state); } }
    _applyState(state,syncFocus=true) {
      if((state.totalBorn||0)<(this.state.totalBorn||0)||(state.totalCaptured||0)<(this.state.totalCaptured||0)){this.lifeMemories.forEach(memory=>memory.node.remove());this.lifeMemories=[];}
      this.state = this._copy(state); this.cells.forEach((cell, index) => this._paintCell(cell, index < this.state.population));
      this._setPoolFunds(this.state.marketBalance);this._populationLabel(); this._paintBuyers(); this._layout(); this._marketAccess();
      if(syncFocus)this._syncFinalFocus();
    }
    _paintCell(cell, alive) {
      const unchanged=alive?!cell.classList.contains('is-empty')&&Boolean(cell.querySelector('.trade-life-figure')):cell.classList.contains('is-empty');
      cell.classList.toggle('is-empty',!alive);if(!alive)cell.classList.remove('is-walking','is-fleeing','is-newborn');
      if(unchanged)return;
      cell.innerHTML=alive?`<span class="trade-life-growth"><span class="trade-life-figure">${Art.character('life')}</span></span>`:emptyLife;
    }
    setActive(value) { this.active = Boolean(value);if(!this.active){this.clearParameterPreview();this._clearFinalFocus();} this.roaming.setActive(value); this.setPaused(!value, 'inactive');if(this.active)this._syncFinalFocus(); }
    setPaused(value, reason = 'manual') {
      if (value) this.pauseReasons.add(reason); else this.pauseReasons.delete(reason);
      const paused = this.pauseReasons.size > 0;
      if (paused === this.paused) return;
      this.paused = paused; this.root.classList.toggle('is-paused', paused); this.stage.dataset.paused = String(paused);
      this.roaming.setPaused(paused);
      const now = performance.now();
      for (const animation of this.animations) { if (paused) animation.pause(); else animation.play(); }
      this._syncCamera();
      for (const [task] of this.waits) {
        if (paused && task.timer !== null) { window.clearTimeout(task.timer); task.remaining = Math.max(0, task.remaining - (now - task.started)); task.timer = null; }
        else if (!paused) this._startWait(task);
      }
      for (const task of this.motionTasks) {
        if (paused) { window.cancelAnimationFrame(task.id); task.id = null; task.previous = null; }
        else if (task.id === null) task.id = window.requestAnimationFrame(task.tick);
      }
    }
    _populationLabel() {
      this.grid.style.setProperty?.('--spring', String(.16+.84*Math.min(1,this.state.population/40)));
      this.grid.setAttribute('aria-label',this.state.totalBorn?T(`Lives in the wild: ${this.state.population}. Lost: ${this.state.totalCaptured}. Born: ${this.state.totalBorn}.`,`野外还有 ${this.state.population} 个生命，累计失去 ${this.state.totalCaptured} 个，新生 ${this.state.totalBorn} 个。`):T(`Lives in the wild: ${this.state.population}. Empty spaces: ${40 - this.state.population}.`,`野外还有 ${this.state.population} 个生命，留下 ${40 - this.state.population} 处空缺。`));this.stage.dataset.totalBorn=String(this.state.totalBorn||0); }
    setRefusalMode(value) {
      this.cancel(); this.refusalMode = Boolean(value); this.stage.classList.toggle('has-refusal', this.refusalMode);
      this.refusalZone.hidden = !this.refusalMode||Boolean(this.options.automatic); this.homeTarget.hidden = !this.refusalMode||Boolean(this.options.automatic); this._paintBuyers(); this._layout();
    }
    _paintBuyers() {
      this.buyers?.forEach((buyer, index) => {
        const refused = this.state.refused[index], received = this.state.received[index], coin = this.coins?.[index];
        const introDone=this._introComplete();
        buyer.setAttribute('aria-hidden',String(!introDone));
        if(introDone){buyer.setAttribute('role','img');buyer.setAttribute('aria-label',T(`Buyer ${index + 1} received the gift.`,`买家 ${index + 1} 已收到礼物。`));}
        else{buyer.removeAttribute('role');buyer.removeAttribute('aria-label');}
        buyer.classList.toggle('has-refused', this.refusalMode && refused);
        if (coin) {
          coin.hidden=introDone;
          coin.classList.toggle('has-refused', this.refusalMode && refused); coin.classList.toggle('is-selected', this.selected === index);
          coin.setAttribute('aria-pressed', String(this.selected === index));
          coin.setAttribute('aria-label', T(`Buyer ${index + 1}’s coin${this.options.automatic ? (refused ? ': put away' : ': added to the market automatically') : this._introComplete() ? ': first trade complete' : refused ? ': put away; select to resume buying' : ': drag into the market, or select the coin then the market'}${received ? `. Products received: ${received}` : ''}`,`买家 ${index + 1} 的金币${this.options.automatic ? (refused ? '，已收起' : '，自动投入市场') : this._introComplete() ? '，第一笔交易已完成' : refused ? '，已收起；点击可恢复购买' : '，拖入市场，或先选金币再选市场'}${received ? `。已收到 ${received} 件制品` : ''}`));
          coin.disabled=this.busy||this.recoveryMode||Boolean(this.options.automatic)||this._introComplete();
          if(this.options.automatic)coin.tabIndex=-1;
        }
        const badge = buyer.querySelector('.trade-received'); badge.hidden = !received; badge.innerHTML = received ? Art.token() + (received > 1 ? `<span>${received}</span>` : '') : '';
      });
      if (this.withdrawnZone&&!this.refusalZone.hidden) {
        this.withdrawnZone.innerHTML = '';
        const indices = this.state.refused.slice(0, this.buyerCount).map((value, i) => value ? i : -1).filter(i => i >= 0);
        indices.forEach((index, position) => {
          const coin = document.createElement('span'); coin.className = 'trade-withdrawn'; coin.dataset.buyer = index; coin.innerHTML = Art.coin();
          const columns = Math.min(this.stage.clientWidth < 600 ? 2 : 3, indices.length), rows = Math.ceil(indices.length / columns), row = Math.floor(position / columns), rowCount = Math.min(columns, indices.length - row * columns);
          coin.style.left = `${(position % columns + .5) / rowCount * 100}%`; coin.style.top = `${(row + .5) / rows * 100}%`; this.withdrawnZone.append(coin);
        });
      }
      this.stage.classList.toggle('has-money-selected', this.selected !== null && !this.state.refused[this.selected]);
    }
    _sceneRect(el){
      // Camera transforms change viewport rectangles, never the simulation coordinates.
      const stage=this.stage.getBoundingClientRect(),box=el===this.stage?stage:el.getBoundingClientRect();
      const scale=this.finalFocus&&this.stage.clientWidth?stage.width/this.stage.clientWidth:1,safe=scale>0?scale:1;
      const left=stage.left+(box.left-stage.left)/safe,top=stage.top+(box.top-stage.top)/safe,width=box.width/safe,height=box.height/safe;
      return {left,top,width,height,right:left+width,bottom:top+height,x:left,y:top};
    }
    _cameraCenter(){
      const box=this.root.getBoundingClientRect(),viewportWidth=window.innerWidth||box.right,viewportHeight=window.innerHeight||box.bottom;
      const left=Math.max(0,box.left),right=Math.min(viewportWidth,box.right),top=Math.max(0,box.top),bottom=Math.min(viewportHeight,box.bottom);
      const screenX=viewportWidth/2>=left&&viewportWidth/2<=right?viewportWidth/2:(left+right)/2,screenY=viewportHeight/2>=top&&viewportHeight/2<=bottom?viewportHeight/2:(top+bottom)/2;
      return {x:screenX-box.left-(this.stage.offsetLeft||0),y:screenY-box.top-(this.stage.offsetTop||0),screenX,screenY};
    }
    _updateCamera(delta=0){
      if(!this.finalFocus||!this.cameraTarget||!this.root.contains(this.cameraTarget))return;
      this.cameraElapsed=Math.min(900,this.cameraElapsed+delta);this.cameraPoint=this._point(this.cameraTarget);this.cameraCenter=this._cameraCenter();
      const progress=this.cameraElapsed/900,ease=progress*progress*(3-2*progress),scale=1+.10*ease;
      const x=(this.cameraCenter.x-this.cameraPoint.x*scale)*ease,y=(this.cameraCenter.y-this.cameraPoint.y*scale)*ease;
      this.cameraPosition={x,y,scale};this.cameraTransform=`translate(${x.toFixed(3)}px,${y.toFixed(3)}px) scale(${scale.toFixed(6)})`;this.stage.style.transform=this.cameraTransform;
    }
    _syncCamera(){
      if(!this.finalFocus||!this.active||this.paused||!this.cameraTarget){window.cancelAnimationFrame(this.cameraFrame);this.cameraFrame=null;this.cameraPrevious=null;return;}
      if(this.cameraFrame!==null)return;
      this.cameraFrame=window.requestAnimationFrame(time=>{
        this.cameraFrame=null;if(!this.finalFocus||!this.active||this.paused||!this.cameraTarget)return;
        const delta=this.cameraPrevious===null?0:Math.max(0,time-this.cameraPrevious);this.cameraPrevious=time;
        this._updateCamera(delta);this._syncCamera();
      });
    }
    _followSubject(node,kind){
      if(!this.finalFocus)return;
      if(!node)this._updateCamera();this.cameraTarget=node;this.cameraSubject=kind;
      if(node)this._updateCamera();this._syncCamera();
    }
    _syncFinalFocus(){
      if(!this.pressureView||!this.active)return;
      if(this.state.population>1){this._clearFinalFocus();return;}
      if(this.state.population!==1||this.finalFocus)return;
      this.finalFocus=true;this.root.classList.add('is-final-focus');this.stage.style.transformOrigin='0 0';this.cameraElapsed=reduced.matches?900:0;this.cameraPrevious=null;
      this._followSubject(this.cells[0],'life');
    }
    _clearFinalFocus(){
      this.finalFocus=false;this.root.classList.remove('is-final-focus');
      window.cancelAnimationFrame(this.cameraFrame);this.cameraFrame=null;this.cameraTarget=null;this.cameraSubject=null;this.cameraPoint=null;this.cameraCenter=null;this.cameraElapsed=0;this.cameraPrevious=null;this.cameraPosition={x:0,y:0,scale:1};
      if(this.stage){this.stage.style.transform='';this.stage.style.transformOrigin='';}
      this.feedbackLayer?.querySelectorAll('.is-focus-subject').forEach(node=>node.classList.remove('is-focus-subject'));
    }
    _focusSubject(node,pending){if(this.finalFocus&&pending?.batch.finale)node.classList.add('is-focus-subject');return node;}
    _point(el) { const box = this._sceneRect(el), stage = this._sceneRect(this.stage); return { x: box.left + box.width / 2 - stage.left, y: box.top + box.height / 2 - stage.top }; }
    _home(index) { return { x: this.stage.clientWidth * .90, y: this.stage.clientHeight * (this.buyerCount === 1 ? .50 : .21 + index / (this.buyerCount - 1) * .61) }; }
    _coinHome(index) { const home = this._home(index), buyer = this.buyers[index]; return { x: Math.min(home.x + buyer.offsetWidth * .60, this.stage.clientWidth - (this.coins?.[index]?.offsetWidth || 44) / 2 - 1), y: home.y - buyer.offsetHeight * .10 }; }
    _receiptPoint(index) { const home = this._home(index), buyer = this.buyers[index]; return { x: home.x - buyer.offsetWidth * .45, y: home.y + buyer.offsetHeight * .05 }; }
    _layout() {
      if (!this.stage || this.destroyed) return;
      this.roaming?.resize();this._updateLiveFence();
      if(this.finalFocus&&!this.paused)this._updateCamera();
      this.lifeMemories?.forEach(memory=>{memory.node.style.transform=pose(memory.x*this.roaming.width,memory.y*this.roaming.height);memory.node.style.width=`${this.cells[0].offsetWidth}px`;memory.node.style.height=`${this.cells[0].offsetHeight}px`;});
      this.sellers?.forEach((button, index) => {
        button.style.left='0px';button.style.top='0px';
        if(button.style.visibility!=='visible')button.style.transform=pose(this.stage.clientWidth*.60,-button.offsetHeight-12);
      });
      this.buyers?.forEach((buyer, index) => {
        const home = this._home(index); buyer.style.transform = pose(home.x, home.y);
        if (this.coins?.[index] && this.drag?.index !== index && !(this.busy && this.pending?.entries.some(entry => entry.buyerIndex === index))) {
          const hand = this._coinHome(index); this.coins[index].style.transform = pose(hand.x, hand.y); this.coins[index].style.opacity = '';
        }
      });
      if (this.hint && this.buyers?.length) {
        this.hint.hidden = this.options.automatic || this.hintUsed || this.state.population === 0 || this._introComplete();
        const hand = this._coinHome(this.refusalMode ? this.buyerCount - 1 : this.sellerCount === 1 ? Math.floor(this.buyerCount / 2) : 0);
        const left = this.refusalMode ? this._point(this.refusalZone).x : this._marketPoint().x;
        this.hint.style.left = `${left}px`; this.hint.style.top = `${hand.y}px`; this.hint.style.width = `${Math.max(35, hand.x - left)}px`;
      }
      this._layoutParameterPreview();
    }
    _selectCoin(index) {
      if (this.options.automatic || this.destroyed || this.drag || this.busy || this.recoveryMode || this._introComplete()) return;
      this.hintUsed = true; this.hint.hidden = true;
      if (this.refusalMode && this.state.refused[index]) { this._refuse(index, false); return; }
      this.selected = this.selected === index ? null : index; this._clearHover(); this.stage.classList.remove('needs-home'); this._paintBuyers();
      if (this.selected !== null) this._announce(T(`Buyer ${index + 1}’s coin selected. Select the market to add it.`,`已选中买家 ${index + 1} 的金币。选择市场即可投入。`));
    }
    _pointerDown(event, index) {
      if (this.options.automatic || this.destroyed || this.busy || this.recoveryMode || this.drag || this._introComplete() || event.button !== 0 || event.isPrimary === false) return;
      this._stopEffects(); const button = this.coins[index], center = this._point(button), stage = this._sceneRect(this.stage), wasSelected = this.selected === index;
      this.selected = index; this.hintUsed = true; this.hint.hidden = true;
      this.drag = { index, id: event.pointerId, startX: event.clientX, startY: event.clientY, grabX: event.clientX - stage.left - center.x, grabY: event.clientY - stage.top - center.y, active: false, point: center, wasSelected };
      this.stage.classList.toggle('needs-home', this.state.refused[index]); this._paintBuyers(); button.focus({ preventScroll: true }); button.setPointerCapture(event.pointerId);
    }
    _inside(el, x, y) { if (el.hidden) return false; const b = el.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; }
    _target(index, x, y) {
      if (this.refusalMode && this._inside(this.refusalZone, x, y)) return { kind: 'refusal', el: this.refusalZone };
      if (this.state.refused[index]) return this.refusalMode && this._inside(this.homeTarget, x, y) ? { kind: 'home', el: this.homeTarget } : null;
      return this.state.population>0&&this._inside(this.market,x,y)?{kind:'market',el:this.market}:null;
    }
    _pointerMove(event) {
      const drag = this.drag; if (!drag || event.pointerId !== drag.id) return;
      if (!drag.active && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      event.preventDefault(); drag.active = true; const stage = this._sceneRect(this.stage);
      drag.point = { x: event.clientX - stage.left - drag.grabX, y: event.clientY - stage.top - drag.grabY };
      this.coins[drag.index].classList.add('is-dragging'); this.coins[drag.index].style.transform = pose(drag.point.x, drag.point.y, 1.13, -7);
      this._clearHover(); this._target(drag.index, event.clientX, event.clientY)?.el.classList.add('drop-ready');
    }
    _pointerUp(event) {
      const drag = this.drag; if (!drag || event.pointerId !== drag.id) return;
      const target = drag.active ? this._target(drag.index, event.clientX, event.clientY) : null;
      this.drag = null; this.ignoreClickUntil = performance.now() + 500; this.coins[drag.index].classList.remove('is-dragging');
      try { this.coins[drag.index].releasePointerCapture(event.pointerId); } catch (_) {} this._clearHover();
      if (!drag.active) { this.selected = drag.wasSelected ? drag.index : null; this._selectCoin(drag.index); this._layout(); return; }
      if (target?.kind === 'market') this._invest(drag.index, drag.point);
      else if (target?.kind === 'refusal') this._refuse(drag.index, true, drag.point);
      else if (target?.kind === 'home') this._refuse(drag.index, false, drag.point);
      else { this.selected = null; this.stage.classList.remove('needs-home'); this._paintBuyers(); this._returnCoin(drag.index, drag.point); }
    }
    _clearHover() { [this.market, this.refusalZone, this.homeTarget].filter(Boolean).forEach(el => el.classList.remove('drop-ready')); }
    _timeScale() { return this.pending?.timeScale ?? 1; }
    _startWait(task) {
      if (this.paused || task.timer !== null || !this.waits.has(task)) return;
      task.started = performance.now();
      task.timer = window.setTimeout(() => { this.waits.delete(task); task.timer = null; task.resolve(true); }, task.remaining);
    }
    _wait(duration) {
      return new Promise(resolve => {
        const task = { timer: null, started: 0, remaining: Math.max(0, duration * (this.options.automatic ? .72 : 1) * this._timeScale()), resolve };
        this.waits.set(task, resolve); this._startWait(task);
      });
    }
    async _animate(el, frames, duration = 300, { delay = 0, remove = false, easing = 'ease-in-out' } = {}) {
      const epoch = this.feedbackEpoch, end = frames[frames.length - 1]; let completed = false;
      if (reduced.matches) completed = await this._wait(duration + delay);
      else {
        const timeScale=this._timeScale();
        const animation = el.animate(frames, { duration:duration * (this.options.automatic ? .72 : 1) * timeScale, delay:delay * timeScale, easing, fill: 'both' }); this.animations.add(animation); if (this.paused) animation.pause();
        try { await animation.finished; completed = true; } catch (_) {} this.animations.delete(animation); animation.cancel();
      }
      if (!completed || epoch !== this.feedbackEpoch || this.destroyed) return false;
      if (remove) el.remove(); else for (const key of ['transform', 'opacity']) if (end[key] !== undefined) el.style[key] = end[key]; return true;
    }
    _returnCoin(index, from) { const to = this._coinHome(index); this._animate(this.coins[index], [{ transform: pose(from.x, from.y, 1.05) }, { transform: pose(to.x, to.y) }], 220); }
    _setBusy(value) {
      if (this.busy === value) return; this.busy = value; this.stage.classList.toggle('is-busy', value); this.stage.setAttribute('aria-busy', String(value));
      [...this.coins, this.refusalZone, this.homeTarget].forEach(button => { button.disabled = value || this.recoveryMode || Boolean(this.options.automatic) || this._introComplete(); }); this._marketAccess(); this.options.onBusyChange?.(value);
    }
    _publish(state) { this.options.onVisualState?.(this._copy(state)); }
    _current(entry) { return Boolean(entry && this.pending === entry.batch); }
    _ink(kind,x,y,span){
      if(reduced.matches||!this.active||this.paused||this.finalFocus||this.destroyed||!this.pending||
        !Number.isFinite(x+y+span)||this._timeScale()<.28||this.feedbackLayer.childElementCount>48)return;
      const bit=document.createElement('span');
      bit.className='field-ink';bit.style.width=span+'px';
      bit.innerHTML='<svg aria-hidden="true" viewBox="-36 -36 72 72" fill="none" stroke-linecap="round" stroke-width="2.8">'+marks[kind]+'</svg>';
      this.feedbackLayer.append(bit);
      const dust=kind==='dust',dy=dust?5:kind==='birth'?14:4;
      this._animate(bit,[{transform:pose(x,y,.56),opacity:0},{transform:pose(x,y-dy*.3,1),opacity:dust ? .6 : 1,offset:.3},{transform:pose(x,y-dy,1.26),opacity:0}],dust?310:kind==='birth'?820:550,{remove:true,easing:'ease-out'});
    }
    _phase(entry, phase) {
      if(phase==='blocked'&&entry.hunter)this._ink('stop',entry.hunter.x-entry.width*.43,entry.hunter.y,Math.min(68,entry.width*1.4));
      entry.phase=phase; if(entry.actor)entry.actor.dataset.phase=phase; this.stage.dataset.phase=phase; this.options.onPhase?.(phase); }
    _intermediate(pending) {
      const batch=pending.batch;if(this.pending!==batch)return;
      const next = this._copy(batch.before),lifted=batch.entries.reduce((sum,entry)=>sum+entry.lifted,0);
      next.marketBalance=this.poolFunds;
      if(batch.dynamic){next.attempts=batch.state.attempts;next.blockCarry=batch.state.blockCarry;next.marketPrice=batch.state.marketPrice;}
      next.population=batch.before.population-lifted; next.totalCaptured=(batch.before.totalCaptured||0)+lifted;
      next.blocked=(batch.before.blocked||0)+batch.entries.filter(entry=>entry.intercepted).length;
      for(const entry of batch.entries){next.received[entry.buyerIndex]+=entry.delivered;if(entry.delivered)next.completed=(next.completed||0)+1;}
      this.state = next; this._populationLabel(); this._paintBuyers(); this._publish(next);
      this._syncFinalFocus();
    }
    _runMotion(step) {
      // Capture the batch's pace once. Pausing still freezes real elapsed time.
      const timeScale=this._timeScale();
      return new Promise(resolve => {
        const task = { id: null, resolve, previous: null, elapsed: 0, tick: null }; this.motionTasks.add(task);
        task.tick = time => {
          task.id = null;
          if (!this.motionTasks.has(task) || this.paused) return;
          const delta = task.previous === null ? 0 : Math.max(0, time - task.previous); task.previous = time; task.elapsed += delta;
          if (step(task.elapsed / 1000 / timeScale, Math.min(delta / 1000, .05) / timeScale)) { this.motionTasks.delete(task); resolve(true); }
          else task.id = window.requestAnimationFrame(task.tick);
        };
        if (!this.paused) task.id = window.requestAnimationFrame(task.tick);
      });
    }
    _placeHunter(pending, x, y) {
      x = clamp(x, pending.width / 2, this.stage.clientWidth - pending.width / 2); y = clamp(y, pending.height / 2, this.stage.clientHeight - pending.height / 2);
      if(!reduced.matches&&!this.finalFocus&&(pending.phase==='pursuit'||pending.phase==='retreat')){
        const now=performance.now();
        if(!pending.print||now-pending.print.time>125&&Math.hypot(x-pending.print.x,y-pending.print.y)>14){
          this._ink('dust',x+Math.sign(pending.hunter.x-x)*pending.width*.32,y+pending.height*.43,Math.min(64,pending.width*1.2));
          pending.print={x,y,time:now};
        }
      }
      pending.hunter.x = x; pending.hunter.y = y; pending.actor.style.transform = pose(x, y);
      const field = this._sceneRect(this.grid), stage = this._sceneRect(this.stage);
      if(pending.kind==='traded')this.roaming.setThreat({ x: x - field.left + stage.left, y: y - field.top + stage.top, target: pending.target },pending);
      if(this.finalFocus&&!this.paused)this._updateCamera();
    }
    async _walkHunter(pending, to, duration, minimumDuration=0) {
      const from = { ...pending.hunter }; pending.actor.classList.add('is-running');duration*=this.options.automatic ? .65 : 1;
      duration=Math.max(duration,minimumDuration/this._timeScale());
      if (reduced.matches) { this._placeHunter(pending, to.x, to.y); return await this._wait(Math.max(pending.batch.finale?duration/(this.options.automatic?.72:1):100,minimumDuration/((this.options.automatic?.72:1)*this._timeScale()))) && this._current(pending); }
      const moved = await this._runMotion(elapsed => {
        if (!this._current(pending)) return true;
        const t = Math.min(1, elapsed * 1000 / duration), ease = t * t * (3 - 2 * t);
        this._placeHunter(pending, from.x + (to.x - from.x) * ease, from.y + (to.y - from.y) * ease); return t === 1;
      });
      pending.actor.classList.remove('is-running'); return moved && this._current(pending);
    }
    async _pursue(pending, index) {
      this._phase(pending,'pursuit'); pending.target = index; pending.actor.classList.add('is-running');
      if (reduced.matches) {
        const target = this._point(this.cells[index]); this._placeHunter(pending, target.x + 22, target.y);
        return await this._wait(pending.batch.finale?850/(this.options.automatic?.72:1):160) && this._current(pending);
      }
      const reached = await this._runMotion((elapsed, dt) => {
        if (!this._current(pending)) return true;
        const target = this._point(this.cells[index]), hunter = pending.hunter, dx = target.x - hunter.x, dy = target.y - hunter.y, distance = Math.hypot(dx, dy);
        const reach = Math.max(17, this.cells[index].offsetWidth * .65);
        const minimum=pending.batch.finale?.85:this.options.automatic ? .22 : .35;
        if (distance <= reach + 1 && elapsed > minimum) return true;
        const speed = pending.batch.finale?Math.min(440,220+elapsed*80):Math.min(this.options.automatic?850:620, (this.options.intro ? 240 : this.options.automatic?460:320) + elapsed * 100), travel = Math.min(Math.max(0, distance - reach), speed * dt);
        this._placeHunter(pending, hunter.x + dx / Math.max(1, distance) * travel, hunter.y + dy / Math.max(1, distance) * travel);
        return elapsed > minimum && Math.hypot(target.x - hunter.x, target.y - hunter.y) <= reach + 1;
      });
      pending.actor.classList.remove('is-running'); return reached && this._current(pending);
    }
    _netPose(point,net,scale=1,angle=6) {
      // Art.net's hoop is centred at (44,54), not at the (50,48) viewport centre.
      // Align the actual hoop, including rotation, scale and SVG letterboxing.
      const width=Number.parseFloat(net.style.width)||net.offsetWidth||50,height=Number.parseFloat(net.style.height)||net.offsetHeight||48;
      const unit=Math.min(width/100,height/96),radians=angle*Math.PI/180;
      const dx=(-6*Math.cos(radians)-6*Math.sin(radians))*unit*scale;
      const dy=(-6*Math.sin(radians)+6*Math.cos(radians))*unit*scale;
      return pose(point.x-dx,point.y-dy,scale,angle);
    }
    async _throwNet(pending,index,net,{from,duration,startScale=.5,startAngle=-25,endAngle=6,fade=false,moveHunter}={}) {
      const seconds=duration*(this.options.automatic?.72:1)/1000;
      net.style.transform=this._netPose(from,net,startScale,startAngle);
      if(fade)net.style.opacity='0';
      const frame=progress=>{
        if(!this._current(pending))return false;
        const target=this._point(this.cells[index]),ease=progress*progress*(3-2*progress);
        moveHunter?.(target,ease);
        const head={x:from.x+(target.x-from.x)*ease,y:from.y+(target.y-from.y)*ease};
        net.style.transform=this._netPose(head,net,startScale+(1-startScale)*ease,startAngle+(endAngle-startAngle)*ease);
        if(fade)net.style.opacity=String(ease);
        // Roaming stays active through the throw. Lock the same, current target
        // only on the frame where the hoop reaches it; never snap after a miss.
        if(progress===1&&Math.hypot(head.x-target.x,head.y-target.y)<.5){
          this.roaming.hold(index);return true;
        }
        return false;
      };
      if(reduced.matches){
        if(!await this._wait(duration)||!this._current(pending))return false;
        return frame(1);
      }
      const contact=await this._runMotion(elapsed=>!this._current(pending)||frame(Math.min(1,elapsed/Math.max(.001,seconds))));
      return contact&&this._current(pending)&&this.roaming.held.has(index);
    }
    async _netCapture(pending, index) {
      if (!await this._pursue(pending, index)) return false;
      const cell = this.cells[index], target = this._point(cell), hunter = pending.hunter;
      const net = document.createElement('span'); net.className = 'trade-catch-net'; net.innerHTML = Art.net();
      this._focusSubject(net,pending);
      const netSize = Math.max(42, cell.offsetWidth * 1.8); net.style.width = `${netSize}px`; net.style.height = `${netSize * .96}px`; this.feedbackLayer.append(net);
      const hand = { x: hunter.x + Math.sign(target.x - hunter.x) * pending.width * .35, y: hunter.y - 4 };
      this._phase(pending,'net');
      if (!await this._throwNet(pending,index,net,{from:hand,duration:pending.batch.finale?560:170}) || !this._current(pending)) return false;
      const point = this._point(cell), figure = cell.querySelector('.trade-life-figure'), width = Math.max(20, this._sceneRect(figure || cell).width);
      const caught = document.createElement('span'); caught.className = 'trade-morph trade-snared is-managed-morph'; caught.innerHTML = Art.morph();
      this._focusSubject(caught,pending);
      caught.style.width = `${width}px`; caught.style.height = `${width * 130 / 120}px`; caught.style.transform = pose(point.x, point.y);
      this.feedbackLayer.append(caught); this.feedbackLayer.append(net);
      if(pending.batch.finale)this._followSubject(caught,'caught');
      this._paintCell(cell, false); pending.lifted++; this._phase(pending,'caught'); this._intermediate(pending);
      if (!await this._wait(pending.batch.finale?900:this.options.intro ? 180 : 110) || !this._current(pending)) return false;
      this._phase(pending,'package'); caught.classList.remove('trade-snared'); caught.classList.add('is-parcel');
      if (!await this._packageCapture(caught,pending) || !this._current(pending)) return false;
      this._animate(net, [{ opacity: 1 }, { opacity: 0 }], 150, { remove: true });
      let carry = { x: hunter.x + pending.width * .18, y: hunter.y + pending.height * .05 },cargoFigure=null;
      if(pending.batch.finale&&this.finalFocus){
        pending.actor.classList.add('is-carrying');pending.cargo.innerHTML=Art.token();pending.cargo.style.visibility='hidden';cargoFigure=pending.cargo.querySelector('svg')||pending.cargo;carry=this._point(cargoFigure);
      }
      if (!await this._animate(caught, [{ transform: pose(point.x, point.y) }, { transform: pose(carry.x, carry.y, .65) }], pending.batch.finale?560:140) || !this._current(pending)) return false;
      caught.remove(); pending.cargoCount++; pending.actor.classList.add('is-carrying');
      if(cargoFigure){pending.cargo.style.visibility='';this._followSubject(cargoFigure,'cargo');}
      else pending.cargo.innerHTML = Array.from({ length: pending.cargoCount }, () => Art.token()).join(''); return true;
    }
    async _packageCapture(caught,pending) {
      const pace=(this.options.automatic?.72:1)*this._timeScale();
      const original=pending.batch.finale?600:this.options.intro?240:180;
      // Preserve the opening and final capture; keep the transformation readable in fast rounds.
      const duration=!this.options.intro&&!pending.batch.finale&&this._timeScale()<1?Math.max(original,300/pace):original;
      const drawing=caught.querySelector('.morph-handdrawing'),parcel=caught.querySelector('.morph-ribbon');
      if(!drawing||!parcel)return this._wait(duration);
      const completed=await Promise.all([
        this._animate(drawing,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.65)'}],duration),
        this._animate(parcel,[{opacity:0,transform:'scale(.72)'},{opacity:1,transform:'scale(1)'}],duration)
      ]);
      return completed.every(Boolean)&&this._current(pending);
    }
    _spawnHunter(pending) {
      const seller = this.sellers[pending.sellerIndex], home = this._point(seller);
      pending.width = seller.offsetWidth; pending.height = seller.offsetHeight; pending.hunter = { ...home }; pending.target = null; pending.cargoCount = 0;
      const actor = document.createElement('span'); actor.className = 'trade-hunter-actor is-market-funded'; actor.style.width = `${pending.width}px`; actor.style.height = `${pending.height}px`;
      actor.innerHTML = `<span class="hunter-body">${Art.character('seller', 'neutral')}</span><span class="hunter-cargo"></span>`;
      pending.actor = actor;actor.dataset.seller=String(pending.sellerIndex);actor.dataset.outcome=pending.kind; pending.cargo = actor.querySelector('.hunter-cargo'); this.feedbackLayer.append(actor);
      if(pending.batch.plan){const net=document.createElement('span');net.className='hunter-ready-net';net.innerHTML=this._readyNet();actor.append(net);}
      seller.style.visibility = 'hidden'; this._placeHunter(pending, home.x, home.y);
      pending.home={...home};
      return home;
    }
    async _approachBoundary(pending){
      const stagger=pending.sellerIndex/Math.max(1,pending.batch.entries.length-1)*Math.min(300,(pending.batch.entries.length-1)*100);
      if(stagger&&!await this._wait(stagger))return false;
      if(!this._current(pending))return false;
      const home=this._spawnHunter(pending),field=this._sceneRect(this.grid),stage=this._sceneRect(this.stage),small=this.stage.clientWidth<600,gateWidth=small?20:26,gateHeight=small?66:84;
      const entrance={x:field.right-stage.left+6+gateWidth/2+pending.width/2+3,y:this._boundaryY(home.y)};
      pending.checkpointEntrance=entrance;this._phase(pending,'approach');
      if(!await this._walkHunter(pending,entrance,460)||!this._current(pending))return false;
      pending.atCheckpoint=true;this._phase(pending,'checkpoint');
      if(!await this._wait(90)||!this._current(pending))return false;
      while(pending.sellerIndex!==pending.batch.checkpointNext){if(!await this._wait(16)||!this._current(pending))return false;}
      this._resolveHunter(pending);return this._current(pending);
    }
    async _exitHunter(pending) {
      if(!pending.actor)return true;
      this.roaming.removeThreat(pending);this._phase(pending,'exit');
      pending.actor.classList.add('is-leaving','is-running');
      const from={...pending.hunter},to={x:from.x+(pending.exitTop?-8:10),y:from.y+(pending.exitTop?-1:1)*Math.min(65,this.stage.clientHeight*.2)};
      const frames=[{transform:pose(from.x,from.y),opacity:1}];
      if(pending.rewarded)frames.push({transform:pose((from.x+to.x)/2,(from.y+to.y)/2-9),opacity:.9,offset:.45});
      frames.push({transform:pose(to.x,to.y),opacity:0});
      const exited=await this._animate(pending.actor,frames,this.options.intro?480:360);
      if(!exited||!this._current(pending))return false;
      pending.exited=true;pending.actor.remove();return true;
    }
    async _blockAtEntrance(pending, coin) {
      const home=pending.actor?pending.home:this._spawnHunter(pending),field=this._sceneRect(this.grid),stage=this._sceneRect(this.stage);
      const small=this.stage.clientWidth<600,gateWidth=small?20:26,gateHeight=small?66:84;
      const gateX=field.right-stage.left+6;
      const entrance=pending.checkpointEntrance||{x:gateX+gateWidth/2+pending.width/2+3,y:this._boundaryY(home.y)};
      const gate=document.createElement('span');gate.className='trade-checkpoint-gate';gate.dataset.seller=String(pending.sellerIndex);
      gate.innerHTML='<svg viewBox="0 0 26 84" aria-hidden="true"><path d="M7 3H19V77H7Z" fill="#d5e8f2" stroke="#497b96" stroke-width="3" stroke-linejoin="round"/><path d="M8 14L18 7M8 32L18 25M8 50L18 43M8 68L18 61" fill="none" stroke="#497b96" stroke-width="5"/><path d="M2 80H24" stroke="#497b96" stroke-width="4" stroke-linecap="round"/></svg>';
      gate.style.transform=pose(gateX,entrance.y);this.feedbackLayer.append(gate);pending.gate=gate;
      this._phase(pending,'checkpoint');
      if(!pending.atCheckpoint&&(!await this._walkHunter(pending,entrance,460)||!this._current(pending)))return false;
      pending.actor.classList.add('is-blocked');gate.classList.add('is-hit');pending.intercepted=true;this._phase(pending,'blocked');
      const removedFunds=this._removeBlockedFunds(pending);this._intermediate(pending);
      const readable=this.options.automatic&&this.options.fastAfterFirst&&!pending.batch.rapid,pace=(this.options.automatic?.72:1)*this._timeScale();
      const crowded=pending.batch.entries.length>4,count=crowded&&pending.batch.blockedNotice||document.createElement('span');count.className='trade-blocked-count';count.textContent=crowded?`+${pending.batch.entries.filter(entry=>entry.intercepted).length}`:'+1';count.style.transform=pose(entrance.x,entrance.y-pending.height*.7);this.feedbackLayer.append(count);
      if(crowded)pending.batch.blockedNotice=count;
      else this._animate(count,[{transform:pose(entrance.x,entrance.y-pending.height*.7),opacity:1},{transform:pose(entrance.x,entrance.y-pending.height*.7-18),opacity:0}],readable?Math.max(650,480/pace):650,{remove:true});
      const impact=document.createElement('span');impact.className='trade-checkpoint-impact';impact.innerHTML='<svg viewBox="0 0 46 46" aria-hidden="true"><path d="M13 9L19 16M6 23H16M13 37L19 30" fill="none" stroke="#d8775a" stroke-width="4" stroke-linecap="round"/></svg>';impact.style.transform=pose(gateX+15,entrance.y-10);this.feedbackLayer.append(impact);
      if(!await this._wait(readable?Math.max(300,80/pace):300)||!this._current(pending))return false;
      const recoil={x:Math.min(home.x+pending.width*.18,entrance.x+pending.width*.6),y:entrance.y};
      if(!await this._walkHunter(pending,recoil,240,readable?90:0)||!this._current(pending))return false;
      impact.remove();this._animate(gate,[{opacity:1},{opacity:0}],180,{remove:true});pending.actor.classList.remove('is-blocked');pending.actor.classList.add('is-retreating');this._phase(pending,'retreat');
      if(!await this._walkHunter(pending,home,560,readable?150:0)||!this._current(pending))return false;
      pending.actor.classList.remove('is-retreating');gate.remove();
      if(!await removedFunds||!this._current(pending))return false;
      if(pending.batch.plan){this.roaming.removeThreat(pending);return true;}
      return this._refundMarket(pending,coin);
    }
    async _removeBlockedFunds(pending) {
      const amount=Number(pending.removed)||0;
      if(!amount||pending.fundsRemoved)return true;
      pending.fundsRemoved=true;this._setPoolFunds(this.poolFunds-amount);
      const pool=this._marketPoint(),coins=Math.ceil(amount/100);
      const gone=await Promise.all(Array.from({length:coins},(_,index)=>{
        const coin=document.createElement('span');coin.className='trade-payment trade-cancelled-order';coin.innerHTML=Art.coin();coin.dataset.seller=String(pending.sellerIndex);this.feedbackLayer.append(coin);
        return this._animate(coin,[{transform:pose(pool.x+(index%2)*7,pool.y-index*3,.8),opacity:1},{transform:pose(pool.x+25+index*8,pool.y-45-index*9,.5),opacity:0}],300,{delay:index*35,remove:true});
      }));
      return gone.every(Boolean);
    }
    async _huntAndDeliver(pending, count) {
      const home=pending.actor?pending.home:this._spawnHunter(pending);
      if(this.options.automatic){
        const field=this._sceneRect(this.grid),stage=this._sceneRect(this.stage),gateHeight=this.stage.clientWidth<600?66:84;
        const entry={x:field.right-stage.left-pending.width/2-8,y:pending.checkpointEntrance?.y??this._boundaryY(home.y)};
        this._phase(pending,'entry');
        if(!await this._walkHunter(pending,entry,460)||!this._current(pending))return false;
      }
      for (const index of pending.targets) if (!await this._netCapture(pending, index)) return false;
      pending.target = null; this._phase(pending,'return');
      const distance = Math.hypot(home.x - pending.hunter.x, home.y - pending.hunter.y);
      if (!await this._walkHunter(pending, home, pending.batch.finale?1100:clamp(distance, 320, 650))) return false;
      this.roaming.removeThreat(pending);
      return this._deliverThroughMarket(pending,count,home);
    }
    async _queueAtMarket(pending,action) {
      const batch=pending.batch,previous=batch.marketQueue;let release;
      batch.marketQueue=new Promise(resolve=>{release=resolve;});
      try{await previous;if(!this._current(pending))return false;return await action();}finally{release();}
    }
    _releaseFunding(pending) {
      if(pending.batch.plan)return;
      if(pending.fundsReleased)return;
      pending.fundsReleased=true;this._setPoolFunds(this.poolFunds-pending.fundUnits);
    }
    async _refundMarket(pending,coin) {
      return this._queueAtMarket(pending,async()=>{
        const from=this._marketPoint(),to=this._coinHome(pending.buyerIndex);
        this._phase(pending,'refund');this._releaseFunding(pending);
        if(!await this._animate(coin,[{transform:pose(from.x,from.y,.8),opacity:1},{transform:pose(to.x,to.y),opacity:1}],280)||!this._current(pending))return false;
        coin.remove();return true;
      });
    }
    async _deliverThroughMarket(pending,count,home) {
      return this._queueAtMarket(pending,async()=>{
        const duration=value=>this._marketDuration(pending,value);
        const pool=this._marketPoint(),atMarket={x:Math.min(pool.x-this.market.offsetWidth/2-pending.width*.45-6,pool.x-pending.width*.75-49),y:pool.y};
        this._phase(pending,'market-approach');
        if(!await this._walkHunter(pending,atMarket,duration(260))||!this._current(pending))return false;
        this.roaming.removeThreat(pending);
        const product=document.createElement('span');product.className='trade-market-product trade-product';product.innerHTML=Art.token();
        this._focusSubject(product,pending);
        product.dataset.seller=String(pending.sellerIndex);this.feedbackLayer.append(product);
        const carried=pending.batch.finale?pending.cargo.querySelector('svg'):null,hand=carried?this._point(carried):{x:pending.hunter.x+pending.width*.18,y:pending.hunter.y+pending.height*.05};
        pending.actor.querySelector('.hunter-ready-net')?.remove();
        pending.cargo.innerHTML='';pending.actor.classList.remove('is-carrying');
        if(pending.batch.finale){product.style.transform=pose(hand.x,hand.y,.7);this._followSubject(product,'product');}
        if(!await this._animate(product,[{transform:pose(hand.x,hand.y,.7)},{transform:pose(pool.x,pool.y,1)}],duration(pending.batch.finale?600:180))||!this._current(pending))return false;
        pending.productAtMarket=true;this._releaseFunding(pending);this.market.classList.add('has-product');this._phase(pending,'market-return');
        if(!await this._wait(duration(this.options.intro?350:160))||!this._current(pending))return false;
        if(pending.batch.plan&&!await this._payHunter(pending))return false;
        const to=this._receiptPoint(pending.buyerIndex);this._phase(pending,'market-handoff');
        const delivered=await this._animate(product,[{transform:pose(pool.x,pool.y)},{transform:pose(to.x,to.y)}],duration(pending.batch.finale?600:this.options.intro?280:200));
        if(!delivered||!this._current(pending))return false;
        if(pending.batch.finale){
          this._phase(pending,'disappearing');this._followSubject(product,'disappearing');
          if(!await this._animate(product,[{opacity:1},{opacity:0}],550/(this.options.automatic?.72:1))||!this._current(pending))return false;
          this._followSubject(null,'departed');
        }
        this.market.classList.remove('has-product');product.remove();pending.delivered=count;
        this.buyers[pending.buyerIndex].classList.add('is-receiving');this._phase(pending,'handoff');this._intermediate(pending);
        const returned=await this._walkHunter(pending,home,duration(180));this.roaming.removeThreat(pending);return returned;
      });
    }
    _marketDuration(pending,value){return this.options.intro?value:value*Math.min(1,4/Math.max(1,pending.batch.entries.length));}
    async _payHunter(pending) {
      const reward=Math.max(0,Number(pending.reward)||0);
      if(!reward||pending.rewarded)return true;
      if(!pending.productAtMarket||!this._current(pending))return false;
      pending.actor.classList.remove('is-running');pending.actor.classList.add('is-collecting');
      pending.actor.querySelector('.hunter-ready-net')?.remove();
      const earnings=document.createElement('span');earnings.className='hunter-earnings';pending.actor.append(earnings);pending.earnings=earnings;
      pending.rewardPaid=0;pending.rewardDebited=0;this._phase(pending,'payout');
      while(pending.rewardPaid<reward){
        const amount=Math.min(100,reward-pending.rewardPaid),pool=this._marketPoint();
        const held=document.createElement('span');held.className='hunter-earned-coin';held.innerHTML=Art.coin();held.style.visibility='hidden';earnings.append(held);
        const hand=this._point(held);held.remove();
        const coin=document.createElement('span');coin.className='trade-reward-coin';coin.innerHTML=Art.coin();coin.dataset.seller=String(pending.sellerIndex);coin.dataset.amount=String(amount);this.feedbackLayer.append(coin);
        pending.rewardDebited+=amount;this._setPoolFunds(this.poolFunds-amount);this._intermediate(pending);
        const received=await this._animate(coin,[{transform:pose(pool.x,pool.y,.85),opacity:1},{transform:pose((pool.x+hand.x)/2,Math.min(pool.y,hand.y)-15,1.08),opacity:1,offset:.5},{transform:pose(hand.x,hand.y),opacity:1}],this._marketDuration(pending,this.options.intro?280:180));
        if(!received||!this._current(pending))return false;
        coin.remove();pending.rewardPaid+=amount;
        held.style.visibility='visible';earnings.append(held);
        if(pending.rewardPaid<reward&&(!await this._wait(this._marketDuration(pending,this.options.intro?90:40))||!this._current(pending)))return false;
      }
      pending.rewarded=true;pending.actor.classList.remove('is-collecting');pending.actor.classList.add('is-rewarded');
      pending.actor.querySelector('.hunter-body').innerHTML=Art.character('seller','happy');this._phase(pending,'rewarded');
      const point={...pending.hunter};
      return await this._animate(pending.actor,[{transform:pose(point.x,point.y)},{transform:pose(point.x,point.y-12,1.04,-4),offset:.45},{transform:pose(point.x,point.y)}],this._marketDuration(pending,this.options.intro?380:240))&&this._current(pending);
    }
    _invest(buyerIndex,from=this._coinHome(buyerIndex)) {
      if(this.recoveryMode||this._introComplete()||!this.state.population)return;
      if(this.options.onWave)return this.playWave(0,{intro:Boolean(this.options.intro),buyerIndex,from});
      if(!this.sellerCount)this._ensureSellers(1);
      return this._trade(buyerIndex,(this.state.attempts||0)%this.sellerCount,from);
    }
    _trade(buyerIndex, sellerIndex, from = this._coinHome(buyerIndex)) {
      if(this.options.onWave)return this._runMarketWave(0,{intro:Boolean(this.options.intro),buyerIndex,from});
      this._ensureSellers(Math.max(this.sellerCount,sellerIndex+1));
      return this._runTrades([{buyerIndex,sellerIndex,from}]);
    }
    playWave(turn=0,options={}) {
      this.clearParameterPreview();
      if(options.rapid&&this.options.automatic&&!this.options.intro)return this._runRapidMarketWave(turn,options);
      if(this.options.onWave)return this._runMarketWave(turn,options);
      this._ensureSellers(this._recruitCount(this.poolFunds+this.marketPrice*this.state.refused.filter(value=>!value).length));
      return this._runTrades(this.sellers.map((_,sellerIndex)=>({buyerIndex:(turn+sellerIndex)%this.buyerCount,sellerIndex})));
    }
    async _runRapidMarketWave(turn,options){
      if(this.destroyed||this.busy||this.recoveryMode||!this.state.population)return;
      const plan=this.options.onWave?.(turn,options);if(!plan?.state)return;
      this.pressureView=true;this._syncFinalFocus();
      // Only the actual last capture gets the full sequence; failed attempts stay brief.
      if(plan.before.population===1&&plan.state.population===0)return this._runMarketWave(turn,{...options,finale:true},plan);
      this._stopEffects();this.selected=null;this.hint.hidden=true;this._clearHover();
      // The pressure chapter compresses presentation, never the underlying rounds.
      const hasCapture=plan.state.totalCaptured>plan.before.totalCaptured;
      const batch={rapid:true,plan,reproduction:plan.reproduction,before:this._copy(plan.before),state:this._copy(plan.state),turn,entries:[],committed:false,timeScale:hasCapture&&plan.before.population<=3?5:hasCapture&&plan.before.population<=5?3:.12};
      batch.entries=plan.entries.map(entry=>({...entry,batch,lifted:0,delivered:0,funded:true,intercepted:false}));
      this.pending=batch;this._ensureSellers(batch.entries.length);this._setBusy(true);this._paintBuyers();
      const duration=ms=>ms/(this.options.automatic?.72:1),field=this._sceneRect(this.grid),stage=this._sceneRect(this.stage),pool=this._marketPoint();
      const boundary=field.right-stage.left+36;
      try{
        this._setPoolFunds(plan.fundedBalance);this._setActiveHunters(batch.entries.length);this._phase(batch,'funding');
        this._publish({...batch.before,marketBalance:plan.fundedBalance,marketPrice:plan.fundedState.marketPrice});
        const approach=batch.entries.map((entry,index)=>{
          const y=field.top-stage.top+(index%4+.5)*field.height/4,start={x:Math.min(this.stage.clientWidth-40,boundary+110),y};
          this.sellers[index].style.transform=pose(start.x,start.y);this._spawnHunter(entry);
          entry.entrance={x:boundary,y};entry.actor.classList.add('is-running');this._phase(entry,'approach');
          return this._animate(entry.actor,[{transform:pose(start.x,start.y),opacity:.25},{transform:pose(boundary,y),opacity:1}],duration(60));
        });
        for(const deposit of plan.deposits){
          const coin=document.createElement('span');coin.className='trade-payment';coin.innerHTML=Art.coin();this.feedbackLayer.append(coin);const from=this._coinHome(deposit.buyerIndex);
          approach.push(this._animate(coin,[{transform:pose(from.x,from.y),opacity:1},{transform:pose(pool.x,pool.y,.7),opacity:1}],duration(60),{remove:true}));
        }
        if(!(await Promise.all(approach)).every(Boolean)||this.pending!==batch)return;
        const checkpoint=batch.entries.map(entry=>{
          const entrance=entry.entrance;this._placeHunter(entry,entrance.x,entrance.y);
          if(entry.kind==='blocked'){
            entry.intercepted=true;entry.actor.classList.add('is-blocked');this._phase(entry,'blocked');
            entry.destination={x:entrance.x+48,y:entrance.y};
            return this._animate(entry.actor,[{transform:pose(entrance.x,entrance.y)},{transform:pose(entrance.x-8,entrance.y,1,-9),offset:.25},{transform:pose(entry.destination.x,entry.destination.y,1,7)}],duration(60));
          }
          if(entry.kind==='traded'&&entry.targets.length){
            entry.target=entry.targets[0];this._phase(entry,'pursuit');
            const net=document.createElement('span');net.className='trade-catch-net';net.innerHTML=Art.net();net.style.width='54px';net.style.height='52px';this.feedbackLayer.append(net);entry.net=net;
            return this._throwNet(entry,entry.target,net,{from:entrance,duration:duration(60),startScale:.3,startAngle:0,endAngle:0,fade:true,
              moveHunter:(target,ease)=>this._placeHunter(entry,entrance.x+(target.x+24-entrance.x)*ease,entrance.y+(target.y-entrance.y)*ease)
            }).then(contact=>{if(contact){entry.capturePoint=this._point(this.cells[entry.target]);entry.destination={...entry.hunter};}return contact;});
          }
          entry.destination=entrance;return this._wait(duration(60));
        });
        this._setPoolFunds(plan.fundedBalance-batch.entries.reduce((sum,entry)=>sum+(entry.removed||0),0));this._intermediate(batch.entries[0]||{batch});
        if(!(await Promise.all(checkpoint)).every(Boolean)||this.pending!==batch)return;
        const departure=batch.entries.map(entry=>{
          const from=entry.destination;this._placeHunter(entry,from.x,from.y);entry.actor.classList.remove('is-blocked');
          if(entry.kind==='traded'){
            for(const index of entry.targets){this.roaming.hold(index);this._paintCell(this.cells[index],false);entry.lifted++;}
            entry.cargo.innerHTML=Art.token();entry.actor.classList.add('is-carrying');this._phase(entry,'caught');
          }else this._phase(entry,'retreat');
          const to=entry.kind==='traded'?{x:pool.x-42,y:pool.y}:{x:from.x+48,y:from.y};
          return this._animate(entry.actor,[{transform:pose(from.x,from.y),opacity:1},{transform:pose(to.x,to.y),opacity:0}],duration(50));
        });
        this._intermediate(batch.entries[0]||{batch});
        if(!(await Promise.all(departure)).every(Boolean)||this.pending!==batch)return;
        batch.entries.forEach(entry=>{entry.delivered=entry.targets.length;entry.finished=true;});
        this._setPoolFunds(batch.state.marketBalance);
        if(await this._showRoundBirth(batch)&&this.pending===batch)this._settle(batch);
      }catch(error){if(this.pending===batch)this.cancel();throw error;}
    }
    _commit(batch) {
      if(!batch?.plan||batch.committed)return;
      if(batch.dynamic)this._completeReproduction(batch);
      batch.committed=true;this.options.onCommit?.(this._copy(batch.state));
    }
    _completeReproduction(batch){
      if(!batch.reproduction){
        batch.reproduction=window.TradeRules.reproduce(batch.state,{intro:Boolean(this.options.intro)});
        batch.state=this._copy(batch.reproduction.state);
      }
      return batch.reproduction;
    }
    async _showRoundBirth(batch){
      if(this.pending!==batch)return false;
      const plan=this._completeReproduction(batch);
      if(plan.kind!=='born')return true;
      const birth=batch.roundBirth={plan,born:false};
      this.roaming.clearThreat();this.state=this._copy(plan.before);
      if(!this._realizeBirth(birth))return true;
      this.state=this._copy(batch.state);this._populationLabel();this._phase(batch,'birth');this._publish(this.state);
      // Keep a real birth legible even when empty/hunting rounds are compressed.
      const visibleDuration=batch.rapid&&batch.before.population>5?320:650;
      const duration=visibleDuration/((this.options.automatic?.72:1)*this._timeScale());
      if(!await this._animate(birth.growth,[{transform:'scale(.48)',opacity:.2},{transform:'scale(.48)',opacity:1,offset:.25},{transform:'scale(1)',opacity:1}],duration,{easing:'ease-out'})||this.pending!==batch)return false;
      this._finishBirthVisual(birth);return true;
    }
    _rememberPrice(batch,value){if(batch.usedPrices.at(-1)!==value)batch.usedPrices.push(value);}
    _reportSettings(batch){
      if(!batch.dynamic)return;
      const prices=batch.usedPrices.length?batch.usedPrices:[batch.livePrice],regulations=batch.usedRegulations.length?batch.usedRegulations:[batch.liveRegulation];
      const settings=Array.from({length:Math.max(prices.length,regulations.length)},(_,index)=>({price:prices[Math.min(index,prices.length-1)],regulation:regulations[Math.min(index,regulations.length-1)]}));
      batch.settings=settings;this.options.onSettings?.(settings);
    }
    _fundingTarget(batch,index){return !batch.fund||batch.before.refused[index]?0:this.options.intro?100:batch.livePrice;}
    _needsFunding(batch){return batch.deposits.some(deposit=>batch.paid[deposit.buyerIndex]<this._fundingTarget(batch,deposit.buyerIndex));}
    _addCandidates(batch){
      const desired=this._recruitCount(batch.state.marketBalance,batch.before.population,batch.state.marketPrice);
      this._ensureSellers(desired);
      while(batch.entries.length<desired){
        const sellerIndex=batch.entries.length,buyerIndex=this.options.intro?0:(batch.turn+sellerIndex)%this.buyerCount;
        batch.entries.push({batch,sellerIndex,buyerIndex,kind:'pending',reward:0,targets:[],lifted:0,delivered:0,funded:false,locked:false,atCheckpoint:false,rewardPaid:0,rewardDebited:0,rewarded:false,productAtMarket:false});
      }
      return desired;
    }
    _resolveHunter(entry){
      if(entry.locked)return;
      const batch=entry.batch,regulation=batch.liveRegulation,result=window.TradeRules.resolveHunter(batch.state,regulation,entry.buyerIndex);
      entry.kind=result.kind;entry.reward=result.reward;entry.removed=result.removed;entry.targets=result.targets;entry.before=this._copy(result.before);entry.state=this._copy(result.state);entry.regulationUsed=regulation;entry.locked=true;
      batch.state=this._copy(result.state);batch.checkpointNext++;
      if(batch.usedRegulations.at(-1)!==regulation)batch.usedRegulations.push(regulation);
      if(entry.actor){entry.actor.dataset.outcome=entry.kind;if(this.finalFocus)entry.actor.classList.toggle('is-focus-subject',entry.kind==='traded');}this._reportSettings(batch);
    }
    _fastForwardBatch(batch){
      if(!batch?.dynamic)return;
      if(!batch.fundingClosed){
        for(const deposit of batch.deposits){const index=deposit.buyerIndex,amount=Math.max(0,this._fundingTarget(batch,index)-batch.paid[index],deposit.inFlight||0);batch.paid[index]+=amount;batch.state.marketBalance+=amount;if(amount>0)batch.state.marketPrice=batch.livePrice>0?batch.livePrice:deposit.inFlightPrice||batch.state.marketPrice;deposit.funded=true;}
        this._rememberPrice(batch,batch.livePrice);this._addCandidates(batch);batch.fundingClosed=true;
      }
      batch.entries.forEach(entry=>this._resolveHunter(entry));this._reportSettings(batch);
    }
    async _runMarketWave(turn,options,preparedPlan=null) {
      if(this.destroyed||this.busy||this.recoveryMode||this._introComplete())return;
      const plan=preparedPlan||this.options.onWave(turn,options);if(!plan?.state)return;
      this._stopEffects();this.selected=null;this.hintUsed=true;this.hint.hidden=true;this.stage.classList.remove('needs-home');this._clearHover();
      const batch={dynamic:true,finale:Boolean(options.finale),plan,before:this._copy(plan.before),state:this._copy(plan.before),turn,entries:[],deposits:[],paid:Array(plan.before.refused.length).fill(0),livePrice:this.options.intro?100:this.marketPrice,liveRegulation:this.options.intro?0:this.marketRegulation,fund:options.fund!==false,fundingClosed:false,checkpointNext:0,usedPrices:[],usedRegulations:[],marketQueue:Promise.resolve(),committed:false};
      // Only opted-in comparisons accelerate; their first round and the gift stay unchanged.
      batch.timeScale=this.options.fastAfterFirst&&this.options.automatic&&!this.options.intro&&turn>=1?.12:1;
      batch.deposits=plan.before.refused.flatMap((refused,buyerIndex)=>refused?[]:[{buyerIndex,amount:batch.livePrice,batch,index:buyerIndex,funded:false,from:options.from&&buyerIndex===0?options.from:null}]);
      this.pending=batch;this._setPoolFunds(batch.before.marketBalance);this._setBusy(true);this._paintBuyers();
      try{
        if(!await this._accumulateMarket(batch)||this.pending!==batch)return;
        if(!await this._recruitHunters(batch))return;
        if(this.pending!==batch)return;
        this._setPoolFunds(batch.state.marketBalance);
        batch.entries.forEach(entry=>entry.funded=true);this._setActiveHunters(batch.entries.length);
        this._publish({...batch.before,marketBalance:this.poolFunds,marketPrice:batch.state.marketPrice});
        if(batch.entries.length){this._phase(batch,'departure');await Promise.all(batch.entries.map(entry=>this._performTrade(entry)));}
        if(this.pending===batch&&await this._showRoundBirth(batch)&&this.pending===batch)this._settle(batch);
      }catch(error){if(this.pending===batch)this.cancel();throw error;}
    }
    async _depositMarket(deposit) {
      const batch=deposit.batch,pool=this._marketPoint(),visible=deposit.buyerIndex<this.buyers.length;
      if(batch.dynamic&&batch.paid[deposit.buyerIndex]>=this._fundingTarget(batch,deposit.buyerIndex)){deposit.funded=true;return true;}
      deposit.funded=false;
      let from=deposit.from,background=null;
      if(!visible){
        background=document.createElement('span');background.className='trade-background-buyer intro-guest';background.innerHTML=Art.character('buyer')+'<span class="guest-coin">'+Art.coin()+'</span>';(batch.guests ||= []).push(background);
        const position={x:this.stage.clientWidth*.91,y:this.stage.clientHeight*(deposit.index===1?.22:.80)};
        background.style.transform=pose(position.x,position.y);this.feedbackLayer.append(background);
        from={x:position.x-Math.min(30,this.stage.clientWidth*.032),y:position.y};
        if(!await this._animate(background,[{opacity:0,transform:pose(position.x+this.stage.clientWidth*.16,position.y)},{opacity:1,transform:pose(position.x,position.y)}],420)||this.pending!==batch)return false;
      }else{
        from=from||this._coinHome(deposit.buyerIndex);this.coins[deposit.buyerIndex].style.opacity='0';this.buyers[deposit.buyerIndex].classList.add('is-trading');
      }
      if(background){if(!await this._wait(260)||this.pending!==batch)return false;const token=background.querySelector('.guest-coin');if(token)token.hidden=true;}
      this._phase(deposit,this.options.intro&&deposit.index>0?'accumulating':'funding');
      while(batch.paid[deposit.buyerIndex]<this._fundingTarget(batch,deposit.buyerIndex)){
        const priceAtLaunch=batch.livePrice,added=Math.min(100,this._fundingTarget(batch,deposit.buyerIndex)-batch.paid[deposit.buyerIndex]),coin=document.createElement('span');coin.className='trade-payment';coin.innerHTML=Art.coin();this.feedbackLayer.append(coin);deposit.inFlight=added;deposit.inFlightPrice=priceAtLaunch;
        if(!await this._animate(coin,[{transform:pose(from.x,from.y),opacity:1},{transform:pose(pool.x,pool.y,.72),opacity:1}],this.options.intro?475:190)||this.pending!==batch)return false;
        coin.remove();batch.paid[deposit.buyerIndex]+=added;batch.state.marketBalance+=added;if(added>0)batch.state.marketPrice=priceAtLaunch;deposit.inFlight=0;this._rememberPrice(batch,priceAtLaunch);this._setPoolFunds(this.poolFunds+added);
        this._publish({...batch.before,marketBalance:this.poolFunds,marketPrice:batch.state.marketPrice});
      }
      deposit.funded=true;
      if(background){background.classList.add('has-paid');if(!await this._wait(420)||this.pending!==batch)return false;}
      return this.pending===batch;
    }
    async _accumulateMarket(batch) {
      this.market.classList.add('is-funding');
      if(this.options.intro&&batch.deposits.length){
        if(!await this._depositMarket(batch.deposits[0]))return false;
        this._phase(batch,'accumulating');
        if(!await this._wait(650)||this.pending!==batch)return false;
        for(const deposit of batch.deposits.slice(1))if(!await this._depositMarket(deposit))return false;
      }else{
        const deposited=await Promise.all(batch.deposits.map(deposit=>this._depositMarket(deposit)));
        if(deposited.some(value=>!value)||this.pending!==batch)return false;
      }
      this._setPoolFunds(batch.state.marketBalance);this.market.classList.remove('is-funding');
      this._phase(batch,'funded');this._publish({...batch.before,marketBalance:batch.state.marketBalance,marketPrice:batch.state.marketPrice});
      if(batch.guests?.length){
        if(!await this._wait(490)||this.pending!==batch)return false;
        await Promise.all(batch.guests.map(el=>this._animate(el,[{opacity:1},{opacity:0}],270)));
        batch.guests.forEach(el=>el.remove());
      }
      return this.pending===batch&&await this._wait(this.options.intro?260:150);
    }
    async _recruitHunters(batch) {
      while(this.pending===batch){
        if(this._needsFunding(batch)&&!await this._accumulateMarket(batch))return false;
        this._addCandidates(batch);
        if(!batch.entries.length){this._rememberPrice(batch,batch.livePrice);batch.fundingClosed=true;this._reportSettings(batch);return true;}
        this._setActiveHunters(batch.entries.length);
        const newcomers=batch.entries.filter(entry=>!entry.arrived);
        if(newcomers.length&&!await this._arriveCandidates(batch,newcomers))return false;
        if(this._needsFunding(batch))continue;
        batch.arrivalsComplete=true;
        batch.entries.forEach(entry=>{const seller=this.sellers[entry.sellerIndex];entry.phase='observing';seller.dataset.phase='observing';seller.classList.add('is-deciding');});
        this._phase(batch,'decision');
        const pause=this.options.automatic?600:1000,pace=this.options.automatic?.72:1;
        for(let elapsed=0;elapsed<pause;elapsed+=60){if(!await this._wait(Math.min(60,pause-elapsed)/pace)||this.pending!==batch)return false;if(this._needsFunding(batch))break;}
        if(this._needsFunding(batch))continue;
        batch.entries.forEach(entry=>{const seller=this.sellers[entry.sellerIndex];entry.phase='recruit';seller.dataset.phase='recruit';seller.classList.remove('is-deciding');seller.classList.add('is-recruited');if(!seller.querySelector('.hunter-ready-net')){const net=document.createElement('span');net.className='hunter-ready-net';net.innerHTML=this._readyNet();seller.append(net);}});
        this._phase(batch,'recruit');
        if(!await this._wait(this.options.intro?220:100)||this.pending!==batch)return false;
        if(this._needsFunding(batch)){batch.entries.forEach(entry=>{const seller=this.sellers[entry.sellerIndex];seller.querySelector('.hunter-ready-net')?.remove();seller.classList.remove('is-recruited');});continue;}
        this._rememberPrice(batch,batch.livePrice);batch.fundingClosed=true;return true;
      }
      return false;
    }
    async _arriveCandidates(batch,entries){
      this._phase(batch,'attract');
      const rearranged=await Promise.all(batch.entries.filter(entry=>entry.arrived).map(async entry=>{
        const seller=this.sellers[entry.sellerIndex],from=this._point(seller),to=this._gatherPosition(entry.sellerIndex,seller,batch.entries.length);entry.gatherPoint=to;
        return this._animate(seller,[{transform:pose(from.x,from.y)},{transform:pose(to.x,to.y)}],180);
      }));
      if(rearranged.some(value=>!value)||this.pending!==batch)return false;
      const approached=await Promise.all(entries.map(async(entry,order)=>{
        const index=entry.sellerIndex,seller=this.sellers[index],to=this._gatherPosition(index,seller,batch.entries.length);
        const top=this.refusalMode||index===1||index===2;
        const from={x:clamp(to.x+(index%2?-20:18),seller.offsetWidth/2,this.stage.clientWidth-seller.offsetWidth/2),y:top?-seller.offsetHeight-12:this.stage.clientHeight+seller.offsetHeight+12};
        entry.gatherPoint=to;entry.arrivalFrom=from;entry.exitTop=top;entry.arrived=false;
        seller.style.transform=pose(from.x,from.y);seller.style.opacity='1';
        const stagger=order/Math.max(1,entries.length-1)*Math.min(420,(entries.length-1)*140);
        if(stagger&&!await this._wait(stagger))return false;
        if(this.pending!==batch)return false;
        entry.phase='arrival';seller.dataset.phase='arrival';seller.style.visibility='visible';seller.classList.add('is-approaching');
        const bend={x:to.x+(top?-9:12),y:to.y+(top?-1:1)*(seller.offsetHeight*.7+16)};
        const arrived=await this._animate(seller,[{transform:pose(from.x,from.y)},{transform:pose(bend.x,bend.y),offset:.65},{transform:pose(to.x,to.y)}],this.options.intro?820:650);
        if(!arrived||this.pending!==batch)return false;
        entry.arrived=true;seller.classList.remove('is-approaching');seller.classList.add('is-noticing');return true;
      }));
      return approached.every(Boolean)&&this.pending===batch;
    }
    _gatherPosition(index,seller,count) {
      if(count>4&&this.crowdPositions[index])return this.crowdPositions[index];
      const pool=this._marketPoint(),mw=this.market.offsetWidth,mh=this.market.offsetHeight,sw=seller.offsetWidth,sh=seller.offsetHeight;
      const upperY=Math.max(28+sh/2,pool.y-mh*.65-sh*.65);
      const balanceWidth=Math.max(44,this.marketBalanceLabel.offsetWidth||44),lowerX=Math.min(pool.x-mw*.55-sw*.25,pool.x-balanceWidth/2-sw/2-10);
      let lowerY=pool.y+mh*.35+sh*.4;
      if(this.refusalMode&&!this.refusalZone.hidden){const zone=this._sceneRect(this.refusalZone),stage=this._sceneRect(this.stage);lowerY=Math.min(lowerY,zone.top-stage.top-sh/2-8);}
      const spots=[
        {x:pool.x-mw/2-sw*(count>1?.96:.6)-8,y:pool.y-15},
        {x:pool.x-mw*.75-sw*.35,y:upperY},
        {x:pool.x-mw*.1,y:upperY-5},
        {x:lowerX,y:lowerY}
      ];
      const spot=spots[index%spots.length];return {x:clamp(spot.x,sw/2+6,this.stage.clientWidth-sw/2-6),y:clamp(spot.y,sh/2+8,this.stage.clientHeight-sh/2-8)};
    }
    _readyNet() { return '<svg viewBox="0 0 42 50" aria-hidden="true"><path d="M12 24L4 47" fill="none" stroke="#655f48" stroke-width="3" stroke-linecap="round"/><path d="M10 10Q23 1 36 9L34 29Q21 36 10 25Z" fill="#fff9df" fill-opacity=".8" stroke="#655f48" stroke-width="2.5"/><path d="M17 7L16 29M25 6L24 31M33 8L31 29M11 15L35 16M11 22L35 23" fill="none" stroke="#92876a" stroke-width="1.3"/></svg>'; }
    async _runTrades(requests) {
      if (this.destroyed || this.busy || this.recoveryMode || this._introComplete()) return;
      requests=requests.filter(({buyerIndex,sellerIndex})=>this.sellers[sellerIndex]&&!this.state.refused[buyerIndex]);
      if(!requests.length)return;
      this._stopEffects(); this.selected = null; this.hintUsed = true; this.hint.hidden = true; this.stage.classList.remove('needs-home'); this._clearHover(); this._paintBuyers();
      const batch={before:this._copy(this.state),state:this._copy(this.state),entries:[],marketQueue:Promise.resolve()};this.pending=batch;
      this._setBusy(true);this.stage.dataset.phase='funding';
      try{
        for(const request of requests){
          if(!batch.state.population)break;
          const before=this._copy(batch.state),result=this.options.onTrade?.(request.buyerIndex,request.sellerIndex);
          if(!result?.state)continue;
          batch.state=this._copy(result.state);
          batch.entries.push({...request,batch,kind:result.kind,before,state:this._copy(result.state),lifted:0,delivered:0,funded:false,fundUnits:Math.max(1,Math.ceil(this.marketPrice/125)),
            targets:Array.from({length:Math.max(0,before.population-result.state.population)},(_,i)=>before.population-1-i)});
        }
        if(!await this._fundMarket(batch)||this.pending!==batch)return;
        await Promise.all(batch.entries.map(entry=>this._performTrade(entry)));
        if(this.pending===batch)this._settle(batch);
      }catch(error){if(this.pending===batch)this.cancel();throw error;}
    }
    async _fundMarketEntry(pending) {
      const {buyerIndex}=pending,from=pending.from||this._coinHome(buyerIndex),pool=this._marketPoint();
      const coin=document.createElement('span');coin.className='trade-payment';coin.innerHTML=Art.coin();coin.style.width=`${this.coins[buyerIndex].offsetWidth-8}px`;coin.style.height=coin.style.width;
      pending.paymentCoin=coin;coin.style.transform=pose(from.x,from.y);this.feedbackLayer.append(coin);this.coins[buyerIndex].style.opacity='0';
      this._phase(pending,'funding');this.buyers[buyerIndex].classList.add('is-trading');
      if(!await this._animate(coin,[{transform:pose(from.x,from.y),opacity:1},{transform:pose(pool.x,pool.y,.72),opacity:1}],this.options.intro?340:240)||!this._current(pending))return false;
      coin.style.opacity='0';pending.funded=true;this._setPoolFunds(this.poolFunds+pending.fundUnits);return true;
    }
    async _fundMarket(batch) {
      if(!batch.entries.length)return true;
      this.market.classList.add('is-funding');
      const deposited=await Promise.all(batch.entries.map(entry=>this._fundMarketEntry(entry)));
      if(this.pending!==batch||deposited.some(value=>!value))return false;
      this.market.classList.remove('is-funding');this._phase(batch.entries[0],'funded');
      if(!await this._wait(this.options.intro?300:150)||this.pending!==batch)return false;
      this.stage.dataset.activeHunters=String(batch.entries.length);
      this.root.querySelector('.trade-role-labels span:nth-child(2)').textContent=T('Poachers','偷猎者');
      batch.entries.forEach(entry=>this.sellers[entry.sellerIndex].classList.add('is-noticing'));
      this._phase(batch.entries[0],'notice');
      return await this._wait(this.options.intro?250:160)&&this.pending===batch;
    }
    async _performTrade(pending) {
      if(!this._current(pending)||!pending.batch.entries.every(entry=>entry.funded))return;
      if(pending.batch.dynamic&&!await this._approachBoundary(pending))return;
      const {buyerIndex,sellerIndex,kind}=pending,coin=pending.paymentCoin,seller=this.sellers[sellerIndex];
      if (kind === 'traded') {
        const count=pending.targets.length;
        if (!await this._huntAndDeliver(pending, count) || !this._current(pending)) return;
        coin?.remove();
      } else if(kind==='blocked') {
        if(!await this._blockAtEntrance(pending,coin)||!this._current(pending))return;
      } else {
        seller.classList.add('trade-rejected'); this._phase(pending,'returned');
        if(!pending.batch.plan&&(!await this._refundMarket(pending,coin)||!this._current(pending)))return;
        seller.classList.remove('trade-rejected');
      }
      if(pending.batch.plan&&!await this._exitHunter(pending))return;
      seller.style.visibility='hidden';
      pending.finished=true;this._setActiveHunters(pending.batch.entries.filter(entry=>!entry.finished).length);this._phase(pending,'finished');
      if(!pending.batch.entries.some(entry=>entry.buyerIndex===buyerIndex&&!entry.finished))this.coins[buyerIndex].style.opacity='';
    }
    _settle(pending) {
      if (!pending || this.pending !== pending) return;this._reportSettings(pending);this._commit(pending);this.pending = null; this._stopEffects(); this._applyState(pending.state);
      const captured=(pending.state.totalCaptured||0)-(pending.before.totalCaptured||0),born=(pending.state.totalBorn||0)-(pending.before.totalBorn||0);
      this._announce(born?T(`Round complete. Captured: ${captured}. Born: ${born}. Lives in the wild: ${pending.state.population}.`,`本轮结束，被捕 ${captured} 个，新生 ${born} 个。野外还有 ${pending.state.population} 个生命。`):captured?T(`Round complete. ${captured} ${captured===1?'life was':'lives were'} taken from the wild.`,`本轮结束，${captured} 个生命被从野外带走。`):pending.entries.length?T('Enforcement stopped the poachers.','监管拦下了偷猎者。'):T(`${this.poolFunds} coins remain in the market.`,`市场还剩 ${this.poolFunds} 示意币。`));
      this._publish(pending.state); this.stage.dataset.phase = 'idle'; this._setBusy(false);
    }
    playTrade(buyerIndex, sellerIndex) { return this._trade(buyerIndex, sellerIndex); }
    _realizeBirth(pending){
      if(pending.born)return true;
      const {index,parentIndex}=pending.plan,cell=this.cells[index],walker=this.roaming.walkers[index];
      if(!cell||!walker||!cell.classList.contains('is-empty'))return false;
      const origin={x:walker.x,y:walker.y},point=this.roaming.spawnNear(index,parentIndex);if(!point)return false;
      const memory=document.createElement('span');memory.className='trade-life-memory';memory.innerHTML=emptyLife;memory.setAttribute('aria-hidden','true');
      memory.style.transform=pose(origin.x,origin.y);memory.style.width=`${cell.offsetWidth}px`;memory.style.height=`${cell.offsetHeight}px`;this.grid.append(memory);
      this.lifeMemories.push({node:memory,x:origin.x/this.roaming.width,y:origin.y/this.roaming.height});
      this._paintCell(cell,true);cell.classList.add('is-newborn');cell.dataset.age='young';
      const sprout=this._point(cell);this._ink('birth',sprout.x,sprout.y,Math.max(44,cell.offsetWidth*1.8));
      pending.growth=cell.querySelector('.trade-life-growth');pending.growth.style.transform='scale(.48)';pending.growth.style.opacity='.2';
      pending.born=true;pending.birthOrigin=origin;pending.birthPoint=point;return true;
    }
    _finishBirthVisual(pending){
      if(!pending.born&&!this._realizeBirth(pending))return;
      pending.growth.style.transform='scale(1)';pending.growth.style.opacity='1';
      this.cells[pending.plan.index].classList.remove('is-newborn');this.cells[pending.plan.index].dataset.age='adult';
      this.roaming.mature(pending.plan.index);pending.grown=true;
    }
    async playBirth(plan){
      const stopped=this.marketPrice===0||this.state.refused.every(Boolean);
      if(this.destroyed||this.busy||this.pending||!stopped||this.roaming.threats.size||Number(this.stage.dataset.activeHunters||0)>0||this._recruitCount(this.state.marketBalance,this.state.population)>0)return false;
      if(plan?.kind!=='born'||this.state.population<2||this.state.population>=40||!this.roaming.width||!this.roaming.height)return false;
      if(plan.before.population!==this.state.population||(plan.before.totalBorn||0)!==this.state.totalBorn||plan.before.marketBalance!==this.state.marketBalance||plan.before.totalCaptured!==this.state.totalCaptured)return false;
      if(plan.index!==this.state.population||!Number.isInteger(plan.parentIndex)||plan.parentIndex<0||plan.parentIndex>=this.state.population||plan.state.population!==this.state.population+1||plan.state.totalBorn!==this.state.totalBorn+1)return false;
      this._stopEffects();this.setRecoveryMode(true);
      const pending={kind:'birth',plan,before:this._copy(plan.before),state:this._copy(plan.state),entries:[],committed:false,born:false};
      this.pending=pending;this._setBusy(true);this._phase(pending,'quiet');const pace=this.options.automatic?.72:1;
      try{
        if(!await this._wait(650/pace)||this.pending!==pending)return false;
        if(!this._realizeBirth(pending)){this.pending=null;this._setBusy(false);return false;}
        this._commit(pending);this.state=this._copy(pending.state);this._populationLabel();this._announce(T(`A new life is born. Lives in the wild: ${this.state.population}. Total births: ${this.state.totalBorn}.`,`一个新生命诞生了。野外现在有 ${this.state.population} 个生命，累计新生 ${this.state.totalBorn} 个。`));this._phase(pending,'birth');this._publish(this.state);
        if(!await this._animate(pending.growth,[{transform:'scale(.48)',opacity:.2},{transform:'scale(.48)',opacity:1}],300/pace)||this.pending!==pending)return false;
        this._phase(pending,'growing');
        if(!await this._animate(pending.growth,[{transform:'scale(.48)'},{transform:'scale(1)'}],2100/pace,{easing:'linear'})||this.pending!==pending)return false;
        this._finishBirthVisual(pending);this._phase(pending,'recovered');this.pending=null;this._stopEffects();this._populationLabel();this._publish(this.state);this.stage.dataset.phase='idle';this._setBusy(false);return true;
      }catch(error){if(this.pending===pending)this.cancel();throw error;}
    }
    async withdrawCoin(index) {
      if (this.destroyed || this.busy || !this.refusalMode || this.state.refused[index]) return;
      this._stopEffects(); const epoch=this.feedbackEpoch;
      this._setBusy(true); this.stage.dataset.phase='withdrawal';
      const coin=this.coins[index],from=this._coinHome(index),home=this._home(index),buyer=this.buyers[index];
      // Automatic chapters put the coin back with its buyer, without a fake drop target.
      const pocket=this.options.automatic,zone=pocket?{x:home.x+buyer.offsetWidth*.18,y:home.y+buyer.offsetHeight*.22}:this._point(this.refusalZone);
      coin.classList.add('is-paying');
      if(!await this._animate(coin,[{transform:pose(from.x,from.y),opacity:1},{transform:pose(zone.x,zone.y,pocket?.25:.65),opacity:pocket?0:.55}],pocket?600:400)||epoch!==this.feedbackEpoch)return;
      const state=this.options.onRefuse?.(index,true);
      this._stopEffects(); this._applyState(state||{...this.state,refused:this.state.refused.map((value,i)=>i===index?true:value)});
      this._publish(this.state); this.stage.dataset.phase='idle'; this._setBusy(false);
    }
    _refuse(index, value, from = this._coinHome(index)) {
      if (!this.refusalMode || this.busy || this.destroyed) return;
      if (this.state.refused[index] === value) { this.cancel(); this._returnCoin(index, from); return; }
      this.cancel(); const state = this.options.onRefuse?.(index, value);
      this._applyState(state || { ...this.state, refused: this.state.refused.map((refused, i) => i === index ? value : refused) });
      this._publish(this.state); this._returnCoin(index, from); this._announce(value ? T(`Buyer ${index + 1} puts the coin away and stops buying.`,`买家 ${index + 1} 收起金币，不再购买。`) : T(`Buyer ${index + 1} can add the coin to the market again.`,`买家 ${index + 1} 的金币可以再次投入市场。`));
    }
    _announce(text) { this.status.textContent = text; }
    _stopEffects() {
      this.feedbackEpoch++; for (const animation of this.animations) animation.cancel(); this.animations.clear();
      for (const task of this.motionTasks) { window.cancelAnimationFrame(task.id); task.resolve(false); } this.motionTasks.clear(); this.roaming?.clearThreat();
      for (const [task, resolve] of this.waits) { window.clearTimeout(task.timer); resolve(false); } this.waits.clear();
      if (this.feedbackLayer) this.feedbackLayer.innerHTML = '';
      if(this.market){this._setPoolFunds(this.state.marketBalance);this.market.classList.remove('is-funding','has-product');}
      if(this.stage)this._setActiveHunters(0);
      if(this.root)this.root.querySelector('.trade-role-labels span:nth-child(2)').textContent='';
      this.coins?.forEach(coin => { coin.classList.remove('is-paying'); coin.style.opacity = ''; });
      this.buyers?.forEach(buyer => buyer.classList.remove('is-trading', 'is-receiving'));
      this.sellers?.forEach(seller => { seller.classList.remove('trade-rejected','is-noticing','is-approaching','is-deciding','is-recruited');seller.querySelector('.hunter-ready-net')?.remove();seller.dataset.phase='absent';seller.style.opacity='';seller.style.transform=pose(this.stage.clientWidth*.60,-seller.offsetHeight-12);seller.style.visibility='hidden'; });
    }
    _cancelDrag() {
      const drag = this.drag; this.drag = null;
      if (drag) { try { this.coins[drag.index].releasePointerCapture(drag.id); } catch (_) {} this.coins[drag.index].classList.remove('is-dragging'); }
      if (!drag && this.selected === null) return;
      this.selected = null; this._clearHover(); this.stage?.classList.remove('needs-home', 'has-money-selected'); this._paintBuyers(); this._layout();
    }
    finish() { this.cancel({ finish: true }); }
    cancel({ finish = false } = {}) {
      this.clearParameterPreview();
      this._cancelDrag();
      this._clearFinalFocus();
      const pending = this.pending;
      if(pending?.roundBirth?.born)this._finishBirthVisual(pending.roundBirth);
      if (finish) { if(pending?.kind==='birth')this._finishBirthVisual(pending); this._fastForwardBatch(pending); this._commit(pending); }
      else if (pending?.kind === 'birth' && pending.committed) this._finishBirthVisual(pending);
      this.pending = null; this._stopEffects(); this._clearHover();
      this.stage?.classList.remove('needs-home', 'has-money-selected');
      if (pending) { const settled = finish || pending.committed ? pending.state : pending.before; this._applyState(settled,false); this._publish(settled); }
      else { this._paintBuyers(); this._layout(); }
      if (this.stage) this.stage.dataset.phase = 'idle'; this._setBusy(false);
    }
    destroy() {
      this.cancel(); this.roaming.destroy(); this.destroyed = true; document.removeEventListener('keydown', this.keyHandler); document.removeEventListener('visibilitychange', this.visibilityHandler);
      window.removeEventListener('blur', this.blurHandler); window.removeEventListener('focus', this.focusHandler); window.removeEventListener('resize', this.resizeHandler); this.root.innerHTML = '';
    }
  }
  window.DragTradeScene = DragTradeScene;
})();
