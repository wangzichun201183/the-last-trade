'use strict';
const {environment,rules:R,assert}=require('./money-qa.cjs');

// A resumable Web Animations clock for the existing deterministic DOM fixture.
function installAnimationClock(e){
  // Match DOM text replacement/aggregation for structured narration spans.
  Object.defineProperty(e.Element.prototype,'textContent',{
    configurable:true,
    get(){return this._text+this.children.map(child=>child.textContent).join('');},
    set(value){this._text=String(value);this.children.forEach(child=>child.parentNode=null);this.children=[];}
  });
  e.Element.prototype.animate=function(frames,options={}){
    const duration=Number(options.duration||0)+Number(options.delay||0);
    let elapsed=0,started=e.now(),timer=null;
    const a={target:this,frames,options,playState:'running'};
    a.finished=new Promise((resolve,reject)=>{a.resolve=resolve;a.reject=reject;});
    Object.defineProperty(a,'currentTime',{get:()=>elapsed+(a.playState==='running'?e.now()-started:0)});
    const schedule=()=>{started=e.now();timer=e.window.setTimeout(()=>{elapsed=duration;a.playState='finished';a.resolve(a);},Math.max(0,duration-elapsed));};
    a.pause=()=>{if(a.playState!=='running')return;elapsed+=e.now()-started;e.window.clearTimeout(timer);a.playState='paused';};
    a.play=()=>{if(a.playState!=='paused')return;a.playState='running';schedule();};
    a.cancel=()=>{e.window.clearTimeout(timer);a.playState='idle';a.reject(new Error('Cancelled'));};
    a.finish=()=>{e.window.clearTimeout(timer);elapsed=duration;a.playState='finished';a.resolve(a);};
    e.allAnimations.add(a);schedule();return a;
  };
  return e;
}
function scenario({price=500,regulation=0,reduced=false,state=R.initialState()}={}){
  const e=installAnimationClock(environment(reduced)),commits=[];
  let current=state;
  const s=new e.Scene(new e.Element('div'),{automatic:true,buyerCount:3,onWave:(turn,opts)=>R.marketWave(current,price,regulation,turn,opts),onCommit(next){current=next;commits.push(next);}});
  s.render(current);s.setParameters(price,regulation);s.setActive(true);
  return {...e,s,commits,state:()=>current,setParameters(p,g){price=p;regulation=g;s.setParameters(p,g);}};
}
async function until(e,predicate,limit=25000){for(let time=0;time<limit;time+=20){if(predicate())return;await e.tick(20);}throw new Error('Condition timed out: '+e.s.stage.dataset.phase);}
const snapshot=s=>JSON.stringify({phase:s.stage.dataset.phase,state:s.state,funds:s.poolFunds,walkers:s.roaming.walkers,hunters:s.pending?.entries.map(entry=>({phase:entry.phase,hunter:entry.hunter,delivered:entry.delivered,rewardPaid:entry.rewardPaid})),animations:[...s.animations].map(a=>a.currentTime)});
async function run(){
  let passed=0;const test=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
  for(const reduced of [false,true])for(const phase of ['funding','decision','pursuit','payout'])await test(`${reduced?'reduced':'normal'} motion freezes ${phase} and resumes the same batch`,async()=>{
    const e=scenario({reduced}),s=e.s;s.playWave(0);await until(e,()=>s.stage.dataset.phase===phase||s.pending?.entries.some(entry=>entry.phase===phase));
    s.setPaused(true);const before=snapshot(s),pending=s.pending;await e.tick(20000);
    assert.equal(snapshot(s),before);assert.equal(s.pending,pending);assert.equal(e.commits.length,0);
    s.setPaused(false);await until(e,()=>!s.busy);assert.equal(e.commits.length,1);assert.deepEqual(JSON.parse(JSON.stringify(e.state())),R.marketWave(R.initialState(),500,0).state);
  });
  await test('hidden and blurred scenes keep unfinished funding and only resume when every reason clears',async()=>{
    const e=scenario(),s=e.s;s.playWave(0);await e.tick(40);
    e.document.hidden=true;e.document.emit('visibilitychange');e.window.emit('blur');s.setPaused(true);
    const before=snapshot(s);await e.tick(12000);assert.equal(snapshot(s),before);assert.equal(s.state.population,40);assert.equal(e.commits.length,0);
    e.document.hidden=false;e.document.emit('visibilitychange');e.window.emit('focus');await e.tick(2000);assert.equal(snapshot(s),before);
    s.setPaused(false);await until(e,()=>!s.busy);assert.equal(e.commits.length,1);
  });
  await test('resize does not settle a pending plan, including while paused',async()=>{
    const e=scenario(),s=e.s;s.playWave(0);await until(e,()=>s.stage.dataset.phase==='decision');s.setPaused(true);
    const pending=s.pending,funds=s.poolFunds;for(let i=0;i<4;i++)e.window.emit('resize');await e.tick(5000);
    assert.equal(s.pending,pending);assert.equal(e.commits.length,0);assert.equal(s.poolFunds,funds);assert.equal(s.state.population,40);
    s.setPaused(false);await until(e,()=>!s.busy);assert.equal(e.commits.length,1);
  });
  await test('navigation cancellation discards future trades; explicit finish commits exactly once',async()=>{
    const e=scenario(),s=e.s;s.playWave(0);await until(e,()=>s.stage.dataset.phase==='decision');s.cancel();await e.tick(20000);
    assert.equal(e.commits.length,0);assert.equal(s.pending,null);assert.equal(s.state.population,40);assert.equal(s.poolFunds,0);
    s.playWave(0);await until(e,()=>s.stage.dataset.phase==='funding');s.finish();s.finish();await e.tick(20000);
    assert.equal(e.commits.length,1);assert.deepEqual(JSON.parse(JSON.stringify(e.state())),R.marketWave(R.initialState(),500,0).state);
  });
  for(const price of [100,250,500])for(const regulation of [0,500])await test(`animated price ${price}, regulation ${regulation} matches the pure model`,async()=>{
    const e=scenario({price,regulation}),s=e.s;s.playWave(0);await until(e,()=>!s.busy);
    assert.deepEqual(JSON.parse(JSON.stringify(e.state())),R.marketWave(R.initialState(),price,regulation).state);assert.equal(s.poolFunds,e.state().marketBalance);
    assert.equal(s.motionTasks.size,0);assert.equal(s.waits.size,0);assert.equal(s.animations.size,0);
  });
  await test('blocked orders visibly remove funds at the checkpoint',async()=>{
    const e=scenario({regulation:500}),s=e.s;s.playWave(0);await until(e,()=>s.pending?.entries.some(entry=>entry.fundsRemoved));
    assert.ok(s.poolFunds<1500);assert.ok(s.feedbackLayer.querySelectorAll('.trade-cancelled-order').length>0);assert.equal(s.state.population,40);
    await until(e,()=>!s.busy);assert.equal(s.poolFunds,300);assert.equal(s.state.blocked,3);assert.equal(s.state.population,40);
  });
  await test('zero price drains old orders using their previous reward before recovery',async()=>{
    const initial={...R.initialState(),marketBalance:800,marketPrice:500,refused:[true,true,true]};const e=scenario({price:0,state:initial}),s=e.s;s.playWave(0,{fund:false});await until(e,()=>!s.busy);
    assert.deepEqual(JSON.parse(JSON.stringify(e.state())),R.marketWave(initial,0,0,0,{fund:false}).state);assert.equal(s.state.marketPrice,500);
  });
  await test('raising price while hunters consider the market funds more arrivals in the same round',async()=>{
    const e=scenario({price:100}),s=e.s;s.playWave(0);await until(e,()=>s.stage.dataset.phase==='decision');e.setParameters(500,0);await until(e,()=>!s.busy);
    assert.deepEqual(JSON.parse(JSON.stringify(e.state())),R.marketWave(R.initialState(),500,0).state);
  });
  await test('stopping during an airborne deposit preserves its original price and does not add future deposits',async()=>{
    for(const skip of [false,true]){
      const e=scenario(),s=e.s;s.playWave(0);await e.tick(40);e.setParameters(0,0);if(skip)s.finish();else await until(e,()=>!s.busy);
      assert.equal(s.state.population,40);assert.equal(s.state.marketBalance,300);assert.equal(s.state.marketPrice,500);assert.equal(e.commits.length,1);
    }
  });
  await test('a hidden birth waits without creating or growing a life, then resumes once',async()=>{
    let initial=R.marketWave(R.initialState(),500,0).state;initial.refused=[true,true,true];
    // Accumulate growth through ordinary unfunded rounds; recovery no longer
    // guarantees a birth on its first call. Stop just before the next birth.
    for(let warmup=0;R.recover(initial,{demandStopped:true}).kind!=='born';warmup++){
      assert.ok(warmup<100,'quiet rounds should accumulate enough growth for a birth');
      initial=R.marketWave(initial,0,0,warmup,{fund:false}).state;
    }
    const e=scenario({price:0,state:initial}),s=e.s,plan=R.recover(initial,{demandStopped:true});s.playBirth(plan);
    await e.tick(100);e.document.hidden=true;e.document.emit('visibilitychange');await e.tick(10000);
    assert.equal(s.state.population,initial.population);assert.equal(e.commits.length,0);
    e.document.hidden=false;e.document.emit('visibilitychange');await until(e,()=>s.stage.dataset.phase==='growing');s.setPaused(true);
    const before=snapshot(s);await e.tick(10000);assert.equal(snapshot(s),before);assert.equal(e.commits.length,1);
    s.setPaused(false);await until(e,()=>!s.busy);assert.equal(e.commits.length,1);assert.equal(s.state.population,initial.population+1);
  });
  console.log(`${passed} scene pause and market integration checks passed.`);
}
module.exports={installAnimationClock,scenario,until};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
