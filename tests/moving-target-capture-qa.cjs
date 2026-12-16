'use strict';
// External geometric regression: a moving life must meet the visible hoop before capture.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {environment,rules:R,assert}=require('./money-qa.cjs');
const {installAnimationClock}=require('./pause-scene-qa.cjs');
const artWindow={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../poly-art.js'),'utf8'),{window:artWindow});
const clone=value=>JSON.parse(JSON.stringify(value));
const rectangle=(left,top,width,height)=>({left,top,width,height,x:left,y:top,right:left+width,bottom:top+height});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
async function until(e,test,limit=30000){for(let t=0;t<limit;t+=8){if(test())return;await e.tick(8);}throw Error('Timed out in '+e.s.stage.dataset.phase);}
// Independently project the real SVG ellipse centre through its rendered CSS transform.
function hoopCenter(net){
  const svg=artWindow.PolyArt.net(),view=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const circle=svg.match(/<ellipse[^>]*cx="([^"]+)"[^>]*cy="([^"]+)"/),cx=Number(circle[1]),cy=Number(circle[2]);
  const text=net.style.transform,move=text.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/),scale=Number(text.match(/scale\(([-\d.]+)\)/)[1]),angle=Number(text.match(/rotate\(([-\d.]+)deg\)/)[1])*Math.PI/180;
  const unit=Math.min(parseFloat(net.style.width)/view[2],parseFloat(net.style.height)/view[3]);
  const dx=(cx-view[2]/2)*unit,dy=(cy-view[3]/2)*unit;
  return {x:Number(move[1])+scale*(dx*Math.cos(angle)-dy*Math.sin(angle)),y:Number(move[2])+scale*(dx*Math.sin(angle)+dy*Math.cos(angle))};
}
function fixture({width=900,mode='normal',reduced=false}={}){
  const e=installAnimationClock(environment(reduced));Object.assign(e.window.PolyArt,artWindow.PolyArt);
  const population=mode==='last'?1:mode==='rapid'?3:40;
  const initial={...R.initialState(),population,totalCaptured:40-population,completed:40-population,attempts:40-population,received:[40-population,0,0],blockCarry:mode==='rapid'?.1:.5};
  const regulation=mode==='rapid'?500:0;let state=clone(initial),explicitSettlement=false;const commits=[],contacts=[],throws=[];
  const s=new e.Scene(new e.Element('div'),{automatic:true,fastAfterFirst:mode==='normal',buyerCount:3,onWave:(turn,options)=>R.marketWave(state,500,regulation,turn,options),onCommit(next){state=next;commits.push(clone(next));}});
  const height=width<600?360:460,baseRect=e.Element.prototype.getBoundingClientRect;let raw=false;
  const rawRect=el=>{
    if(el===s.root||el===s.stage)return rectangle(0,0,width,height);
    if(el===s.grid)return rectangle(width*.02,height*.13,width*.48,height*.78);
    if(el===s.market)return rectangle(width*.745-48,height*.5-53,96,106);
    raw=true;try{return baseRect.call(el);}finally{raw=false;}
  };
  e.Element.prototype.getBoundingClientRect=function(){
    if(raw)return rawRect(this);
    const box=rawRect(this);
    if(!s.stage.contains(this)||!s.finalFocus)return box;
    const c=s.cameraPosition;return rectangle(c.x+box.left*c.scale,c.y+box.top*c.scale,box.width*c.scale,box.height*c.scale);
  };
  Object.defineProperties(s.stage,{clientWidth:{get:()=>width},clientHeight:{get:()=>height}});
  Object.defineProperties(s.grid,{clientWidth:{get:()=>width*.48},clientHeight:{get:()=>height*.78}});
  e.window.innerWidth=width;e.window.innerHeight=height+200;
  for(const cell of s.cells){cell.offsetWidth=width<600?25:42;cell.offsetHeight=width<600?28:46;}
  s.render(state);s.setParameters(500,regulation);s.setActive(true);s.roaming.resize();
  // Use a legal, deterministic escape speed, starting only when the net is thrown.
  // The previous code aimed once, then silently caught this life 15–21px away.
  const flying=new Map();
  s.roaming._step=dt=>{
    for(const index of flying.keys())if(!s.roaming.held.has(index)){
      const walker=s.roaming.walkers[index];walker.y-=52*dt;s.roaming._bound(walker);s.roaming._draw(index);
    }
  };
  s.roaming.walkers.forEach((walker,index)=>{walker.x=s.roaming.width*.5;walker.y=s.roaming.height*.6;s.roaming._draw(index);});
  const throwNet=s._throwNet.bind(s);
  s._throwNet=(pending,index,net,options)=>{
    const record={index,pending,net,aim:s._point(s.cells[index]),start:e.now()};throws.push(record);flying.set(index,record);
    return throwNet(pending,index,net,options);
  };
  const hold=s.roaming.hold.bind(s.roaming);
  s.roaming.hold=index=>{
    const record=flying.get(index);
    if(record&&!record.contact){
      const point=s._point(s.cells[index]),head=hoopCenter(record.net);
      assert.ok(distance(head,point)<.5,`hoop must touch current life: ${JSON.stringify({head,point})}`);
      assert.equal(s.cells[index].classList.contains('is-empty'),false,'life cannot disappear before contact');
      assert.equal(record.pending.lifted,0,'capture count cannot advance before contact');
      assert.equal(commits.length,0);
      record.contact={point,head,time:e.now(),distanceMoved:distance(record.aim,point)};contacts.push(record);
    }
    hold(index);
  };
  const paint=s._paintCell.bind(s);
  s._paintCell=(cell,alive)=>{
    if(!alive&&s.busy&&!explicitSettlement){const record=flying.get(s.cells.indexOf(cell));if(record){assert.ok(record.contact);assert.ok(distance(hoopCenter(record.net),s._point(cell))<.5,'no post-throw hoop teleport');}}
    return paint(cell,alive);
  };
  const turn=mode==='normal'?1:0,options={rapid:mode!=='normal'};
  return {...e,s,initial,contacts,throws,commits,state:()=>state,start:()=>s.playWave(turn,options),settle:action=>{explicitSettlement=true;s[action]();},expected:()=>R.marketWave(initial,500,regulation,turn,options).state};
}
async function run(){
  let passed=0;const test=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
  for(const width of [900,360])for(const mode of ['normal','rapid','last'])await test(`${width}px ${mode}: moving target meets hoop before capture and matches model`,async()=>{
    const e=fixture({width,mode});e.start();await until(e,()=>!e.s.busy);
    assert.ok(e.contacts.length>0);assert.ok(e.contacts.every(c=>c.contact.distanceMoved>0));
    assert.deepEqual(clone(e.state()),e.expected());assert.equal(e.commits.length,1);
    if(mode==='last'){assert.equal(e.state().population,0);assert.equal(e.s.cameraSubject,'departed');}
  });
  for(const mode of ['normal','rapid','last'])await test(`${mode}: pause freezes an in-flight net and prey; resume captures current position`,async()=>{
    const e=fixture({width:360,mode});e.start();await until(e,()=>e.throws.length>0&&e.contacts.length===0);
    e.s.setPaused(true);
    const snapshot=()=>JSON.stringify({net:e.throws.map(t=>t.net.style.transform),prey:e.throws.map(t=>e.s._point(e.s.cells[t.index])),phase:e.s.stage.dataset.phase,hunters:e.s.pending.entries.map(p=>p.hunter),camera:e.s.cameraPosition,state:e.s.state});
    const before=snapshot();await e.tick(2000);assert.equal(snapshot(),before);assert.equal(e.contacts.length,0);assert.equal(e.commits.length,0);
    e.s.setPaused(false);await until(e,()=>!e.s.busy);assert.deepEqual(clone(e.state()),e.expected());assert.equal(e.commits.length,1);
  });
  await test('rapid hunters update their logical position and threat during the visible approach',async()=>{
    const e=fixture({mode:'rapid'});e.start();await until(e,()=>e.throws.length>0);await e.tick(120);
    const {pending}=e.throws[0],field=e.s._sceneRect(e.s.grid),stage=e.s._sceneRect(e.s.stage),threat=e.s.roaming.threats.get(pending);
    const transform=pending.actor.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
    assert.ok(distance(pending.hunter,pending.entrance)>1);assert.equal(threat.target,pending.target);
    assert.ok(Math.abs(pending.hunter.x-Number(transform[1]))<.01);assert.ok(Math.abs(pending.hunter.y-Number(transform[2]))<.01);
    assert.ok(Math.abs(threat.x-(pending.hunter.x-field.left+stage.left))<.01);
    e.s.cancel();
  });
  for(const action of ['cancel','finish'])await test(`${action} in flight leaves no stale contact or duplicate commit`,async()=>{
    const e=fixture({mode:'last'});e.start();await until(e,()=>e.throws.length>0);e.settle(action);await e.tick(5000);
    assert.equal(e.contacts.length,0);assert.equal(e.s.motionTasks.size,0);assert.equal(e.s.animations.size,0);assert.equal(e.s.waits.size,0);
    assert.equal(e.commits.length,action==='finish'?1:0);if(action==='finish')assert.deepEqual(clone(e.state()),e.expected());
  });
  await test('reduced motion places the hoop on the target and still commits once',async()=>{
    const e=fixture({width:360,mode:'last',reduced:true});e.start();await until(e,()=>!e.s.busy);assert.equal(e.contacts.length,1);assert.equal(e.commits.length,1);assert.deepEqual(clone(e.state()),e.expected());
  });
  console.log(`${passed} moving-target capture checks passed.`);
}
run().catch(error=>{console.error(error);process.exitCode=1;});
