'use strict';
const game=(()=>{
  const active=[], shots=[], wrecks=[], shotPool=[], missilePool=[];
  const tuning={power:1,turn:1,accel:1,cruise:38,protect:true,response:2.8,roll:3.7,stall:0,gain:.037};
  const intro=Object.freeze({p:[484,59,844],yaw:.035,pitch:.012,speed:38,bank:0,roll:0,load:1,climbRate:0,rollRemaining:0,rollDir:1,clearance:59,low:false,boost:false});
  const events=new EventTarget();
  const api={phase:'menu',run:null,actors:active,shots,wrecks,events,pointerGun:false,touchOrigin:null,looking:false,sites:[],goals:[]};
  let serial=0, actorId=0, rng=0x70617472, visibility=0, menuCam=1, lookX=0, lookY=0, mutedTick=0;
  let qualityProfile=null, qualityCooldown=0, lowRateTime=0, highRateTime=0;
  Object.defineProperty(api,'playing',{get:()=>api.phase==='playing'});
  const emit=(name,detail)=>events.dispatchEvent(new CustomEvent(name,{detail}));
  const distance=(a,b)=>length(sub(a,b));
  function random(){
    rng^=rng<<13; rng^=rng>>>17; rng^=rng<<5;
    return (rng>>>0)/4294967296;
  }
  function resetPlayer(){
    Object.assign(ship,intro,{p:[...intro.p],team:'player',id:0,alive:true,hp:100,maxHp:100,gunAt:0,hitFlash:0,
      damageClock:0,fuel:100,throttle:.5,gear:0,gearDown:false,radius:4.2});
    engineSlots.fill(0);syncRack();
  }
  function resetExit(){
    const s=api.run?.expedition;
    if(s?.hold&&!s.extracted){
      s.hold=0;
      // A release and repress between two ticks must still break a continuous hold.
      if(api.run.config.formal)api.run.breakHold=true;
    }
  }
  function clearInput(){
    resetExit();
    input.touchBoost=false;input.touchId=null;input.keys.clear();
    input.x=input.y=input.axisX=input.axisY=0;input.u=input.v=.5;
    api.pointerGun=false;api.touchOrigin=null;api.looking=false;
    lookX=lookY=0;
    if(api.run) api.run.pendingCommands=0;
    all('#touch button').forEach(b=>b.classList.remove('active'));
  }
  function clearRound(){
    clearInput();
    active.length=0;wrecks.length=0;
    for(const shot of shots) recycleShot(shot);
    shots.length=0;
    for(const missile of missiles) recycleMissile(missile);
    missiles.length=0;
    particlePool.push(...particles);particles.length=0;
    marks.length=0;wingTrails.forEach(t=>{t.length=0;});
    api.goals.length=0;api.run=null;
    lastLaunch=clock-10;lastTrail=lastWake=clock;
    frameDebt=0;visibility=0;mutedTick=0;actorId=0;
    resetPlayer();
  }
  function openSetup(view=1){
    if(account.locked){ui.open('account');return;}
    if(typeof view==='number') menuCam=view;
    ui.open('setup');
  }
  function menu(){
    if(api.run?.time>0) saveRun();
    clearRound();
    api.phase='menu';started=false;if(lakeField) setField(lakeField);
    releasePointer();
    skybox.classList.remove('live','paused','ended');
    selectCamera(1);blendTime=1;
    ui.close();ui.refresh();
    if(ready) $('#launch').focus({preventScroll:true});
  }
  function startRound(config,gesture){
    if(account.locked){ui.open('account');return;}
    if(!ready || api.phase==='loading') return;
    const mode=MODES.includes(config.mode)?config.mode:'free';
    const level=mode==='campaign'?campaign.level(config.level):null;
    if(mode==='campaign'&&!level) return;
    if(api.run?.time>0) saveRun();
    if(config.formal) clock=0;
    clearRound();started=false;
    const difficulty=level?.difficulty||(DIFFICULTY[config.difficulty]?config.difficulty:'normal');
    const seed=Number(config.seed)>>>0 || (0x70617472+Math.imul(++serial,2654435761))>>>0;
    rng=seed;
    const chosen={...config,mode,difficulty,seed,count:clamp(Number(config.count)||3,1,8)};
    options.difficulty=difficulty; store.set('options',options);
    if(!options.muted && !sound) toggleSound(true);
    api.phase='loading'; ui.close();ui.refresh();
    capturePointer(gesture);
    const region=mode==='survival'?'basin':mode==='free'?config.region||'lake':'lake';
    loadField(region,seed).then(()=>requestAnimationFrame(()=>{
      if(api.phase!=='loading') return;
      ship.p[1]=Math.max(ship.p[1],surface(ship.p[0],ship.p[2])+18);
      if(mode==='free'&&Number(chosen.altitude)>0){
        const minimum=surface(ship.p[0],ship.p[2])+12;
        ship.p[1]=clamp(Number(chosen.altitude)/FEET_PER_UNIT,minimum,222);
      }
      api.run={config:chosen,profile:DIFFICULTY[difficulty],seed,time:0,distance:0,score:0,kills:0,shots:0,hits:0,taken:0,
        ammo:WEAPONS.cannon.ammo,reserve:WEAPONS.missile.reserve,target:null,lock:0,lockConfirmed:false,gunTarget:null,gunLock:0,damage:0,weaponKills:{},
        note:null,impact:null,shake:0,finish:null,wave:0,nextWave:0,training:0,trainProgress:0,
        usedGun:false,usedMissile:false,runwaySeconds:0,refuelling:false,lowSeconds:0,
        totalSaved:false,hasFuel:mode!=='training'&&(mode!=='free'||(chosen.fuel??options.fuel)),lastKill:-99,seenCamera:menuCam,
        aliveTime:0,currentMission:null,events:{},oldPosition:[...ship.p]};
      if(chosen.formal){api.run.trace=[];api.run.radar=true;}
      loadout.setup(api.run);
      if(mode==='survival') survival.start(api.run);
      if(mode==='dogfight'){
        if(chosen.mission && globalThis.patrolMissions) patrolMissions.start(chosen.mission);
        else spawnGroup(chosen.count,false);
      }
      if(mode==='free' && chosen.enemies) spawnGroup(chosen.count,false);
      if(mode==='free'&&chosen.drones) createActor('enemy',safePoint(488,59,747),{dummy:true,drone:true,title:'TARGET 01',hp:45});
      if(level) campaign.start(api.run,level.id);
      beginFlight();selectCamera(chosen.formal?1:menuCam);blendTime=1;camera=cameraAt(0,true);
      if(level) api.run.campaign.views.add(cameraMode);
      if(mode==='training') tutorial.start(api.run,chosen.lesson??0);
      skybox.classList.remove('paused','ended');
      api.phase='playing';
      if(!chosen.demo) stats.sorties++;
      unlock('flight');ui.refresh();emit('sortie',chosen);
    })).catch(error=>{
      menu();console.error(error);
      if(chosen.ticket&&mode==='survival') ui.open('survival-prep');
    });
  }
  function restart(gesture){
    if(!api.run) return;
    if(api.run.config.ticket&&api.run.expedition){ui.open('survival-prep');return;}
    if(api.run.practice&&api.phase==='paused'){
      startRound({...api.run.config,lesson:api.run.training},gesture);
      return;
    }
    if(api.run.config.ticket) account.launchCampaign(api.run.config.level,gesture);
    else startRound(api.run.config,gesture);
  }
  function togglePause(gesture){
    if(api.phase==='playing'){
      tutorial.action(api.run,'pause');
      api.phase='paused';releasePointer();clearInput();skybox.classList.add('paused');
      ui.open('pause');ui.refresh();refreshAudio();
    }else if(api.phase==='paused'){
      api.phase='playing';skybox.classList.remove('paused');
      ui.close();ui.refresh();refreshAudio();
      capturePointer(gesture);
    }
  }
  function finish(won,reason){
    const run=api.run;
    if(!run || run.finish || !api.playing) return;
    run.finish={won,reason};
    if(run.campaign) run.finish.stars=campaign.finish(run,won);
    if(won && run.taken===0) unlock('clean');
    if(won && run.currentMission){
      stats.missions++;
      run.rating=clamp(Math.floor(100-run.taken*.45-run.time*.08+run.kills*3),1,100);
      stats.rating=Math.max(stats.rating,run.rating);
    }
    if(won&&!run.config.demo) stats.wins++;
    saveRun();
    api.phase='end';releasePointer();clearInput();skybox.classList.add('ended');skybox.classList.remove('paused');
    playCue(won?'victory':'failure');
    ui.open('result');ui.refresh();emit('result',run.finish);
    if(run.config.formal&&run.config.ticket) account.settleCampaign(run);
  }
  function saveRun(){
    const r=api.run;
    if(!r || r.totalSaved || r.config.demo) return;
    stats.seconds+=r.time;stats.distance+=r.distance;
    stats.kills+=r.kills;stats.shots+=r.shots;stats.hits+=r.hits;
    if(r.config.mode==='survival'){
      stats.score=Math.max(stats.score,Math.floor(r.score));
      stats.survival=Math.max(stats.survival,r.aliveTime);
    }
    r.totalSaved=true;store.set('stats',stats);
  }
  function unlock(name){
    if(api.run?.config.demo) return;
    if(stats.achievements.includes(name)) return;
    stats.achievements.push(name);store.set('stats',stats);
    if(name!=='flight') emit('achievement',name);
  }
  function worldReady(){
    api.sites.length=0;
    const places=[['CINDER FIELD','余烬机场',675,820],['ELM STATION','榆林基地',295,569],['GOLDWATER','金水镇',721,360]];
    for(let index=0;index<places.length;index++){
      const [name,zh,px,pz]=places[index];
      let best=null;
      for(let z=pz-55;z<=pz+55;z+=5) for(let x=px-50;x<=px+50;x+=5){
        const center=getGround(x,z);
        if(center<4 || center>110) continue;
        const relief=Math.max(Math.abs(getGround(x,z+32)-center),Math.abs(getGround(x,z-32)-center),
          Math.abs(getGround(x+9,z)-center),Math.abs(getGround(x-9,z)-center));
        const merit=relief*.84+Math.hypot(x-px,z-pz)*.045+center*.045;
        if(!best||merit<best.merit) best={p:V(x,center,z),merit,name,zh,index};
      }
      if(best) api.sites.push(best);
    }
    globalThis.patrolWorld?.installSites();
    ui.ready();
  }
  function safePoint(x,y,z){return V(x,clamp(Math.max(y,surface(x,z)+15),14,222),z);}
  function createActor(team,p,params={}){
    const r=api.run, count=active.filter(a=>a.alive&&a.team===team).length;
    const id=++actorId;
    const title=params.title||(team==='friend'?'WING ':'BOGEY ')+String(count+1).padStart(2,'0');
    const hp=params.hp||(team==='friend'?88:100*r.profile.hp);
    const a={id,team,title,p:[...p],home:[...p],yaw:params.yaw??Math.PI+.08,bank:0,pitch:0,
      speed:params.drone?31:38,hp,maxHp:hp,radius:4.4,alive:true,state:'PATROL',stateAge:0,recheck:0,
      nextShield:params.threat>=3?r.time+4:Infinity,shield:0,ground:false,patrol:id*.42,contact:null,gunAt:.8+random(),hitFlash:0,damageClock:0,
      drone:!!params.drone,escort:!!params.escort,raid:!!params.raid,pose:params.pose||null,params};
    active.push(a);emit('spawn',a);return a;
  }
  function spawnGroup(count,around=false,params={}){
    const group=[];
    for(let i=0;i<count;i++){
      const angle=(around?(i/count)*TAU-.9:((i-(count-1)*.5)*.16))+ship.yaw;
      const offset=around?145+(i%3)*24:133+i*24;
      const p=safePoint(ship.p[0]+Math.sin(angle)*offset,ship.p[1]+9+(i%3)*17,ship.p[2]-Math.cos(angle)*offset);
      group.push(createActor('enemy',p,{yaw:angle+Math.PI,...params}));
    }
    return group;
  }
  function enemies(){return active.filter(a=>a.alive&&a.team==='enemy');}
  function changedState(actor,state){
    if(actor.state===state) return;
    actor.state=state;actor.stateAge=0;
    const counters=api.run.events;
    counters[state]=(counters[state]||0)+1;
    emit('ai',{actor,state});
  }
  function targetFor(actor){
    let target=null, best=Infinity;
    const choose=a=>{
      if(!a.alive || a.team===actor.team) return;
      const v=sub(a.p,actor.p), d=dot(v,v);
      if(d<best){ best=d;target=a; }
    };
    if(actor.team==='enemy') choose(ship);
    for(const a of active) choose(a);
    return target;
  }
  function headingTo(a,b){
    const d=sub(b,a);
    return [Math.atan2(d[0],-d[2]),Math.atan2(d[1],Math.max(.1,Math.hypot(d[0],d[2])))];
  }
  function visibleLine(a,b){
    for(const t of [.24,.49,.74]){
      const p=mixV(a,b,t);
      if(p[1]<surface(p[0],p[2])+2) return false;
    }
    return true;
  }
  function updateActor(a,dt){
    if(a.params.dummy){damageTrail(a,dt);return;}
    if(a.params.threat>=3&&api.run.time>=a.nextShield){
      a.shield=a.params.threat===4?36:19;a.nextShield=api.run.time+21;
    }
    const r=api.run,diff=r.profile;
    a.stateAge+=dt;a.recheck-=dt;a.gunAt-=dt;
    const life=a.hp/a.maxHp;
    const target=a.contact?.alive?a.contact:null;
    const d=target?distance(a.p,target.p):Infinity;
    const facing=frameAxes(a.yaw,a.pitch,0).f;
    const aim=target?dot(normalize(sub(target.p,a.p)),facing):0;
    const threatened=missiles.some(m=>m.target===a && distance(m.p,a.p)<59);
    if(a.recheck<=0){
      a.recheck=diff.react;
      const candidate=targetFor(a);
      const canSee=candidate && distance(candidate.p,a.p)<(a.team==='enemy'?284:240) && visibleLine(a.p,candidate.p);
      if(canSee) a.contact=candidate;
      else if(!target || d>355) a.contact=null;
      if(a.drone) changedState(a,'PATROL');
      else if(life<.27 && a.state!=='REGROUP') changedState(a,a.state==='RETREAT'&&a.stateAge>4?'REGROUP':'RETREAT');
      else if((threatened && a.state!=='EVADE') || (a.hitFlash>.04 && a.state==='ATTACK')) changedState(a,'EVADE');
      else if(a.state==='EVADE' && a.stateAge<1.5) {}
      else if(a.state==='REGROUP' && a.stateAge<3.2) {}
      else if(a.raid && r.currentMission?.base?.alive && d>84) changedState(a,'ATTACK');
      else if(a.contact && canSee){
        if(a.state==='PATROL') changedState(a,'SEARCH');
        else if(d<138 && aim>.82) changedState(a,'ATTACK');
        else changedState(a,'CHASE');
      }else if(a.state==='SEARCH' && a.stateAge>3.6) changedState(a,'REGROUP');
      else if(a.state==='CHASE'||a.state==='ATTACK') changedState(a,'SEARCH');
      else if(a.state!=='SEARCH') changedState(a,'PATROL');
    }
    let goal;
    const base=r.currentMission?.base;
    const capture=(a.raid&&base?.alive&&d>84)?base:null;
    const prey=capture||a.contact;
    const angle=a.patrol+r.time*(a.drone?.10:.16);
    if(a.drone) goal=safePoint(a.home[0]+Math.sin(angle)*24,a.home[1],a.home[2]-Math.cos(angle)*62);
    else if(a.params.runner && d>56 && a.state!=='EVADE' && life>.26) goal=a.params.runner;
    else if(a.escort && a.pose && (d>92||!prey)) goal=safePoint(a.pose[0],a.pose[1],a.pose[2]);
    else if((a.state==='CHASE'||a.state==='ATTACK') && prey?.alive){
      goal=prey.speed?add(prey.p,mul(frameAxes(prey.yaw,prey.pitch,0).f,clamp(d*.09,5,21))):prey.p;
    }else if(a.state==='EVADE'||a.state==='RETREAT'){
      const turn=a.yaw+(a.id%2?1:-1)*(a.state==='EVADE'?1.06:.37);
      goal=add(a.p,V(Math.sin(turn)*64,a.state==='EVADE'?25:15,-Math.cos(turn)*64));
    }else if(a.team==='friend' && !a.escort){
      goal=localToWorld(frameAxes(ship.yaw,0,0),ship.p,V((a.id%2?1:-1)*34,9,-30));
    }else goal=safePoint(a.home[0]+Math.sin(angle)*73,a.home[1]+Math.sin(angle*.8)*11,a.home[2]-Math.cos(angle)*79);
    const [yaw,pitch]=headingTo(a.p,goal);
    const turn=clamp(nearAngle(a.yaw,yaw),-1.1,1.1);
    const maxTurn=diff.turn*(a.params.turn??1)*(a.drone?.64:1)*(life<.5?.78:1)*(a.state==='EVADE'?1.30:1);
    const ahead=add(a.p,mul(facing,23+a.speed*.45));
    const danger=surface(ahead[0],ahead[2])+10-ahead[1];
    a.yaw+=clamp(turn*1.6,-maxTurn,maxTurn)*dt;
    a.pitch=mix(a.pitch,Math.max(clamp(pitch,-.44,.47),danger>0?clamp(.22+danger*.033,.22,.68):-.44),dt*2.08);
    a.bank=mix(a.bank,-turn*.56,dt*2.7);
    a.speed=mix(a.speed,(a.drone?32:a.state==='CHASE'?51:a.state==='ATTACK'?45:38)*(life<.25?.74:1),dt*.82);
    a.p=add(a.p,mul(frameAxes(a.yaw,a.pitch,0).f,a.speed*dt));
    a.p[1]=clamp(a.p[1],surface(a.p[0],a.p[2])+3.8,232);
    const attack=capture||a.contact;
    if(a.state==='ATTACK' && attack?.alive && distance(a.p,attack.p)<157 && a.gunAt<=0){
      const align=dot(frameAxes(a.yaw,a.pitch,0).f,normalize(sub(attack.p,a.p)));
      if(align>(capture?.72:.86) && visibleLine(a.p,attack.p)){
        const lead=attack.speed?add(attack.p,mul(frameAxes(attack.yaw,attack.pitch,0).f,attack.speed*.18)):attack.p;
        const err=(a.team==='friend'?5:9)+(random()-.5)*6;
        const bolt=normalize(sub(add(lead,V((random()-.5)*err,(random()-.5)*err*.65,(random()-.5)*err)),a.p));
        shoot(a,bolt,false);
        if(a.team==='enemy' && !capture && random()<.07*(r.config.difficulty==='ace'?2:1) && d>54){
          launchMissile(a,attack,bolt,a.p,false);
          notify(['MISSILE INBOUND','注意来袭导弹'],1.7,'danger');
        }
        a.gunAt=diff.shot*(.88+random()*.62)*(a.team==='friend'?1.2:1);
      }
    }
    damageTrail(a,dt);
  }
  function weaponsAllowed(){return api.playing && ship.alive;}
  function nextTarget(){
    if(!weaponsAllowed()) return;
    const roster=enemies().concat((api.run.currentMission?.objects||[]).filter(x=>x.team==='enemy'&&x.alive));
    roster.sort((a,b)=>distance(a.p,ship.p)-distance(b.p,ship.p)||a.id-b.id);
    const r=api.run;
    r.target=roster[(roster.indexOf(r.target)+1)%roster.length]||null;r.lock=0;r.lockConfirmed=false;
    if(r.target) playCue('select');
  }
  // A survival-only arcade card uses the existing selected opponent and hit
  // event. No new projectile simulation or changes to ordinary flight modes.
  const inPlay=(r,a)=>a?.alive&&a.team==='enemy'&&distance(a.p,ship.p)<305*r.build.lock&&visibleLine(ship.p,a.p);
  function starCard(r){
    const s=r.expedition,a=r.target;
    if(!weaponsAllowed())return;
    if(s.stars<1){notify(['NO STAR CHARGES · VISIT CARGO','追踪弹用完了 · 可在仓库补给']);return;}
    if(!inPlay(r,a)){
      const key=formatKey(options.keys.target);
      notify(a?.alive?['OUT OF REACH','超出范围或有遮挡']:['SELECT AN OPPONENT · '+key,'请先按 '+key+' 选择敌机']);
      return;
    }
    s.stars--;r.shots++;r.usedMissile=true;playCue('select');
    hurt(a,WEAPONS.missile.damage*r.build.missileDamage,true,a.p,'missile');
  }
  function updateLock(dt){
    const r=api.run, a=r.target;
    if(!a?.alive){r.target=null;r.lock=0;r.lockConfirmed=false;return;}
    const d=sub(a.p,ship.p),dir=frameAxes(ship.yaw,ship.pitch,0).f;
    const valid=dot(normalize(d),dir)>.76 && inPlay(r,a);
    r.lock=clamp(r.lock+dt*(valid?1.05*r.profile.assist:-.86),0,1);
    if(r.lock===1&&!r.lockConfirmed){r.lockConfirmed=true;playCue('lock');emit('lock',a);}
    if(r.lock<.83) r.lockConfirmed=false;
  }
  const assistSlope=Math.tan(GUN_ASSIST.angle*Math.PI/180);
  function gunLineClear(p){
    const divisions=Math.ceil(distance(ship.p,p)/4);
    for(let i=1;i<divisions;i++){
      const q=mixV(ship.p,p,i/divisions);
      if(q[1]<=surface(q[0],q[2])+.35) return false;
    }
    return true;
  }
  function gunCandidate(target,axes){
    if(!target?.alive||target.team!=='enemy') return null;
    const offset=sub(target.p,ship.p), depth=dot(offset,axes.f), range=length(offset);
    if(depth<=0||range>GUN_ASSIST.range*api.run.build.lock) return null;
    const x=Math.abs(dot(offset,axes.r)),y=Math.abs(dot(offset,axes.u));
    if(Math.max(x,y)>depth*assistSlope||!gunLineClear(target.p)) return null;
    return range/GUN_ASSIST.range+Math.hypot(x,y)/depth*2;
  }
  function updateGunLock(dt){
    const r=api.run,axes=frameAxes(ship.yaw,ship.pitch,0);
    let next=null, best=Infinity;
    const consider=a=>{
      const score=gunCandidate(a,axes);
      if(score===null) return;
      const weighted=score-(a===r.target?1.16:0)-(a===r.gunTarget?1.42:0);
      if(weighted<best){next=a;best=weighted;}
    };
    for(const a of active) consider(a);
    r.currentMission?.objects?.forEach(consider);
    const old=r.gunTarget;
    r.gunTarget=next;
    r.gunReason='';
    if(!next&&r.target?.alive){
      if(distance(r.target.p,ship.p)>GUN_ASSIST.range*r.build.lock) r.gunReason=textFor('OUT OF RANGE','超出射程');
      else if(!gunLineClear(r.target.p)) r.gunReason=textFor('TERRAIN','地形遮挡');
    }
    r.gunLock=next?Math.min(GUN_ASSIST.acquire,(old===next?r.gunLock:0)+dt):0;
    if(next&&r.gunLock===GUN_ASSIST.acquire&&old===next&&!r.gunReady) playCue('select');
    r.gunReady=r.gunLock===GUN_ASSIST.acquire;
  }
  function launchMissile(actor,target,direction,position,player){
    if(missiles.length>=32) return false;
    const m=missilePool.pop()||{};
    Object.assign(m,{p:[...position],f:[...direction],age:0,smoke:0,speed:actor.speed+25,team:actor.team,owner:actor,target,player});
    missiles.push(m);playCue('launch',position);return true;
  }
  function launch(){
    if(!weaponsAllowed()||clock-lastLaunch<WEAPONS.missile.interval) return;
    const i=engineSlots.findIndex(t=>t===0),r=api.run;
    if(i<0){notify(['RACK RELOADING','挂架正在补弹'],.72);return;}
    const infinite=r.config.mode==='free'&&r.config.infinite;
    if(r.reserve<1&&!infinite){notify(['NO MISSILES','导弹已耗尽'],.8);playCue('dry');return;}
    const axes=frameAxes(ship.yaw,ship.pitch,ship.bank+ship.roll);
    if(launchMissile(ship,r.lockConfirmed?r.target:null,axes.f,localToWorld(axes,ship.p,pylons[i]),true)){
      lastLaunch=clock;engineSlots[i]=WEAPONS.missile.reload;
      if(!infinite) r.reserve--;
      r.shots++;r.usedMissile=true;syncRack();emit('launch',r.target);
    }
  }
  function shoot(owner,direction,isPlayer,tracer=false){
    if(shots.length>=180) return false;
    const shot=shotPool.pop()||{}, p=add(owner.p,mul(direction,5.25));
    Object.assign(shot,{owner,team:owner.team,p,dir:direction,age:0,player:isPlayer,tracer});
    shots.push(shot);spawn(p,mul(direction,16),.095,isPlayer?.95:.78,'hot');
    playCue(isPlayer?'gun':'remoteGun',p);return true;
  }
  function playerGun(){
    const r=api.run;
    if(!weaponsAllowed()||ship.gunAt>0) return;
    const infinite=r.config.mode==='free'&&r.config.infinite;
    if(r.ammo<1&&!infinite){ship.gunAt=.36;playCue('dry');notify(['CANNON EMPTY','机炮弹药已耗尽'],.7);return;}
    const axes=frameAxes(ship.yaw,ship.pitch,0);
    const assisted=r.gunReady&&gunCandidate(r.gunTarget,axes)!==null?r.gunTarget:null;
    const direction=assisted?normalize(sub(assisted.p,ship.p)):axes.f;
    if(shoot(ship,direction,true,!!assisted)){
      if(!infinite) r.ammo--;
      r.shots++;r.usedGun=true;ship.gunAt=WEAPONS.cannon.interval;
      ship.gunAt/=r.build.gunRate*(r.build.skill==='rapid'&&r.skillUntil>r.time?1.28:1);
      if(assisted){
        hurt(assisted,WEAPONS.cannon.damage*r.build.gunDamage,true,assisted.p,'cannon');
        spawn(assisted.p,mul(direction,-7),.35,.7,'ember');
      }
    }
  }
  function groundT(a,b){
    const gap=p=>p[1]-surface(p[0],p[2]);
    let low=0,high=Infinity;
    if(gap(a)<=0) return 0;
    for(const t of [.33,.66,1]){
      if(gap(mixV(a,b,t))<=0){high=t;break;}
      low=t;
    }
    if(!Number.isFinite(high)) return high;
    for(let i=0;i<6;i++){const m=(low+high)/2;if(gap(mixV(a,b,m))>0)low=m;else high=m;}
    return high;
  }
  function sweptSphere(a,b,center,radius){
    const d=sub(b,a),j=sub(a,center),aa=dot(d,d),c=dot(j,j)-radius*radius;
    if(c<=0) return 0;
    if(aa<1e-6) return Infinity;
    const bb=dot(j,d),det=bb*bb-aa*c;
    if(det<0) return Infinity;
    const t=(-bb-Math.sqrt(det))/aa;
    return t>=0&&t<=1?t:Infinity;
  }
  function collision(projectile,b,radius){
    const a=projectile.p;
    let t=groundT(a,b),actor=null;
    const check=o=>{
      if(!o.alive||o===projectile.owner||o.team===projectile.team||projectile.team!=='enemy'&&o.team!=='enemy') return;
      const k=sweptSphere(a,b,o.p,o.radius+radius);
      if(k<t){t=k;actor=o;}
    };
    check(ship);active.forEach(check);api.run.currentMission?.objects.forEach(check);
    return Number.isFinite(t)?{p:mixV(a,b,t),actor}:null;
  }
  function recycleMissile(m){
    m.owner=null;m.target=null;missilePool.push(m);
  }
  function recycleShot(s){
    s.owner=null;shotPool.push(s);
  }
  function updateMissiles(dt){
    for(let i=missiles.length-1;i>=0;i--){
      const m=missiles[i];
      m.age+=dt;m.smoke+=dt;m.speed=Math.min(WEAPONS.missile.speed,m.speed+78*dt);
      if(m.age>.19 && m.target?.alive){
        const boost=m.player?api.run.build.tracking*(api.run.build.skill==='guidance'&&api.run.skillUntil>api.run.time?1.3:1):1;
        m.f=normalize(mixV(m.f,normalize(sub(m.target.p,m.p)),clamp(dt*2.15*boost,0,1)));
      }else if(!m.target?.alive) m.f=normalize(add(m.f,V(0,-dt*(m.age<.18?.83:.29),0)));
      const p=add(m.p,mul(m.f,m.speed*dt));
      if(m.smoke>.037){
        m.smoke=0;
        const tail=sub(m.p,mul(m.f,.7));
        spawn(tail,V(.22,.05,-.4),1.46,.57,'trail');spawn(tail,mul(m.f,-4),.20,.36,'hot');
      }
      const hit=collision(m,p,WEAPONS.missile.contact);
      if(hit?.actor){
        burst(hit.p,.67);
        hurt(hit.actor,WEAPONS.missile.damage*(m.player?api.run.build.missileDamage:api.run.profile.damage*.68),m.player,hit.p,'missile');
      }else if(hit){
        hit.p[1]=surface(hit.p[0],hit.p[2]);impact(hit.p,getGround(hit.p[0],hit.p[2])<=.02);
        if(m.player) api.run.impact={p:hit.p,time:1.65,label:['IMPACT','已命中地面']};
      }
      if(hit||m.age>WEAPONS.missile.life){
        recycleMissile(m);missiles[i]=missiles.at(-1);missiles.pop();
      }else m.p=p;
    }
  }
  function updateShots(dt){
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];s.age+=dt;
      const p=add(s.p,mul(s.dir,(WEAPONS.cannon.speed+s.owner.speed*.2)*dt));
      const hit=s.tracer?null:collision(s,p,WEAPONS.cannon.contact);
      if(hit?.actor){
        hurt(hit.actor,WEAPONS.cannon.damage*(s.player?api.run.build.gunDamage:s.team==='friend'?.88:api.run.profile.damage*.85),s.player,hit.p,'cannon');
        spawn(hit.p,mul(s.dir,-7),.35,.7,'ember');
      }else if(hit && shots.length<70) spawn(hit.p,V(0,5,0),.27,.82,getGround(hit.p[0],hit.p[2])<0?'spray':'ember');
      if(hit||s.age>(s.tracer ? .14 : WEAPONS.cannon.life)){
        recycleShot(s);shots[i]=shots.at(-1);shots.pop();
      }else s.p=p;
    }
  }
  function notify(label,duration=1.6,style='normal'){
    if(api.run) api.run.note={label,time:duration,style};
  }
  function hurt(actor,damage,byPlayer,p=actor.p,kind='other'){
    if(!actor.alive) return;
    const r=api.run;
    if(actor===ship&&r.config.mode==='free'&&r.config.invulnerable) return;
    if(actor===ship){
      if((kind==='collision'||kind==='terrain')&&r.bumpShield>0){
        r.bumpShield--;notify(['IMPACT BUFFER USED','碰撞防护已消耗'],1.2,'team');return;
      }
      if(kind!=='terrain'){
        if(kind==='missile'&&r.ward>0){r.ward--;notify(['DEFENSE CHARGE USED','防御次数已消耗'],1.2,'team');return;}
        const blocked=Math.min(r.shield,damage);
        r.shield-=blocked;damage=(damage-blocked)*(1-r.build.armor);
        if(blocked>0) notify(['SHIELD −'+Math.ceil(blocked),'护盾吸收 '+Math.ceil(blocked)],1.1,'team');
        if(damage<=0) return;
      }
      r.lastDamage=r.time;
    }else{
      const absorbed=Math.min(actor.shield||0,damage);
      if(absorbed>0){
        actor.shield-=absorbed;damage-=absorbed;
        if(byPlayer) notify(['ENEMY SHIELD −'+Math.ceil(absorbed),'敌方护盾吸收 '+Math.ceil(absorbed)],.7,'team');
        if(damage<=0) return;
      }
      damage*=1-clamp(actor.params?.armor??0,0,.6);
    }
    const applied=Math.min(actor.hp,damage);
    actor.hp=Math.max(0,actor.hp-damage);actor.hitFlash=.18;
    if(byPlayer){
      r.hits++;r.damage+=applied;r.score+=5;r.impact={p:[...p],time:.8,label:['HIT −'+Math.ceil(applied),'命中 −'+Math.ceil(applied)]};
      tutorial.weaponHit(r,actor,kind);
      notify(['HIT','命中'],.65);playCue('confirm');
    }
    if(actor===ship){
      r.taken+=damage;r.shake=Math.min(1,r.shake+.42);
      if(r.note?.style!=='team') notify(['TAKING FIRE','遭到攻击'],1.3,'danger');
      playCue('damage',p);
    }
    emit('hit',{actor,damage,byPlayer});
    if(actor.hp===0){
      if(byPlayer) r.weaponKills[kind]=(r.weaponKills[kind]||0)+1;
      destroy(actor,byPlayer);
    }
  }
  function burst(p,strength=1){
    spawn(p,V(),.57,6.4*strength,'flash');spawn(p,V(.6,1,0),.96,11.4*strength,'airshock');
    for(let i=0;i<Math.ceil(31*strength);i++){
      const a=random()*TAU,v=random()*16;
      const jitter=V(Math.cos(a)*v,(random()-.22)*23,Math.sin(a)*v);
      spawn(p,jitter,.50+random()*1.1,.51+random()*1.33,'ember');
      if(i%3===0) spawn(p,mul(jitter,.26),3.4+random()*2.8,1.2+random()*2.9,'smoke');
    }
    playCue('explosion',p);
  }
  function destroy(a,byPlayer){
    const r=api.run;
    a.alive=false;a.hp=0;changedState(a,'DESTROYED');burst(a.p,1.15);
    if(!a.ground) wrecks.push({p:[...a.p],age:0,team:a.team,yaw:a.yaw,pitch:a.pitch,bank:a.bank,
      v:mul(frameAxes(a.yaw,a.pitch,0).f,a.speed*.76)});
    if(byPlayer && a.team==='enemy' && !a.ground){
      r.kills++;r.score+=120;
      r.chain=r.time-r.lastKill<=14?(r.chain||0)+1:1;
      r.bestChain=Math.max(r.bestChain||0,r.chain);
      if(a.params.threat===3) r.eliteKills=(r.eliteKills||0)+1;
      if(a.params.threat===4) r.bossKills=(r.bossKills||0)+1;
      notify(['SPLASH · '+a.title,'击毁 · '+a.id],2,'team');
      r.impact={p:[...a.p],time:1.55,label:['SPLASH','击毁']};
      playCue('kill');unlock('first');
      if(r.kills+stats.kills>=10) unlock('ace');
      if(r.time-r.lastKill<14) unlock('chain');
      r.lastKill=r.time;
      survival.kill(r,a);
    }
    if(a.team==='friend') notify(['WINGMAN LOST','友机被击毁'],2.7,'danger');
    if(a===ship){
      r.finishAt=r.time+1.25;r.shake=1;
      notify(['AIRCRAFT LOST','飞机被击毁'],2,'danger');
    }
    emit('destroy',{actor:a,byPlayer});
  }
  function crash(floor){
    if(!api.playing || !ship.alive) return;
    ship.p[1]=floor+(api.run.bumpShield?5:.3);hurt(ship,ship.hp,false,ship.p,'terrain');
  }
  function damageTrail(a,dt){
    a.hitFlash=Math.max(0,a.hitFlash-dt);
    const life=a.hp/a.maxHp;
    if(life>=.8 || !a.alive) return;
    a.damageClock-=dt;
    if(a.damageClock>0) return;
    a.damageClock=life<.25?.09:life<.5?.17:.52;
    const q=localToWorld(frameAxes(a.yaw,a.pitch,a.bank),a.p,V(random()*1.7-.85,.16,-3.1));
    if(life<.5 || random()>.47) spawn(q,V(.7,1.15,.3),life<.5?2.7:1.2,.58+(1-life)*1.4,'smoke');
    if(life<.25) spawn(q,V(.4,2.9,.1),.53,1.25,random()>.5?'ember':'hot');
  }
  function updateWrecks(dt){
    for(let i=wrecks.length-1;i>=0;i--){
      const w=wrecks[i];w.age+=dt;w.v[1]-=dt*19;
      w.p=add(w.p,mul(w.v,dt));w.bank+=dt*2.1;w.pitch=Math.max(-1.6,w.pitch-dt*.54);
      const h=surface(w.p[0],w.p[2]);
      if(w.p[1]<=h || w.age>6){
        if(w.p[1]<=h) impact(V(w.p[0],h,w.p[2]),getGround(w.p[0],w.p[2])<0);
        wrecks.splice(i,1);
      }else if(Math.floor(w.age*13)!==Math.floor((w.age-dt)*13)){
        spawn(w.p,V(.7,2,0),2.6,1.25,'smoke');spawn(w.p,V(-4+random()*8,3,2),.74,.34,'debris');
      }
    }
  }
  function resources(dt){
    const r=api.run;
    if(r.hasFuel) ship.fuel=clamp(ship.fuel-dt*(.085+ship.throttle*.20+(ship.boost?.37:0))/r.build.fuel,0,100);
    if(r.build.regen>0&&r.time-(r.lastDamage??0)>7) ship.hp=Math.min(ship.maxHp,ship.hp+r.build.regen*dt);
    const site=api.sites.find(x=>x.index<2 && Math.hypot(x.p[0]-ship.p[0],x.p[2]-ship.p[2])<55 && ship.p[1]-surface(ship.p[0],ship.p[2])<31);
    r.runwaySeconds=site&&!ship.boost?r.runwaySeconds+dt:0;
    r.refuelling=r.runwaySeconds>.24;
    if(r.refuelling&&r.config.mode!=='campaign'&&!r.expedition){
      ship.fuel=Math.min(100,ship.fuel+dt*31);ship.hp=Math.min(ship.maxHp,ship.hp+dt*13);
      r.ammo=Math.min(r.build.ammo,r.ammo+dt*48);r.reserve=Math.min(r.build.missiles,r.reserve+dt*3.3);
    }
    if(ship.clearance<12 && getGround(ship.p[0],ship.p[2])<0 && ship.speed>26){
      r.lowSeconds+=dt;if(r.lowSeconds>=7) unlock('low');
    }else r.lowSeconds=Math.max(0,r.lowSeconds-dt*.4);
  }
  const pressed=action=>api.run?.config.formal?Boolean(api.run.commandFrame&replay.bit(action)):input.keys.has(options.keys[action]);
  function applyFormalFrame(recorded){
    const run=api.run,frame=recorded??replay.capture(run);
    run.commandFrame=frame;
    for(const action of replay.tapped) if(action!=='craft'&&(frame&replay.queued(action))) applyCommand(action);
  }
  function beforeStep(dt){
    if(!api.playing) return;
    const r=api.run;
    if(r.config.demo&&r.practice) tutorial.animate(r,action=>{
      clearInput();
      if(action) startInput(action,options.keys[action]);
    },dt);
    if(r.config.demo&&api.looking) lookX=Math.sin(r.time*2.3)*.89;
    ship.gunAt=Math.max(0,ship.gunAt-dt);ship.bumpAt=Math.max(0,(ship.bumpAt||0)-dt);
    input.axisX=Number(pressed('right'))-Number(pressed('left'));
    input.axisY=Number(pressed('up'))-Number(pressed('down'));
    ship.throttle=clamp(ship.throttle+(Number(pressed('powerUp'))-Number(pressed('powerDown')))*dt*.42,0,1);
    ship.gear=mix(ship.gear,ship.gearDown?1:0,Math.min(1,dt*4.8));r.oldPosition=ship.p;
  }
  function afterStep(dt){
    if(!api.playing) return;
    const r=api.run;
    if(ship.rollRemaining>0) r.rolling=true;
    else if(r.rolling){
      r.rolling=false;
      if(r.time-r.previousRoll<4) r.doubleRoll=true;
      r.previousRoll=r.time;
    }
    if(ship.boost&&ship.speed>=51) r.fullBoost=true;
    r.time+=dt;r.distance+=distance(ship.p,r.oldPosition)*FEET_PER_UNIT*.3048/1000;
    if(ship.alive) r.aliveTime+=dt;
    if(r.note) r.note.time-=dt;
    if(r.impact) r.impact.time-=dt;
    r.shake=Math.max(0,r.shake-dt*2.15);updateWrecks(dt);
    if(!ship.alive){
      if(r.time>=r.finishAt) finish(false,['Aircraft lost','飞机被击毁']);
      return;
    }
    resources(dt);updateLock(dt);updateGunLock(dt);
    if(!r.config.formal&&api.pointerGun||pressed('cannon')) playerGun();
    for(const a of active) if(a.alive){
      updateActor(a,dt);
      if(ship.bumpAt===0 && distance(a.p,ship.p)<4.6){
        ship.bumpAt=.9;hurt(ship,15,false,ship.p,'collision');hurt(a,19,false);
        notify(['MID-AIR CONTACT','空中擦碰'],1.35,'danger');
      }
    }
    updateShots(dt);damageTrail(ship,dt);
    if(ship.low && ship.clearance<10 && r.time-mutedTick>2.5){mutedTick=r.time;playCue('warning');}
    for(let i=active.length-1;i>=0;i--) if(!active[i].alive) active.splice(i,1);
    if(!ship.alive) return;
    if(r.currentMission && globalThis.patrolMissions) patrolMissions.step(dt);
    if(r.campaign&&api.playing){campaign.tick(r,dt);return;}
    if(r.currentMission) return;
    if(r.config.mode==='training'){
      if(r.expedition) survival.tick(r,dt);
      tutorial.tick(r,dt);
    }
    if(r.config.mode==='dogfight' && enemies().length===0) finish(true,['Airspace secured','空域已肃清']);
    if(r.config.mode==='survival'){
      r.score+=dt*2.1;
      if(r.time>90||r.wave>=5) unlock('survivor');
      survival.tick(r,dt);
    }
  }
  function flightTuning(){
    const config=api.run?.config;
    const adv=api.playing&&!config?.formal&&options.flight==='advanced',life=ship.hp/ship.maxHp;
    const empty=api.run?.hasFuel&&ship.fuel<=0;
    tuning.power=empty?.35:life<.25?.64:life<.5?.81:life<.8?.93:1;
    tuning.accel=adv?.70:life<.5?.64:1;
    tuning.turn=(adv?clamp(ship.speed/39,.43,1.24):1)*(life<.25?.58:life<.5?.75:1);
    tuning.cruise=api.playing?24+ship.throttle*28-ship.gear*5:38;
    if(api.playing){
      const r=api.run, powered=r.skillUntil>r.time;
      tuning.cruise*=r.build.speed;tuning.accel*=r.build.accel;
      tuning.turn*=r.build.turn*(powered&&r.build.skill==='agility'?1.26:1);
      tuning.power*=powered&&r.build.skill==='boost'?1.18:1;
      if(r.expedition?.surgeUntil>r.time) tuning.power*=1.1;
    }
    tuning.advanced=adv;tuning.protect=config?.mode==='free'?config.protection??(!adv||options.protect):!adv||options.protect;
    tuning.response=adv?1.6:2.8;tuning.roll=adv?2.05:3.7;
    tuning.stall=adv&&ship.speed<29?-(29-ship.speed)*.027:0;tuning.gain=adv?.059:.037;
    return tuning;
  }
  function capturePointer(gesture){
    if(!gesture?.isTrusted||gesture.pointerType==='touch'||gesture.sourceCapabilities?.firesTouchEvents||
       !matchMedia('(any-pointer:fine)').matches||document.pointerLockElement) return;
    try{skybox.requestPointerLock?.()?.catch(()=>{});}catch{}
  }
  function releasePointer(){
    if(document.pointerLockElement===skybox) document.exitPointerLock();
  }
  function movePointer(e,touch=false){
    const rect=skybox.getBoundingClientRect();
    const pitchSensitivity=options.sensitivity*(options.inverted?-1:1);
    if(!touch&&document.pointerLockElement===skybox){
      lookX=clamp(lookX+e.movementX*2.12/rect.width*options.sensitivity,-1,1);
      lookY=clamp(lookY+e.movementY*2.16/rect.height*pitchSensitivity,-1,1);
      if(api.run?.practice&&Math.hypot(lookX,lookY)>.14) api.run.practice.looked=true;
      return;
    }
    const u=clamp((e.clientX-rect.left)/rect.width,0,1),v=clamp((e.clientY-rect.top)/rect.height,0,1);
    const relative=touch&&api.touchOrigin&&cameraMode!==0, radius=Math.min(rect.width,rect.height)*.24;
    const dx=relative?(e.clientX-api.touchOrigin[0])/radius:(u-.5)*2.12;
    const dy=relative?(e.clientY-api.touchOrigin[1])/radius:(v-.5)*2.16;
    if(!touch){
      lookX=clamp(dx*options.sensitivity,-1,1);
      lookY=clamp(dy*pitchSensitivity,-1,1);
      if(api.run?.practice&&Math.hypot(lookX,lookY)>.14) api.run.practice.looked=true;
      return;
    }
    input.u=u;input.v=v;
    const curve=x=>Math.sign(x)*Math.pow(clamp((Math.abs(x)-.045)/.955,0,1),1.17);
    input.x=curve(dx*options.sensitivity);input.y=curve(dy*pitchSensitivity);
  }
  const actionFor=code=>Object.keys(options.keys).find(action=>options.keys[action]===code);
  function applyCommand(action){
    switch(action){
      case 'camera':selectCamera((cameraMode+1)%3);break;
      case 'launch':launch();break;
      case 'cannon':playerGun();break;
      case 'target':nextTarget();break;
      case 'roll':requestRoll();break;
      case 'map':togglePause();ui.open('map');break;
      case 'radar':
        if(api.run.radar!==undefined) api.run.radar=!api.run.radar;
        else {options.radar=!options.radar;store.set('options',options);}
        break;
      case 'look':api.looking=true;break;
      case 'gear':ship.gearDown=!ship.gearDown;break;
      case 'skill':loadout.skill(api.run);break;
      case 'repair':loadout.repair(api.run);break;
      case 'discard':
        if(fieldBay.enabled(api.run)) starCard(api.run);
        else survival.action(api.run,action);
        break;
      case 'upgrade1':case 'upgrade2':case 'upgrade3':case 'craft':survival.action(api.run,action);break;
      case 'photo':if(api.run.config.mode==='free'||tutorial.steps[api.run.training]?.id==='photo'&&api.run.practice){api.run.photo=!api.run.photo;ui.refresh();}break;
    }
    tutorial.action(api.run,action);
  }
  function command(action){
    if(!api.playing) return;
    if(api.run.config.formal&&(replay.tapped.includes(action)||action==='cannon')){
      api.run.pendingCommands=(api.run.pendingCommands||0)|replay.queued(action);
    }else applyCommand(action);
  }
  function startInput(action,code,gesture){
    if(action==='pause'){togglePause(gesture);return;}
    if(action==='craft'&&fieldBay.enabled(api.run)&&ship.alive){
      if(api.playing)togglePause();
      if(api.phase==='paused'){
        if(ui.view==='pause')ui.open('warehouse');
        else if(ui.view==='warehouse')togglePause(gesture);
      }
      return;
    }
    if(input.keys.has(code)) return;
    input.keys.add(code);
    command(action);
  }
  function releaseInput(code){
    if(code===options.keys.extract)resetExit();
    input.keys.delete(code);
    if(code===options.keys.look){api.looking=false;lookX=lookY=0;}
  }
  function bindControls(){
    const interactive=e=>e.target instanceof Element&&e.target.closest('button, input, select, textarea');
    const onFlight=e=>api.playing&&e.target instanceof Node&&skybox.contains(e.target)&&!interactive(e);
    const claimedMouse=new Set();
    let pointerWasLocked=false, automaticPauseAt=-Infinity;
    const claim=e=>{
      claimedMouse.add(e.button);
      e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('keydown',e=>{
      if(ui.rebind(e,e.code)) return;
      const action=actionFor(e.code);
      if(action==='craft'&&api.phase==='paused'&&fieldBay.enabled(api.run)&&['pause','warehouse'].includes(ui.view)){
        e.preventDefault();if(!e.repeat)startInput(action,e.code,e);return;
      }
      if(action==='pause'&&(api.playing||api.phase==='paused'&&ui.view==='pause')){
        e.preventDefault();
        if(!e.repeat && (api.playing||e.code!=='Escape'||performance.now()-automaticPauseAt>230)) startInput(action,e.code,e);
        return;
      }
      if(!api.playing){
        if(homeMenu.key(e))return;
        if(api.phase==='menu'&&ready&&!ui.view&&!interactive(e)&&!e.isComposing&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&action==='camera'){
          e.preventDefault();openSetup();
        }
        return;
      }
      if(!action) return;
      e.preventDefault();
      if(!e.repeat) startInput(action,e.code);
    },true);
    window.addEventListener('keyup',e=>releaseInput(e.code),true);
    window.addEventListener('mousedown',e=>{
      if(e.sourceCapabilities?.firesTouchEvents) return;
      const code=MOUSE_CODES[e.button];
      if(!code) return;
      claimedMouse.delete(e.button);
      if(ui.rebind(e,code)){claimedMouse.add(e.button);return;}
      const action=actionFor(code);
      const resume=action==='pause'&&api.phase==='paused'&&ui.view==='pause'&&(e.button!==0||!interactive(e));
      if(!resume&&!onFlight(e)) return;
      if(action||e.button>=3) claim(e);
      if(!resume&&action!=='pause'&&action!=='map'&&e.button===0) capturePointer(e);
      if(action) startInput(action,code,e);
    },true);
    window.addEventListener('mouseup',e=>{
      if(e.sourceCapabilities?.firesTouchEvents) return;
      releaseInput(MOUSE_CODES[e.button]);
      if(claimedMouse.has(e.button)) claim(e);
    },true);
    window.addEventListener('auxclick',e=>{
      if(claimedMouse.has(e.button)||onFlight(e)&&e.button>=3) claim(e);
    },true);
    window.addEventListener('click',e=>{
      if(e.detail!==0&&!e.sourceCapabilities?.firesTouchEvents&&claimedMouse.has(e.button)) claim(e);
    },true);
    window.addEventListener('contextmenu',e=>{
      if(claimedMouse.has(e.button)||onFlight(e)) e.preventDefault();
    },true);
    skybox.addEventListener('mousemove',e=>{
      if(api.looking&&onFlight(e)) movePointer(e);
    });
    document.addEventListener('pointerlockchange',()=>{
      const locked=document.pointerLockElement===skybox;
      if(locked&&!api.playing&&api.phase!=='loading') releasePointer();
      if(!locked&&pointerWasLocked&&api.playing){
        automaticPauseAt=performance.now();
        togglePause();
      }
      pointerWasLocked=locked;
    });
    window.addEventListener('blur',()=>{
      claimedMouse.clear();clearInput();
      if(api.playing&&document.pointerLockElement===skybox) togglePause();
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(api.playing)togglePause();}});
    window.addEventListener('pagehide',()=>{if(api.run?.time>0)saveRun();});
  }
  function cameraEffects(c){
    if(!api.run) return c;
    const r=api.run;
    const wreck=!ship.alive&&wrecks.find(w=>w.team==='player');
    if(wreck){
      const fwd=normalize(sub(wreck.p,c.p)), right=normalize(cross(fwd,airUp));
      if(length(right)>.05) c={...c,f:fwd,r:right,u:cross(right,fwd)};
    }
    if(api.looking && cameraMode!==0){
      const f=normalize(add(c.f,add(mul(c.r,lookX*.88),mul(c.u,-lookY*.51))));
      const right=normalize(cross(f,c.u));
      c={...c,f,r:right,u:cross(right,f)};
    }
    if(r.shake>0) c={...c,p:add(c.p,add(mul(c.r,Math.sin(clock*92)*r.shake*.37),mul(c.u,Math.cos(clock*73)*r.shake*.22)))};
    return c;
  }
  function adjustQuality(dt){
    const profile=Object.hasOwn(QUALITY,options.quality)?options.quality:'auto';
    if(profile!==qualityProfile){
      qualityProfile=profile;
      resolution=QUALITY[profile];
      qualityCooldown=0;lowRateTime=0;highRateTime=0;
      resize();
      return;
    }
    if(profile!=='auto') return;
    qualityCooldown=Math.max(0,qualityCooldown-dt);
    lowRateTime=frameRate<50?lowRateTime+dt:0;
    highRateTime=frameRate>=58?highRateTime+dt:0;
    if(!qualityCooldown && lowRateTime>1.45 && resolution>172){
      resolution=Math.max(172,resolution-64);qualityCooldown=2;lowRateTime=0;resize();
    }else if(!qualityCooldown && highRateTime>5 && resolution<QUALITY.high){
      resolution=Math.min(QUALITY.high,resolution+48);qualityCooldown=4;highRateTime=0;resize();
    }
  }
  function refreshAudio(){
    if(!sound) return;
    const t=sound.audio.currentTime;
    sound.master.gain.setTargetAtTime(sound.enabled&&!options.muted?options.master*(api.phase==='paused'?.42:.72):0,t,.055);
  }
  function playCue(type,p){
    if(!sound?.enabled||options.muted) return;
    const {audio,master,buffer}=sound,now=audio.currentTime;
    const level=p?clamp(1-distance(p,ship.p)/290,.06,1):1;
    const gain=audio.createGain(),bus=audio.createStereoPanner?.();
    if(bus){
      bus.pan.value=p&&camera?clamp(dot(normalize(sub(p,ship.p)),camera.r),-.88,.88):0;
      gain.connect(bus);bus.connect(master);
    }else gain.connect(master);
    const shapes={cursor:[622,932,.078,.22],select:[470,620,.096,.17],lock:[590,1020,.22,.28],confirm:[660,710,.095,.14],
      kill:[410,920,.37,.23],warning:[260,229,.36,.24],victory:[330,920,.68,.25],failure:[300,91,.75,.25],dry:[80,45,.14,.12]};
    const notes=shapes[type];
    if(notes){
      const [a,b,life,volume]=notes,osc=audio.createOscillator();
      osc.type=type==='warning'||type==='cursor'?'triangle':'sine';
      osc.frequency.setValueAtTime(a,now);
      if(type==='cursor')osc.frequency.setValueAtTime(b,now+.021);
      else osc.frequency.exponentialRampToValueAtTime(b,now+life*.78);
      gain.gain.setValueAtTime(volume*level*options.combat+.001,now);gain.gain.exponentialRampToValueAtTime(.001,now+life);
      osc.connect(gain);osc.start(now);osc.stop(now+life+.015);
    }else{
      const gun=type==='gun'||type==='remoteGun',launch=type==='launch',life=gun?.108:launch?.53:.88;
      const source=audio.createBufferSource(),filter=audio.createBiquadFilter();
      source.buffer=buffer;filter.type=gun||launch?'bandpass':'lowpass';filter.Q.value=gun?.74:launch?2.1:.65;
      filter.frequency.setValueAtTime(gun?910:launch?830:type==='damage'?300:type==='splash'?490:190,now);
      filter.frequency.exponentialRampToValueAtTime(gun?138:89,now+life*.88);
      const loud=gun?(type==='remoteGun'?.20:.47):launch?.66:.87;
      gain.gain.setValueAtTime(loud*level*options.combat+.001,now);gain.gain.exponentialRampToValueAtTime(.001,now+life);
      source.connect(filter);filter.connect(gain);source.start(now,(clock%1)*.45);source.stop(now+life+.02);
    }
  }
  function graphicsLost(){
    if(api.run) saveRun();
    api.phase='menu';started=false;
    releasePointer();
    skybox.classList.remove('live','paused','ended');ui.close();ui.refresh();clearRound();
  }
  function actorMesh(a){
    const d=sub(a.p,camera.p), depth=dot(d,camera.f);
    if(depth< -9||dot(d,d)>475**2||Math.abs(dot(d,camera.r))>15+depth*world.width/world.height/camera.focal) return 0;
    const axes=frameAxes(a.yaw,a.pitch,a.bank);
    const color=a.team==='enemy'?[1.11,.71,.63]:a.team==='friend'?[.72,1.05,1.14]:[.59,.55,.60];
    for(const {color:base,points} of hull){
      const tint=a.hitFlash>0?[1,.74,.57]:base.map((x,i)=>Math.min(1,x*color[i]+(i===0?.022:0)));
      tri(...points.map(p=>localToWorld(axes,a.p,p)),tint);
    }
    if(a.alive) for(const side of [-1,1]){
      const p=localToWorld(axes,a.p,V(side*1.01,-.12,0));
      frustum(p,axes,-4.11,-4.67,.34,.015,a.team==='friend'?palette.orange:palette.flame);
    }
    return 1;
  }
  function drawGeometry(){
    visibility=globalThis.patrolWorld?.draw()||0;
    for(const a of active) if(a.alive) visibility+=actorMesh(a);
    for(const a of wrecks) visibility+=actorMesh(a);
    for(const s of shots){
      const dir=s.dir,r=normalize(cross(dir,camera.f));
      const end=add(s.p,mul(dir,1.85)),tail=sub(s.p,mul(dir,4.3)),w=mul(r,.12);
      const color=s.team==='enemy'?[1,.40,.25]:s.team==='friend'?[.61,.89,1]:[1,.87,.42];
      tri(add(tail,w),sub(tail,w),end,color);tri(add(s.p,w),sub(s.p,w),end,palette.white);
    }
  }
  function screen(p){
    const d=sub(p,camera.p),z=dot(d,camera.f);
    if(z<=.42) return null;
    const f=camera.focal*hudH*.5/z;
    return [hudW*(.5+camera.offset*.5)+dot(d,camera.r)*f,hudH*.5-dot(d,camera.u)*f,z];
  }
  function blip(p,color,shape,size=3){
    const q=screen(p);
    if(!q||q[0]<12||q[0]>hudW-12||q[1]<26||q[1]>hudH-(cameraMode===2?111:16)) return null;
    const [x,y]=q;
    if(shape==='diamond') poly([[x,y-size],[x+size,y],[x,y+size],[x-size,y]],null,color);
    else{ctx.strokeStyle=color;ctx.lineWidth=.8;ctx.strokeRect(x-size,y-size,size*2,size*2);}
    return q;
  }
  function radarObjects(){
    return [
      ...api.sites.filter(s=>s.index<2).map(s=>({p:s.p,kind:'airfield',color:'#edc07c'})),
      ...active.filter(a=>a.alive).map(a=>({p:a.p,kind:a.team,actor:a,color:a.team==='enemy'?'#fa8c72':'#8ed7df'})),
      ...(api.run?.currentMission?.objects||[]).filter(a=>a.alive).map(a=>({p:a.p,kind:'objective',actor:a,color:'#efc287'})),
      ...api.goals.filter(a=>a.active).map(a=>({p:a.p,kind:'objective',color:a.short==='EXIT'?'#aee9aa':a.item?'#bcb0ff':'#ffe494'}))
    ];
  }
  function renderRadar(canvas,big=false){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const x=w*.5,y=h*.5,r=Math.min(w,h)*.43,range=big?940:330*(api.run?.build.radar??1);
    c.setTransform(1,0,0,1,0,0);c.fillStyle='#191720';c.fillRect(0,0,w,h);
    c.save();c.translate(x,y);
    if(big){
      c.save();c.beginPath();c.arc(0,0,r,0,TAU);c.clip();
      const tile=5,units=range/r;
      for(let z=-r;z<r;z+=tile)for(let x=-r;x<r;x+=tile){
        const height=getGround(ship.p[0]+x*units,ship.p[2]+z*units);
        c.fillStyle=height<0?'#263546':height<28?'#4c4a3a':height<70?'#5e4a42':'#6a5359';c.fillRect(x,z,tile,tile);
      }
      c.restore();
    }
    c.strokeStyle='#5b4b46';c.lineWidth=1;
    for(const k of [.32,.64,1]){c.beginPath();c.arc(0,0,r*k,0,TAU);c.stroke();}
    c.beginPath();c.moveTo(-r,0);c.lineTo(r,0);c.moveTo(0,-r);c.lineTo(0,r);c.stroke();
    const theta=clock*2.05;
    c.fillStyle='#b4c87824';c.beginPath();c.moveTo(0,0);c.arc(0,0,r,theta-.64,theta);c.fill();
    c.strokeStyle='#a9ba7b78';c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(theta)*r,Math.sin(theta)*r);c.stroke();
    const axes=frameAxes(ship.yaw,0,0),scale=r/range;
    for(const mark of radarObjects()){
      const d=sub(mark.p,ship.p),sx=(big?d[0]:dot(d,axes.r))*scale,sy=(big?d[2]:-dot(d,axes.f))*scale;
      if(Math.hypot(sx,sy)>r) continue;
      c.strokeStyle=c.fillStyle=mark.color;
      if(mark.kind==='enemy'){
        c.beginPath();c.moveTo(sx,sy-3);c.lineTo(sx+3,sy);c.lineTo(sx,sy+3);c.lineTo(sx-3,sy);c.closePath();c.fill();
      }else if(mark.kind==='friend') c.fillRect(sx-2,sy-2,4,4);
      else{c.strokeRect(sx-3,sy-3,6,6);if(mark.kind==='airfield')c.fillRect(sx,sy-2,1,4);}
      if(mark.actor&&api.run?.target===mark.actor){
        c.strokeStyle=api.run.lockConfirmed?'#cbe69c':'#fbdfb3';c.strokeRect(sx-5,sy-5,10,10);
      }
    }
    c.save();if(big)c.rotate(ship.yaw);
    c.fillStyle='#fff2d3';c.beginPath();c.moveTo(0,-6);c.lineTo(4,4);c.lineTo(0,2);c.lineTo(-4,4);c.closePath();c.fill();c.restore();
    c.fillStyle='#c9bb9c';c.font='9px monospace';c.textAlign='center';c.fillText(big?'N':'12',0,-r-3);c.restore();
  }
  function drawHud(){
    if(!api.run||api.phase==='loading'||api.phase==='menu') return;
    const r=api.run;
    if(ship.hitFlash>0){
      const alpha=ship.hitFlash/.18;
      box(0,0,hudW,5,'rgba(255,115,78,'+alpha*.53+')');box(0,hudH-5,hudW,5,'rgba(255,115,78,'+alpha*.53+')');
    }
    for(const a of active){
      if(!a.alive||distance(ship.p,a.p)>348) continue;
      const focused=r.target===a, gun=r.gunTarget===a;
      const color=a.team==='friend'?'#9ae1df':(focused&&r.lockConfirmed||gun&&r.gunReady)?'#d3f39e':'#ffc299';
      const q=blip(a.p,color,a.team==='friend'||gun?'box':'diamond',focused||gun?10:4.5);
      if(q&&(focused||gun)) label(Math.round(distance(ship.p,a.p)*2.44)+'m',q[0],q[1]+16.4,6.4,color);
    }
    if(r.target?.ground && r.target.alive) blip(r.target.p,r.lockConfirmed?'#d3f39e':'#ffc299','box',9);
    const contact=r.target?.alive?r.target:active.find(a=>a.alive&&a.team==='enemy'&&distance(ship.p,a.p)<170);
    if(contact){
      const q=screen(contact.p),d=sub(contact.p,camera.p);
      if(!q||q[0]<13||q[0]>hudW-13){
        const sign=dot(d,camera.r)<0?-1:1,x=sign<0?13:hudW-13,y=clamp(q?.[1]||hudH*.47,55,211);
        poly([[x+sign*4,y],[x-sign*3,y-5],[x-sign*3,y+5]],'#ffb183');
      }
    }
    for(const goal of api.goals) if(goal.active){
      const color=goal.short==='EXIT'?'#aee9aa':goal.item?'#bcb0ff':'#ffe6a0';
      const q=blip(goal.p,color,'box',7);
      if(q) label(goal.short||'GATE',q[0],q[1]+12,5.6,color);
    }
    if(r.impact?.time>0){
      const q=screen(r.impact.p);
      if(q){
        const x=clamp(q[0]+19,24,hudW-26),y=clamp(q[1]+14,34,hudH-118);
        line(q[0],q[1],x,y,'#ffe5ac',.8);label(textFor(...r.impact.label),x,y+5,6.4,'#fff2c5');
      }
    }
    if(cameraMode!==2 && ship.alive && r.config.mode!=='free'){
      const q=screen(add(ship.p,mul(frameAxes(ship.yaw,ship.pitch,0).f,700)));
      if(q){const [x,y]=q;line(x-5,y,x-2,y,'#e7d8ac',.62);line(x+2,y,x+5,y,'#e7d8ac',.62);line(x,y-4,x,y-2,'#e7d8ac',.62);line(x,y+2,x,y+4,'#e7d8ac',.62);}
    }
    if(cameraMode!==0&&!api.looking&&ship.alive&&api.playing&&(r.gunTarget||r.target||r.practice?.target)){
      const axes=frameAxes(ship.yaw,ship.pitch,0), origin=add(ship.p,mul(axes.f,GUN_ASSIST.range));
      const span=GUN_ASSIST.range*assistSlope,color=r.gunReady?'#c7e893aa':'#edd3a266';
      for(const x of [-1,1]) for(const y of [-1,1]){
        const point=(a,b)=>screen(add(origin,add(mul(axes.r,a*span),mul(axes.u,b*span))));
        const q=point(x,y),h=point(x*.82,y),v=point(x,y*.82);
        if(q&&h&&v){line(q[0],q[1],h[0],h[1],color,.7);line(q[0],q[1],v[0],v[1],color,.7);}
      }
    }
    globalThis.patrolWorld?.fx();
  }
  resetPlayer();
  return Object.assign(api,{random,clearInput,openSetup,startRound,menu,restart,togglePause,finish,saveRun,worldReady,
    createActor,spawnGroup,enemies,nextTarget,launch,updateMissiles,hurt,crash,notify,playCue,burst,
    flightTuning,movePointer,bindControls,cameraEffects,adjustQuality,refreshAudio,graphicsLost,drawGeometry,
    drawHud,renderRadar,screen,tapGun:()=>command('cannon'),present:dt=>ui.update(dt),beforeStep,afterStep,safePoint,pressed,command,applyFormalFrame,
    perform:action=>startInput(action,options.keys[action]),release:action=>releaseInput(options.keys[action]),screenCount:()=>visibility});
})();
