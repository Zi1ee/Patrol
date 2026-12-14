'use strict';
const survival=(()=>{
  const rules={limit:360,firstDrop:6,earliestExit:19,hold:2.5,cargo:10,maxCargo:18,near:26,hostiles:4};
  // Opening crates teach a real recipe before the first exit. Later crates rotate.
  const opening=['parts','firechip','feeder'];
  const pressure=[2,2,3,3,4],spacing=[17,17,16,15,12];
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
    if(run.config.mode==='survival'){
      fieldBay.init(run);run.expedition.nextChoice=1;
    }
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
    if(!s.exercise)s.credits+=fieldBay.budget(s.stage).kill;
    const tier=Math.min(pools.length-1,actor.params.threat||0),pool=pools[tier];
    const item=pool[Math.floor(game.random()*pool.length)];
    drop(run,item,actor.p,item==='parts'?2+tier:1);
  }
  function applyBuild(run){
    if(fieldBay.enabled(run)){fieldBay.rebuild(run);return;}
    const s=run.expedition, old=run.build;
    run.build=loadout.combat(run.loadout,s.temporary);
    ship.maxHp=run.build.hp;
    ship.hp=clamp(ship.hp+Math.max(0,run.build.hp-old.hp),0,ship.maxHp);
    run.reserve=Math.min(run.build.missiles,run.reserve+Math.max(0,run.build.missiles-old.missiles));
  }
  function action(run,action){
    const s=run.expedition;
    if(!s) return;
    // The academy retains its direct B/J drills. In Survival only confirmed
    // warehouse orders may consume, enhance or discard items.
    if(!s.exercise&&(action==='craft'||action==='discard'))return;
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
  // Pure fictional progression; no random draws or jumps to existing actors.
  const enemyLevel=(seconds,chapter=0)=>clamp(1+Math.floor(Math.max(0,seconds)/(chapter?90:27))+
    Math.floor(Math.max(0,chapter-1)/3),1,14);
  const enemyDurability=level=>1+loadout.effectiveSteps(clamp(level,1,14)-1)*.045;
  const enemyPressure=level=>1+loadout.effectiveSteps(clamp(level,1,14)-1)*.022;
  function spawn(run){
    const s=run.expedition;
    const tier=s.stage>=4&&s.threats%6===0?4:Math.min(3,Math.floor(game.random()*(s.stage+1)));
    const [role,hp,turn,armor]=traits[tier];
    const degrees=(game.random()-.5)*(s.stage>=2?4.5:1.6);
    const range=155+game.random()*60,yaw=ship.yaw+degrees;
    const p=add(ship.p,mul(frameAxes(yaw,0,0).f,range));
    const level=enemyLevel(run.time);
    const challenge=Math.min(.08,s.upgrades*.006+run.kills*.002);
    game.createActor('enemy',game.safePoint(p[0],p[1]+7,p[2]),{title:role.toUpperCase()+' '+(++s.threats),
      yaw:yaw+Math.PI,hp:70*hp*(enemyDurability(level)+challenge),turn,armor,threat:tier,level});
    if(tier>=3) game.notify(['ELITE CONTACT','精英敌机接近'],2.2,'danger');
  }
  function tick(run,dt){
    const s=run.expedition;
    if(!s.exercise&&run.time>=rules.limit){game.finish(false,['Extraction window expired','撤离窗口已关闭']);return;}
    if(!s.exercise){
      fieldBay.retain(run);
      const next=Math.min(4,Math.floor(run.time/58));
      if(next>s.stage){
        fieldBay.resupply(run,next);
        s.weather=['clear','fog','rain','storm','cycle'][next];
        drop(run,['fuelcache','shieldcache','surge','repairkit'][next-1],ahead(108,12));
        if(stageCargo[next]) drop(run,stageCargo[next],ahead(155,-45));
        game.notify(['STAGE '+(next+1)+' · TURN + SUPPLIES','阶段 '+(next+1)+' · 转向提升，弹药与血包已补给'],3,'team');
      }
      s.stage=next;run.wave=s.stage+1;
    }
    if(run.time>=s.spawnAt&&game.enemies().length<pressure[s.stage]){
      spawn(run);s.spawnAt=run.time+spacing[s.stage];
    }
    if(run.time>=s.supplyAt){
      const first=opening[s.delivery++],item=first||supplyPool[Math.floor(game.random()*supplyPool.length)];
      drop(run,item,ahead(76,first?0:(game.random()-.5)*38),item==='parts'?2:1);
      s.supplyAt=run.time+(s.delivery<opening.length?4:15);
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
        const free=(s.capacity||rules.cargo)-s.cargo.length;
        if(free<=0){
          if(run.time-s.noteTime>=3){
            const key=formatKey(options.keys.craft);
            game.notify(['CARGO FULL · '+key+' MANAGE','仓库已满 · '+key+' 整理或扩容'],2);s.noteTime=run.time;
          }
          continue;
        }
        const picked=Math.min(free,cache.count);
        if(s.exercise){for(let n=0;n<picked;n++)s.cargo.push(cache.item);}
        else fieldBay.pickup(run,cache.item,picked);
        cache.count-=picked;
        if(cache.count>0)continue;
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
      s.exit.active=false;s.exit=null;s.inExit=false;s.hold=0;s.reopenAt=run.time+15;
      game.notify(['NEXT EXIT IN 15 S','下一处撤离点将在 15 秒后开放'],2.2);
    }
    if(s.exit){
      const near=ship.alive&&s.exit.active&&length(sub(s.exit.p,ship.p))<s.exit.radius;
      const held=run.config.formal?Boolean(run.commandFrame&replay.queued('extract')):input.keys.has(options.keys.extract);
      s.inExit=near;
      s.hold=near&&held?Math.min(rules.hold,s.hold+dt):0;
      if(s.hold>rules.hold-1e-8)s.hold=rules.hold;
      const distance=Math.round(length(sub(s.exit.p,ship.p))*FEET_PER_UNIT*.3048);
      const key=formatKey(options.keys.extract);
      s.readout=near?textFor('In EXIT · closes in ','已进入 EXIT · 剩余 '):
        textFor('EXIT ','撤离点 ')+distance+' m · '+textFor('Hold ','长按 ')+key+' · ';
      if(!s.exercise)s.readout+=Math.ceil(s.exit.closes-run.time)+' s';
      if(near&&s.hold>=rules.hold){s.extracted=true;if(!s.exercise)game.finish(true,['Extraction complete','成功撤离']);}
     }else s.readout=s.reopenAt?textFor('Next gate in ','下一撤离点 ')+Math.ceil(s.reopenAt-run.time)+' s':
      s.cargo.length||run.kills?textFor('Gate opens in ','撤离点将在 ')+Math.max(0,Math.ceil(rules.earliestExit-run.time))+' s':
      textFor('Collect cargo to open extraction','收集战利品以开启撤离');
  }
  function result(run){
    const s=run.expedition,cargo=s.extracted?s.cargo:s.cargo.filter(id=>id==='parts').slice(0,2);
    const carried=s.carry||{ammo:run.ammo,reserve:run.reserve,repairs:run.repairs};
    return {extracted:s.extracted,capacity:s.capacity||rules.cargo,cargo:cargo.reduce((all,id)=>(all[id]=(all[id]||0)+1,all),{}),
      ammo:Math.floor(carried.ammo),missiles:Math.floor(carried.reserve),repairs:carried.repairs,crafts:s.crafts};
  }
  const choiceNames=s=>s.choices.map(choice=>textFor(...upgrades[choice.id].slice(0,2)));
  return {rules,supplies,upgrades,pools,traits,supplyPool,stageCargo,opening,enemyLevel,enemyDurability,enemyPressure,start,exercise,kill,tick,action,result,choiceNames,lootName};
})();
