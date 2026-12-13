'use strict';
const survival=(()=>{
  const rules={limit:360,firstDrop:6,earliestExit:19,hold:2.6,cargo:6,near:26,hostiles:6};
  const traits=[['light',.69,1.02,0],['swift',.81,1.29,0],['heavy',1.27,.78,.17],['elite',1.60,1.17,.19],['boss',2.65,.91,.24]];
  const pools=[['parts','alloy','firechip'],['parts','radarchip','feeder','thruster'],['parts','shield','overclock','bastion'],['parts','renewal','barrier','vector']];
  const supplyPool=['repairkit','cannon','missile','alloy','firechip','parts','plate','feeder','cell','tracker','rack','thruster','steering','rounds','bumper','repair'];
  const stageCargo=[null,null,'radarchip','cell','cell'];
  const upgrades=[
    ['Heavy plating','机体强化',{hp:14,armor:.035}],['Rapid feeder','机炮射速',{gunRate:.09}],['Damage amplifier','机炮伤害',{gunDamage:.10}],
    ['Vector control','强化转向',{turn:.09}],['Salvo reserve','导弹扩容',{missiles:3,tracking:.08}],['Field repairs','局内修复',{}]
  ];
  const supplies={fuelcache:['Fuel cache','燃油补给'],shieldcache:['Shield charge','护盾补给'],surge:['Thrust surge','短时推进']};
  const lootName=item=>supplies[item]?textFor(...supplies[item]):item==='parts'?textFor('Parts','装备零件'):textFor(patrolCatalog.items[item].name,patrolCatalog.items[item].zh);
  function start(run){
    run.expedition={cargo:[],drops:[],exit:null,hold:0,stage:0,spawnAt:run.config.insured?29:8,supplyAt:rules.firstDrop,choices:[],upgrades:0,temporary:{},crafts:0,
      threats:0,extracted:false,nextChoice:2,readout:'',noteTime:-90};
    run.wave=1;
  }
  function exercise(run,id){
    start(run);
    const s=run.expedition;
    s.exercise=id;s.spawnAt=Infinity;s.supplyAt=Infinity;
    const axes=frameAxes(ship.yaw,ship.pitch,0);
    const point=distance=>add(ship.p,mul(axes.f,distance));
    if(id==='loot') drop(run,'parts',point(66),2);
    if(id==='craft'){drop(run,'alloy',point(58));drop(run,'plate',point(94));}
    if(id==='extract'){
      s.cargo.push('parts');s.exit={p:point(119),short:'EXIT',radius:67,active:true,drawGate:true};game.goals.push(s.exit);
    }
  }
  function ahead(range,x=0){
    const axes=frameAxes(ship.yaw,0,0), p=add(ship.p,add(mul(axes.f,range),mul(axes.r,x)));
    return game.safePoint(p[0],p[1],p[2]);
  }
  function drop(run,item,p,count=1){
    const s=run.expedition;
    if(s.drops.length>=12) s.drops.shift().active=false;
    const goal={p:[...p],short:item==='parts'?'PARTS':item.toUpperCase(),active:true,radius:rules.near,item,count,expires:run.time+34};
    s.drops.push(goal);game.goals.push(goal);
  }
  function kill(run,actor){
    const s=run.expedition;
    if(!s||actor.team!=='enemy'||actor.ground) return;
    const tier=Math.min(pools.length-1,actor.params.threat||0),pool=pools[tier];
    const item=pool[Math.floor(game.random()*pool.length)];
    drop(run,item,actor.p,item==='parts'?2+tier:1);
  }
  function applyBuild(run){
    const s=run.expedition, old=run.build;
    run.build=loadout.combat(run.loadout,s.temporary);
    ship.maxHp=run.build.hp;
    ship.hp=clamp(ship.hp+Math.max(0,run.build.hp-old.hp),0,ship.maxHp);
    run.reserve=Math.min(run.build.missiles,run.reserve+Math.max(0,run.build.missiles-old.missiles));
  }
  function action(run,action){
    const s=run.expedition;
    if(!s) return;
    if(action==='discard'){
      const item=s.cargo.shift();
      if(item) game.notify(['DISCARDED '+lootName(item),'已丢弃 '+lootName(item)],1);
      return;
    }
    if(action==='craft'){
      const recipe=Object.entries(patrolCatalog.items).find(([,data])=>data.recipe?.every(id=>s.cargo.includes(id)));
      if(!recipe){game.notify(['NO MATCHING COMPONENTS','背包中没有配方所需组件']);return;}
      const [id,data]=recipe;
      for(const component of data.recipe) s.cargo.splice(s.cargo.indexOf(component),1);
      s.cargo.push(id);s.crafts++;
      for(const [key,value] of Object.entries(data.mods)) s.temporary[key]=(s.temporary[key]||0)+value*.5;
      applyBuild(run);game.notify(['FIELD CRAFT COMPLETE','已合成局内装备'],2,'team');return;
    }
    const index=Number(action.at(-1))-1,chosen=s.choices[index];
    if(!chosen) return;
    const [en,zh,mods]=upgrades[chosen.id];
    for(const [key,value] of Object.entries(mods)) s.temporary[key]=(s.temporary[key]||0)+value;
    if(chosen.id===5) ship.hp=Math.min(ship.maxHp,ship.hp+26);
    s.upgrades++;s.choices=[];applyBuild(run);game.notify([en,zh],2,'team');
  }
  function spawn(run){
    const s=run.expedition;
    const tier=s.stage>=4&&s.threats%6===0?4:Math.min(3,Math.floor(game.random()*(s.stage+1)));
    const [role,hp,turn,armor]=traits[tier];
    const degrees=(game.random()-.5)*(s.stage>=2?4.5:1.6);
    const range=155+game.random()*60,yaw=ship.yaw+degrees;
    const p=add(ship.p,mul(frameAxes(yaw,0,0).f,range));
    const challenge=Math.min(.25,s.upgrades*.025+run.kills*.008);
    game.createActor('enemy',game.safePoint(p[0],p[1]+7,p[2]),{title:role.toUpperCase()+' '+(++s.threats),
      yaw:yaw+Math.PI,hp:70*hp*(1+challenge),turn,armor,threat:tier});
    if(tier>=3) game.notify(['ELITE CONTACT','精英敌机接近'],2.2,'danger');
  }
  function tick(run,dt){
    const s=run.expedition;
    if(!s.exercise&&run.time>=rules.limit){game.finish(false,['Extraction window expired','撤离窗口已关闭']);return;}
    if(!s.exercise){
      const next=Math.min(4,Math.floor(run.time/58));
      if(next>s.stage){
        s.weather=['clear','fog','rain','storm','cycle'][next];
        drop(run,['fuelcache','shieldcache','surge','repairkit'][next-1],ahead(108,12));
        if(stageCargo[next]) drop(run,stageCargo[next],ahead(155,-45));
        game.notify(['RISK '+(next+1)+' · SUPPLY SIGNAL','危险等级 '+(next+1)+' · 发现补给信号'],2);
      }
      s.stage=next;run.wave=s.stage+1;
    }
    if(run.time>=s.spawnAt&&game.enemies().length<Math.min(rules.hostiles,s.stage+2)){
      spawn(run);s.spawnAt=run.time+Math.max(5,16-s.stage*2);
    }
    if(run.time>=s.supplyAt){
      const item=s.supplyAt===rules.firstDrop?'parts':supplyPool[Math.floor(game.random()*supplyPool.length)];
      drop(run,item,ahead(76,s.supplyAt===rules.firstDrop?0:(game.random()-.5)*48),item==='parts'?2:1);
      s.supplyAt=run.time+38;
    }
    for(const cache of s.drops) if(cache.active){
      if(run.time>cache.expires){cache.active=false;continue;}
      if(length(sub(cache.p,ship.p))>cache.radius) continue;
      if(cache.item==='shieldcache') run.shield=Math.min(62,run.shield+26);
      else if(cache.item==='surge') s.surgeUntil=run.time+12;
      else if(cache.item==='fuelcache') ship.fuel=Math.min(100,ship.fuel+40);
      else if(cache.item==='cannon') run.ammo=Math.min(run.build.ammo,run.ammo+62);
      else if(cache.item==='missile') run.reserve=Math.min(run.build.missiles,run.reserve+3);
      else if(cache.item==='repairkit') run.repairs=Math.min(4,run.repairs+1);
      else{
        if(s.cargo.length>=rules.cargo){
          if(run.time-s.noteTime>=3){game.notify(['CARGO FULL','货舱已满'],1);s.noteTime=run.time;}
          continue;
        }
        for(let n=0;n<cache.count&&s.cargo.length<rules.cargo;n++) s.cargo.push(cache.item);
      }
      cache.active=false;game.notify(['PICKED UP '+lootName(cache.item),'已拾取 '+lootName(cache.item)],1.6,'team');game.playCue('select');
    }
    s.drops=s.drops.filter(cache=>cache.active);
    for(let i=game.goals.length-1;i>=0;i--) if(!game.goals[i].active) game.goals.splice(i,1);
    if(!s.choices.length&&run.kills>=s.nextChoice&&s.upgrades<7){
      const candidates=upgrades.map((_,id)=>({id,random:game.random()})).sort((a,b)=>a.random-b.random);
      s.choices=candidates.slice(0,3);s.nextChoice+=2;
    }
    if(!s.exercise&&!s.exit&&run.time>=(s.reopenAt||rules.earliestExit)&&(s.cargo.length||run.kills)){
      s.exit={p:ahead(152),closes:run.time+44,short:'EXIT',radius:67,active:true,drawGate:true};game.goals.push(s.exit);
      game.notify(['EXTRACTION OPEN','撤离点已开启'],2.3,'team');
    }
    if(s.exit&&!s.exercise&&run.time>(s.exit.closes||Infinity)){
      s.exit.active=false;s.exit=null;s.hold=0;s.reopenAt=run.time+15;
      game.notify(['NEXT EXIT IN 15 S','下一处撤离点将在 15 秒后开放'],2.2);
    }
    if(s.exit){
      const near=length(sub(s.exit.p,ship.p))<s.exit.radius;
      const clean=run.time-(run.lastDamage??-99)>2;
      if(near&&clean) s.hold+=dt;else s.hold=0;
      const distance=Math.round(length(sub(s.exit.p,ship.p))*FEET_PER_UNIT*.3048);
      s.readout=near?textFor('Extracting ','正在撤离 ')+s.hold.toFixed(1)+' / '+rules.hold+' s':textFor('Extraction ','撤离点 ')+distance+' m';
      if(!s.exercise){
        if(near&&!clean) s.readout=textFor('Interrupted · evade fire','撤离中断 · 规避攻击');
        s.readout+=' · '+Math.ceil(s.exit.closes-run.time)+' s';
      }
      if(s.hold>=rules.hold){s.extracted=true;if(!s.exercise) game.finish(true,['Extraction complete','成功撤离']);}
     }else s.readout=s.reopenAt?textFor('Next gate in ','下一撤离点 ')+Math.ceil(s.reopenAt-run.time)+' s':
      s.cargo.length||run.kills?textFor('Gate opens in ','撤离点将在 ')+Math.max(0,Math.ceil(rules.earliestExit-run.time))+' s':
      textFor('Collect cargo to open extraction','收集战利品以开启撤离');
  }
  function result(run){
    const s=run.expedition,cargo=s.extracted?s.cargo:s.cargo.filter(id=>id==='parts').slice(0,2);
    return {extracted:s.extracted,cargo:cargo.reduce((all,id)=>(all[id]=(all[id]||0)+1,all),{}),
      ammo:Math.floor(run.ammo),missiles:Math.floor(run.reserve),repairs:run.repairs,crafts:s.crafts};
  }
  const choiceNames=s=>s.choices.map(choice=>textFor(...upgrades[choice.id].slice(0,2)));
  return {rules,supplies,upgrades,pools,traits,supplyPool,stageCargo,start,exercise,kill,tick,action,result,choiceNames,lootName};
})();
