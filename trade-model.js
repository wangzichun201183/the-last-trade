/* Each submitted trade commits once; manual and automatic scenes share these rules. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.TradeRules=api;})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  const MAX=500,INITIAL=40,BUYERS=3,HUNTER_REWARD=300,HUNTER_COST=HUNTER_REWARD,BIRTH_RATE=.03;
  function initialState(){return {population:INITIAL,totalCaptured:0,totalBorn:0,birthCarry:0,completed:0,attempts:0,blocked:0,blockCarry:.5,marketBalance:0,marketPrice:100,received:Array(BUYERS).fill(0),refused:Array(BUYERS).fill(false)};}
  function validate(s){if(!s||!Number.isInteger(s.population)||s.population<0||s.population>INITIAL||!Number.isInteger(s.totalCaptured)||!Number.isInteger(s.totalBorn??0)||(s.totalBorn??0)<0||!Number.isFinite(s.birthCarry??0)||(s.birthCarry??0)<0||(s.birthCarry??0)>=1||s.population+s.totalCaptured!==INITIAL+(s.totalBorn??0)||!Array.isArray(s.received)||s.received.length!==BUYERS||s.received.some(n=>!Number.isInteger(n)||n<0)||s.received.reduce((a,b)=>a+b,0)!==s.totalCaptured||!Array.isArray(s.refused)||s.refused.length!==BUYERS||s.refused.some(v=>typeof v!=='boolean')||!Number.isFinite(s.blockCarry)||s.blockCarry<0||s.blockCarry>=1||!['completed','attempts','blocked'].every(k=>Number.isInteger(s[k])&&s[k]>=0))throw new TypeError('Invalid trade state');}
  function copy(s){const marketBalance=s.marketBalance??0,marketPrice=s.marketPrice??100;if(!Number.isFinite(marketBalance)||marketBalance<0)throw new TypeError('Invalid market balance');if(!Number.isFinite(marketPrice)||marketPrice<=0||marketPrice>MAX)throw new TypeError('Invalid funded market price');return {...s,totalBorn:s.totalBorn??0,birthCarry:s.birthCarry??0,marketBalance,marketPrice,received:[...s.received],refused:[...s.refused]};}
  function buyer(i){if(!Number.isInteger(i)||i<0||i>=BUYERS)throw new RangeError('Unknown buyer');}
  function value(n){if(!Number.isFinite(n))throw new TypeError('A slider value must be finite');return Math.max(0,Math.min(MAX,n));}
  // Teaching assumptions: higher prices raise earnings and the response to a money pool.
  // A zero slider stops deposits; it does not rewrite the price of existing demand.
  function hunterReward(priceOrState=100){const price=value(typeof priceOrState==='object'?(priceOrState?.marketPrice??100):priceOrState);return Math.round(275+(price||100)/4);}
  function canHunt(state){const s=copy(state);return s.population>0&&s.marketBalance>=hunterReward(s);}
  function assumptions({interception=.85,birthRate=BIRTH_RATE}={}){
    if(!Number.isFinite(interception)||interception<0||interception>1||!Number.isFinite(birthRate)||birthRate<0||birthRate>1)throw new RangeError('Invalid model assumptions');
    return {interception,birthRate};
  }
  function transact(state,price,regulation,index,honorRefusal=true,interception=.85){
    validate(state);buyer(index);price=value(price);regulation=value(regulation);const s=copy(state);
    if(honorRefusal&&s.refused[index])return {state:s,kind:'refused',captured:0};
    s.attempts++;
    if(price===0)return {state:s,kind:'no-price',captured:0};
    if(s.population===0)return {state:s,kind:'empty',captured:0};
    const score=s.blockCarry+interception*regulation/MAX;
    const stopped=score>=1;s.blockCarry=score-Math.floor(score);
    if(stopped){s.blocked++;return {state:s,kind:'blocked',captured:0};}
    const captured=1; // One successful delivery leaves one empty place.
    s.population-=captured;s.totalCaptured+=captured;s.received[index]+=captured;s.completed++;
    return {state:s,kind:'traded',captured};
  }
  function trade(state,price,regulation,index){return transact(state,price,regulation,index);}
  function recruitCount(balance,population=INITIAL,{intro=false,price=100}={}){
    if(!Number.isFinite(balance)||balance<0)throw new TypeError('Invalid market balance');
    if(!Number.isInteger(population)||population<0||population>INITIAL)throw new RangeError('Invalid population');
    if(typeof intro!=='boolean')throw new TypeError('Invalid recruitment option');
    price=value(price)||100;
    const reward=hunterReward(intro?100:price),spacing=650-price/2;
    // More funds support more entrants. Higher earnings lower their hesitation;
    // only the available reward budget limits the group, never an arbitrary crowd cap.
    const count=balance<reward?0:Math.min(Math.floor(balance/reward),1+Math.floor((balance-reward)/spacing));
    return population===0?0:intro?Math.min(1,count):count;
  }
  function fundMarket(state,price,{intro=false,fund=true,paid=[]}={}){
    validate(state);price=value(price);
    if(typeof intro!=='boolean'||typeof fund!=='boolean')throw new TypeError('Invalid market options');
    if(!Array.isArray(paid)||paid.some(amount=>!Number.isFinite(amount)||amount<0))throw new TypeError('Invalid deposits');
    const before=copy(state),amount=price===0?0:intro?100:price;
    const deposits=fund&&amount>0?before.refused.flatMap((refused,buyerIndex)=>{const remaining=Math.max(0,amount-(paid[buyerIndex]||0));return refused||!remaining?[]:[{buyerIndex,amount:remaining}];}):[];
    const fundedBalance=before.marketBalance+deposits.reduce((sum,deposit)=>sum+deposit.amount,0);
    if(!Number.isFinite(fundedBalance))throw new RangeError('Market balance overflow');
    const fundedState={...copy(before),marketBalance:fundedBalance,marketPrice:deposits.length?(intro?100:price):before.marketPrice};
    return {before,fundedState,deposits,fundedBalance};
  }
  function resolveHunter(state,regulation,buyerIndex,{interception=.85}={}){
    assumptions({interception});
    validate(state);buyer(buyerIndex);regulation=value(regulation);
    const before=copy(state);
    const offeredReward=hunterReward(before);
    if(before.marketBalance<offeredReward)return {before,state:copy(before),kind:'no-funds',reward:0,removed:0,targets:[]};
    const result=transact(before,1,regulation,buyerIndex,false,interception),reward=result.kind==='traded'?offeredReward:0;
    // An intercepted order is cancelled. Its funds leave demand rather than
    // financing unlimited retries, and the hunter receives no payment.
    const removed=result.kind==='blocked'?offeredReward:0;
    const next={...result.state,marketBalance:result.state.marketBalance-reward-removed};
    return {before,state:copy(next),kind:result.kind,reward,removed,targets:Array.from({length:result.captured},(_,i)=>before.population-1-i)};
  }
  function marketWave(state,price,regulation,turn=0,{intro=false,fund=true,interception=.85,birthRate=BIRTH_RATE}={}){
    assumptions({interception,birthRate});
    validate(state);price=value(price);regulation=value(regulation);
    if(!Number.isInteger(turn)||turn<0)throw new RangeError('Invalid market turn');
    const {before,fundedState,deposits,fundedBalance}=fundMarket(state,price,{intro,fund});
    const recruited=recruitCount(fundedBalance,before.population,{intro,price:fundedState.marketPrice});
    let current=copy(fundedState);
    const entries=[];
    for(let sellerIndex=0;sellerIndex<recruited;sellerIndex++){
      const buyerIndex=intro?0:(turn+sellerIndex)%BUYERS;
      // Funds already in the market represent existing demand, even after buyers stop depositing.
      const result=resolveHunter(current,regulation,buyerIndex,{interception});current=result.state;
      entries.push({buyerIndex,sellerIndex,...result});
    }
    const reproduction=reproduce(current,{intro,birthRate});
    return {before,fundedState,state:copy(reproduction.state),reproduction,deposits,fundedBalance,remainingBalance:current.marketBalance,entries,recruited};
  }
  // One density-dependent teaching rule for every round, with or without hunting.
  // Fractional growth carries forward; fewer than two survivors cannot reproduce.
  function reproduce(state,{intro=false,birthRate=BIRTH_RATE}={}){
    assumptions({birthRate});
    validate(state);if(typeof intro!=='boolean')throw new TypeError('Invalid reproduction option');
    const before=copy(state),next=copy(before),population=before.population;
    if(intro)return {before,state:next,index:null,parentIndex:null,kind:'quiet'};
    if(population<2||population>=INITIAL){next.birthCarry=0;return {before,state:next,index:null,parentIndex:null,kind:'quiet'};}
    const accumulated=before.birthCarry+birthRate*population*(1-population/INITIAL),born=Math.min(INITIAL-population,Math.floor(accumulated+1e-10));
    next.birthCarry=Math.max(0,accumulated-born);next.population+=born;next.totalBorn+=born;
    if(next.population===INITIAL)next.birthCarry=0;
    return {before,state:next,index:born?population:null,parentIndex:born?population-1:null,kind:born?'born':'quiet'};
  }
  function recover(state,{demandStopped=false}={}){
    validate(state);if(typeof demandStopped!=='boolean')throw new TypeError('Invalid recovery option');
    const before=copy(state),next=copy(before);
    if((!demandStopped&&!before.refused.every(Boolean))||canHunt(before)||before.population<2||before.population>=INITIAL)
      return {before,state:next,index:null,parentIndex:null,kind:'quiet'};
    return reproduce(before);
  }
  function refuse(state,index,declined=true){validate(state);buyer(index);if(typeof declined!=='boolean')throw new TypeError('Expected a boolean');const s=copy(state);s.refused[index]=declined;return s;}
  // The epilogue is an isolated counterfactual. Each choice uses the same survivors,
  // an empty market, one buyer and the same length of time.
  function giftTrial(population, wildlife){
    if(!Number.isInteger(population)||population<0||population>INITIAL)throw new RangeError('Invalid starting population');
    const state=initialState(),missing=INITIAL-population;
    Object.assign(state,{population,totalCaptured:missing,received:[missing,0,0],refused:[false,true,true]});
    const first=marketWave(state,wildlife?400:0,0,0);
    let last=first.state;
    for(let i=1;i<12;i++)last=reproduce(last).state;
    return {start:population,paid:first.fundedBalance,captured:first.state.totalCaptured-missing,
      born:last.totalBorn,remaining:last.population,rounds:12,market:last.marketBalance};
  }
  function demandTrend(){
    const samples=[];
    for(const stop of [false,true]){
      let current=initialState();
      const row=[current.population];
      for(let i=0;i<120;i++){
        if(stop&&i===24)current=fundMarket(current,500).fundedState;
        current=marketWave(current,stop&&i>=24?0:500,500,i).state;
        if([23,39,63,89,119].includes(i))row.push(current.population);
      }
      samples.push(row);
    }
    return {rounds:[0,24,40,64,90,120],keep:samples[0],stop:samples[1]};
  }
  return Object.freeze({giftTrial,demandTrend,MAX,INITIAL,BUYERS,HUNTER_REWARD,HUNTER_COST,BIRTH_RATE,RECRUIT_COST:HUNTER_COST,initialState,trade,recruitCount,fundMarket,resolveHunter,marketWave,reproduce,recover,refuse,hunterReward,canHunt});
});
