'use strict';
// All prices, recipe choices and state transitions are shared by the live game
// and the offline verifier. The trace contains only a bounded command, never a price or payout.
const fieldBay=(()=>{
  const word=(en,zh)=>textFor(en,zh);
  const maxActions=192;
  const recipes=Object.keys(patrolCatalog.items).filter(id=>patrolCatalog.items[id].recipe);
  const shop=[
    {id:-1,key:'ammo',icon:'cannon',title:['Cannon rounds','机炮弹药'],pack:60,cost:15},
    {id:-2,key:'reserve',icon:'missile',title:['Standard missiles','标准导弹'],pack:3,cost:20},
    {id:-3,key:'repairs',icon:'repairkit',title:['Health kit','维修血包'],pack:1,cost:24},
    {id:-4,key:'stars',icon:'tracker',title:['Star seekers','追踪导弹'],pack:2,cost:35}
  ];
  // Keep opening resources and the first resupply unchanged; later relief
  // is still useful without accumulating at the old linear pace.
  const budgetRows=Object.freeze([
    [8,30,0,0,0,0,0,0,0,0],
    [8,30,30,.055,5,48,3,2,14,20],
    [7,24,26,.042,4,42,3,2,12,18],
    [6,21,22,.032,3,36,2,1,10,14],
    [5,18,20,.025,3,32,2,1,8,12]
  ].map(([pickup,kill,stage,turn,hp,ammo,reserve,stars,shield,fuel])=>
    Object.freeze({pickup,kill,stage,turn,hp,ammo,reserve,stars,shield,fuel})));
  const budget=stage=>budgetRows[clamp(Math.trunc(Number(stage))||0,0,4)];
  const rankFactor=rank=>[0,.25,.46,.64,.80][clamp(Math.trunc(Number(rank))||0,0,4)];
  const enabled=r=>!!r&&r.config.mode==='survival'&&!!r.expedition&&!r.expedition.exercise;
  function init(r){
    const s=r.expedition;
    Object.assign(s,{capacity:survival.rules.cargo,credits:90,stars:3,orders:0,ranks:[],delivery:0,
      carry:{ammo:r.ammo,reserve:r.reserve,repairs:r.repairs},hint:'',hintUntil:0});
    s.temporary.turn=.14;
    rebuild(r);
  }
  function retain(r){
    // Only unspent reserves may be returned. Buying supplies never mints hangar stock.
    const c=r.expedition.carry;
    for(const k of Object.keys(c))c[k]=Math.min(c[k],r[k]);
  }
  function rebuild(r){
    const s=r.expedition,mods={...s.temporary},old=r.build;
    s.cargo.forEach((id,i)=>{
      const rank=s.ranks[i]||0;
      if(!rank)return;
      for(const [k,v] of Object.entries(patrolCatalog.items[id].mods))mods[k]=(mods[k]||0)+v*rankFactor(rank);
    });
    const b=r.build=loadout.combat(r.loadout,mods);
    ship.maxHp=b.hp;
    ship.hp=clamp(ship.hp+Math.max(0,b.hp-old.hp),1,b.hp);
    r.reserve=clamp(r.reserve+Math.max(0,b.missiles-old.missiles),0,b.missiles);
    r.ammo=clamp(r.ammo+Math.max(0,b.ammo-old.ammo),0,b.ammo);
    // Applying an upgrade grants only the increase, not a fresh set of charges.
    r.shield=clamp(r.shield+b.shield-old.shield,0,62);
    const charges=(remaining,key)=>clamp(remaining+Math.ceil(b[key])-Math.ceil(old[key]),0,2);
    r.ward=charges(r.ward,'ward');r.bumpShield=charges(r.bumpShield,'bump');
    retain(r);
  }
  function resupply(r,stage){
    const s=r.expedition,b=budget(stage);
    s.credits+=b.stage;s.temporary.turn+=b.turn;s.temporary.hp=(s.temporary.hp||0)+b.hp;
    rebuild(r);
    r.ammo=Math.min(r.build.ammo,r.ammo+b.ammo);
    r.reserve=Math.min(r.build.missiles,r.reserve+b.reserve);
    r.repairs=Math.min(4,r.repairs+1);s.stars=Math.min(6,s.stars+b.stars);
    r.shield=Math.min(62,r.shield+b.shield);ship.fuel=Math.min(100,ship.fuel+b.fuel);
  }
  function related(s,slot){
    const component=s.cargo[slot];
    return recipes.flatMap((id,i)=>{
      const recipe=patrolCatalog.items[id].recipe;
      if(!recipe.includes(component))return [];
      const other=recipe[0]===component?recipe[1]:recipe[0];
      const mate=s.cargo.findIndex((key,index)=>index!==slot&&key===other);
      return [{id,other,mate,ready:mate>=0,code:-(100+slot*10+i)}];
    });
  }
  const ready=s=>recipes.filter(id=>patrolCatalog.items[id].recipe.every(key=>s.cargo.includes(key)));
  function pickup(r,item,count){
    const s=r.expedition;
    for(let i=0;i<count;i++){s.cargo.push(item);s.ranks.push(0);}
    s.credits+=count*budget(s.stage).pickup;
    const name=survival.lootName,links=related(s,s.cargo.length-1),available=links.filter(x=>x.ready);
    s.hint=available.length?word('Ready: ','可合成：')+available.map(x=>name(x.id)).join(' / '):
      links.length?links.map(x=>name(x.id)+word(' needs ',' 还差 ')+name(x.other)).join(' · '):
      item==='parts'?word('Extract for hangar crafting','撤离带回，可用于机库合成'):word('Upgrade this in Cargo','可在仓库强化，本局生效');
    s.hintUntil=r.time+6;
  }
  const value=(r,item)=>item.key==='stars'?r.expedition.stars:r[item.key];
  const limit=(r,item)=>({ammo:r.build.ammo,reserve:r.build.missiles,repairs:4,stars:6})[item.key];
  function quote(r,code){
    if(!enabled(r)||!ship.alive||r.finish||!Number.isInteger(code)||code>=0)return null;
    const s=r.expedition;
    const plan=(kind,cost,ok,data={})=>({kind,cost,code,...data,ok:ok&&s.orders<maxActions&&s.credits>=cost});
    const offer=shop.find(x=>x.id===code);
    if(offer){
      const count=value(r,offer),cap=limit(r,offer),gain=Math.min(offer.pack,cap-count);
      return plan('buy',offer.cost,gain>0,{offer,count,cap,gain});
    }
    if(code===-5)return plan('expand',s.capacity===10?45:80,s.capacity<survival.rules.maxCargo);
    if(code<=-100){
      const slot=Math.floor((-code-100)/10);
      if(slot>=s.cargo.length)return null;
      const recipe=related(s,slot).find(x=>x.code===code);
      return recipe?plan('craft',0,recipe.ready,{slot,...recipe}):null;
    }
    const drop=code<=-30,slot=-code-(drop?30:10);
    if(slot<0||slot>=s.cargo.length)return null;
    const id=s.cargo[slot],rank=s.ranks[slot]||0;
    return drop?plan('discard',0,true,{slot,id}):plan('upgrade',20+rank*10,id!=='parts'&&rank<4,{slot,rank,id});
  }
  function apply(r,code){
    const q=quote(r,code);
    if(!q?.ok)return false;
    const s=r.expedition;
    s.orders++;s.credits-=q.cost;
    const remove=i=>{s.cargo.splice(i,1);s.ranks.splice(i,1);};
    switch(q.kind){
      case 'buy':
        if(q.offer.key==='stars')s.stars+=q.gain;
        else r[q.offer.key]+=q.gain;
        break;
      case 'expand':s.capacity+=4;break;
      case 'discard':remove(q.slot);rebuild(r);break;
      case 'upgrade':s.ranks[q.slot]=q.rank+1;rebuild(r);break;
      case 'craft':
        remove(Math.max(q.slot,q.mate));remove(Math.min(q.slot,q.mate));
        s.cargo.push(q.id);s.ranks.push(2);s.crafts++;rebuild(r);break;
    }
    s.hint='';s.hintUntil=0;
    return true;
  }
  function submit(r,code){
    if(game.phase!=='paused'||r!==game.run||!apply(r,code))return false;
    if(r.config.formal)r.trace.push([code,0]);
    return true;
  }
  function replayCommand(r,code){
    return game.playing&&r===game.run&&r.config.formal&&apply(r,code);
  }
  return {enabled,init,retain,rebuild,resupply,budget,rankFactor,pickup,related,ready,shop,quote,submit,replayCommand};
})();
