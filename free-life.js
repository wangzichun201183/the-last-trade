/* Motion is visual only: it never changes population or submits a trade. */
(function(){
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  class FreeLifeMotion {
    constructor(field,cells){
      this.field=field;this.cells=cells;this.walkers=[];this.active=false;this.paused=false;this.frame=null;this.last=0;this.width=0;this.height=0;this.destroyed=false;this.threat=null;this.threats=new Map();this.held=new Set();
      this.preference=window.matchMedia('(prefers-reduced-motion: reduce)');
      this.visibility=()=>this._sync();this.motionChange=()=>this._sync();
      document.addEventListener('visibilitychange',this.visibility);
      this.preference.addEventListener('change',this.motionChange);
      this.tick=time=>{this.frame=null;if(!this._canMove())return;const dt=this.last?Math.min((time-this.last)/1000,.04):0;this.last=time;this._step(dt);this.frame=window.requestAnimationFrame(this.tick);};
    }
    _canMove(){return this.active&&!this.paused&&!this.destroyed&&!document.hidden&&!this.preference.matches&&this.width>0&&this.height>0;}
    setPaused(value){this.paused=Boolean(value);this._sync();}
    setActive(value){this.active=Boolean(value);if(this.active)this.resize();this._sync();}
    setThreat(point,key='single'){
      if(!point){this.removeThreat(key);return;}
      this.threats.set(key,point);this.threat=point;
    }
    removeThreat(key='single'){
      this.threats.delete(key);this.threat=this.threats.values().next().value||null;
      if(!this.threats.size)this.cells.forEach(cell=>cell.classList.remove('is-fleeing'));
    }
    hold(index){this.held.add(index);this.cells[index]?.classList.remove('is-walking','is-fleeing');}
    clearThreat(){this.threats.clear();this.threat=null;this.held.clear();this.cells.forEach(cell=>cell.classList.remove('is-fleeing'));}
    _dangerFor(walker,index){
      let nearest=null,targeted=null,nearestRange=110,targetedRange=Infinity;
      for(const threat of this.threats.values()){
        const range=Math.hypot(walker.x-threat.x,walker.y-threat.y);
        if(threat.target===index&&range<targetedRange){targeted=threat;targetedRange=range;}
        if(range<nearestRange){nearest=threat;nearestRange=range;}
      }
      return targeted||nearest;
    }
    snapshot(){return this.width&&this.height?this.walkers.map(walker=>({x:walker.x/this.width,y:walker.y/this.height,heading:walker.heading})):null;}
    restore(points){
      if(!points||points.length!==this.cells.length)return;this.resize();if(!this.width||!this.height)return;
      points.forEach((point,index)=>{const walker=this.walkers[index];if(!Number.isFinite(point.x)||!Number.isFinite(point.y))return;walker.x=point.x*this.width;walker.y=point.y*this.height;if(Number.isFinite(point.heading))walker.heading=point.heading;walker.vx=0;walker.vy=0;walker.lean=0;this._bound(walker);this._draw(index);});
    }
    spawnNear(index,parentIndex){
      this.resize();const walker=this.walkers[index],parent=this.walkers[parentIndex];
      if(!walker||!parent||index===parentIndex||this.cells[parentIndex].classList.contains('is-empty')||parent.juvenile||!this.width||!this.height)return null;
      const size=this.cells[index].offsetWidth||30;let best=null,score=-Infinity;
      for(let step=0;step<20;step++){
        const angle=parent.heading+step*Math.PI/10,range=size*(step%2?1.25:1.02),point={x:parent.x+Math.cos(angle)*range,y:parent.y+Math.sin(angle)*range};
        this._bound(point);if(Math.hypot(point.x-parent.x,point.y-parent.y)<size*.7)continue;
        let clearance=size*2;
        this.walkers.forEach((other,j)=>{if(j!==index&&j!==parentIndex&&!this.cells[j].classList.contains('is-empty'))clearance=Math.min(clearance,Math.hypot(point.x-other.x,point.y-other.y));});
        const value=clearance-range*.12;if(value>score){best=point;score=value;}
      }
      if(!best)return null;
      walker.adultSpeed=walker.adultSpeed||walker.speed;walker.speed=walker.adultSpeed*.55;walker.juvenile=true;
      walker.x=best.x;walker.y=best.y;walker.vx=0;walker.vy=0;walker.lean=0;walker.pause=.15;walker.change=2;walker.heading=parent.heading+.5;
      this.held.delete(index);this._draw(index);return {x:walker.x,y:walker.y,parentIndex};
    }
    mature(index){const walker=this.walkers[index];if(!walker)return;walker.juvenile=false;if(walker.adultSpeed)walker.speed=walker.adultSpeed;}
    _sync(){
      if(!this._canMove()){if(this.frame!==null)window.cancelAnimationFrame(this.frame);this.frame=null;this.last=0;this.cells.forEach(cell=>cell.classList.remove('is-walking'));}
      else if(this.frame===null){this.last=0;this.frame=window.requestAnimationFrame(this.tick);}
    }
    resize(){
      const width=this.field.clientWidth,height=this.field.clientHeight;if(!width||!height)return;
      this.padX=(this.cells[0]?.offsetWidth||30)/2+4;this.padY=(this.cells[0]?.offsetHeight||34)/2+7;
      const oldWidth=this.width,oldHeight=this.height;this.width=width;this.height=height;
      if(!this.walkers.length){
        this.cells.forEach((cell,index)=>{
          let best=null,clearance=-1;
          for(let candidate=0;candidate<24;candidate++){
            const point=this._randomPoint();let nearest=Infinity;
            this.walkers.forEach(other=>{nearest=Math.min(nearest,Math.hypot(point.x-other.x,point.y-other.y));});
            if(nearest>clearance){best=point;clearance=nearest;}
          }
          const angle=Math.random()*Math.PI*2;
          const walker={...best,vx:Math.cos(angle)*4,vy:Math.sin(angle)*4,heading:angle,speed:7+Math.random()*8,pause:Math.random()<.2?Math.random()*1.5:0,change:2+Math.random()*6,lean:0};
          this.walkers.push(walker);cell.style.setProperty('--walk-time',`${.36+Math.random()*.22}s`);cell.style.setProperty('--walk-delay',`${-Math.random()*3}s`);cell.dataset.life=String(index);this._draw(index);
        });
      }else{
        this.walkers.forEach((walker,index)=>{
          if(oldWidth&&oldHeight){walker.x*=width/oldWidth;walker.y*=height/oldHeight;}
          this._bound(walker);this._draw(index);
        });
      }
    }
    _randomPoint(){return {x:this.padX+Math.random()*Math.max(0,this.width-2*this.padX),y:this.padY+Math.random()*Math.max(0,this.height-2*this.padY)};}
    _bound(walker){walker.x=clamp(walker.x,this.padX,Math.max(this.padX,this.width-this.padX));walker.y=clamp(walker.y,this.padY,Math.max(this.padY,this.height-this.padY));}
    _draw(index){const walker=this.walkers[index],cell=this.cells[index];cell.style.transform=`translate(${walker.x.toFixed(2)}px,${walker.y.toFixed(2)}px) translate(-50%,-50%) rotate(${walker.lean.toFixed(2)}deg)`;cell.style.zIndex=String(Math.round(walker.y));}
    _step(dt){
      if(!dt)return;const distance=(this.cells[0]?.offsetWidth||30)*1.22;
      const updates=this.walkers.map((walker,index)=>{
        const cell=this.cells[index];if(cell.classList.contains('is-empty')||this.held.has(index)){cell.classList.remove('is-walking','is-fleeing');return null;}
        walker.pause=Math.max(0,walker.pause-dt);walker.change-=dt;
        if(walker.change<=0){walker.heading+=(Math.random()-.5)*2.6;walker.change=3+Math.random()*6;if(Math.random()<.35)walker.pause=.5+Math.random()*1.7;}
        if((walker.x<this.padX+9&&Math.cos(walker.heading)<0)||(walker.x>this.width-this.padX-9&&Math.cos(walker.heading)>0))walker.heading=Math.PI-walker.heading;
        if((walker.y<this.padY+9&&Math.sin(walker.heading)<0)||(walker.y>this.height-this.padY-9&&Math.sin(walker.heading)>0))walker.heading=-walker.heading;
        const speed=walker.pause>0?0:walker.speed;
        let targetX=Math.cos(walker.heading)*speed,targetY=Math.sin(walker.heading)*speed;
        const danger=this._dangerFor(walker,index),awayX=danger?walker.x-danger.x:0,awayY=danger?walker.y-danger.y:0,range=Math.hypot(awayX,awayY);
        const fleeing=Boolean(danger&&(range<110||danger.target===index));cell.classList.toggle('is-fleeing',fleeing);
        if(fleeing){
          const length=Math.max(1,range),run= danger.target===index?48:32;
          let escapeX=awayX/length,escapeY=awayY/length;
          if((walker.x<this.padX+10&&escapeX<0)||(walker.x>this.width-this.padX-10&&escapeX>0)){escapeX=0;escapeY=walker.y<this.height/2?1:-1;}
          if((walker.y<this.padY+10&&escapeY<0)||(walker.y>this.height-this.padY-10&&escapeY>0)){escapeY=0;escapeX=walker.x<this.width/2?1:-1;}
          const weave=Math.sin(walker.change*3+index)*.2;
          targetX=(escapeX-escapeY*weave)*run;targetY=(escapeY+escapeX*weave)*run;walker.pause=0;walker.heading=Math.atan2(targetY,targetX);
        }
        this.walkers.forEach((other,j)=>{
          if(j===index||this.cells[j].classList.contains('is-empty'))return;const awayX=walker.x-other.x,awayY=walker.y-other.y,d=Math.hypot(awayX,awayY),separation=distance*((walker.juvenile?.6:1)+(other.juvenile?.6:1))/2;
          if(d<separation){const force=(separation-d)/separation*60;targetX+=awayX/Math.max(.1,d)*force;targetY+=awayY/Math.max(.1,d)*force;}
        });
        if(walker.x<this.padX+10)targetX+=7;if(walker.x>this.width-this.padX-10)targetX-=7;
        if(walker.y<this.padY+10)targetY+=7;if(walker.y>this.height-this.padY-10)targetY-=7;
        const maximum=fleeing?52:walker.juvenile?11:19,limit=Math.hypot(targetX,targetY);if(limit>maximum){targetX*=maximum/limit;targetY*=maximum/limit;}
        return {targetX,targetY};
      });
      updates.forEach((update,index)=>{
        if(!update)return;const walker=this.walkers[index],blend=1-Math.exp(-dt*2.7);
        walker.vx+=(update.targetX-walker.vx)*blend;walker.vy+=(update.targetY-walker.vy)*blend;
        walker.x+=walker.vx*dt;walker.y+=walker.vy*dt;this._bound(walker);
        walker.lean=clamp(walker.vx/19*3,-7,7);this.cells[index].classList.toggle('is-walking',Math.hypot(walker.vx,walker.vy)>2);this._draw(index);
      });
    }
    destroy(){this.active=false;this.destroyed=true;this.clearThreat();this._sync();document.removeEventListener('visibilitychange',this.visibility);this.preference.removeEventListener('change',this.motionChange);}
  }
  window.FreeLifeMotion=FreeLifeMotion;
})();
