'use strict';
const tutorial=(()=>{
  const lesson=(id,title,brief,actions,goal,demo=[],target=null)=>({id,title,brief,actions,goal,demo,target});
  const steps=[
    lesson('steady',['Steady flight','稳定飞行'],['Keep the wings level for four seconds.','松开方向键，让机翼保持水平四秒。'],[],s=>s.steady/4,[['',4.2]]),
    lesson('turn',['Left and right','左右转向'],['Turn left, then right. Hold each direction briefly.','先左转再右转，每个方向短按一会儿。'],['left','right'],s=>(Math.min(1,s.left/.24)+Math.min(1,s.right/.24))/2,[['left',.8],['right',.8]]),
    lesson('climb',['Climb','爬升'],['Climb at least 20 feet from your starting altitude.','将飞机抬升到比本步起点高至少 20 英尺。'],['up'],s=>s.climb/8.2,[['up',1.25]]),
    lesson('dive',['Dive','俯冲'],['Descend at least 20 feet. Ease off near the lake.','降低至少 20 英尺。接近湖面时松开按键。'],['down'],s=>s.dive/8.2,[['down',1.25]]),
    lesson('throttle',['Throttle','油门'],['Raise and lower the throttle by 15 percentage points.','将油门提高和降低各至少 15 个百分点。'],['powerUp','powerDown'],s=>(Math.min(1,s.powerUp/.149)+Math.min(1,s.powerDown/.149))/2,[['powerUp',.65],['powerDown',.65]]),
    lesson('boost',['Afterburner','后燃器'],['Hold boost until the aircraft accelerates.','持续加力，直到飞机明显加速。'],['boost'],s=>s.boost/1.2,[['boost',1.5]]),
    lesson('bank',['Bank','侧倾横滚'],['Bank the plane with a turn, then release the control to level it.','转向让机翼侧倾，再松开按键让机翼恢复水平。'],['left','right'],s=>s.levelled?1:s.banked?.5:0,[['left',.7],['',.8]]),
    lesson('roll',['Barrel roll','桶滚'],['Trigger a roll and let the full rotation finish.','启动桶滚，等待飞机转完一周。'],['roll'],s=>s.rolled?1:s.roll?.5:0,[['roll',.92]]),
    lesson('camera',['Three views','三个视角'],['Cycle through overhead, chase and cockpit.','切换并观察俯视、追尾和驾驶舱视角。'],['camera'],s=>s.views.size/3,[['camera',.78],['',.04],['camera',.78]]),
    lesson('radar',['Radar contact','雷达目标'],['Turn the radar off and back on, then select the visible drone.','关闭再打开雷达，然后选中雷达上显示的靶机。'],['radar','target'],s=>(Number(s.radarOff)+Number(s.radarOn)+Number(s.targetSeen))/3,[['radar',.28],['',.05],['radar',.28],['target',1]],'radar'),
    lesson('lock',['Missile lock','导弹锁定'],['Select the drone and hold it ahead until the missile lock fills.','选中靶机，让它留在机头前方，直到导弹锁定条填满。'],['target'],s=>s.lock,[['target',1.45]],'lock'),
    lesson('gun',['Cannon hit','机炮击毁'],['Hold the fire button when the green cannon brackets appear. Destroy the drone using the cannon.','出现绿色机炮锁定框后按住机炮，用机炮击毁靶机。'],['cannon'],s=>s.gunKill?1:Math.min(.95,s.gunHits/4),[['',.28],['cannon',.6]],'gun'),
    lesson('missile',['Missile hit','导弹命中'],['Select the drone, wait for lock and hit it with a missile.','选中靶机，等待锁定后发射导弹并命中。'],['target','launch'],s=>s.missileHit?1:s.lock*.65,[['target',1.65],['launch',2.2]],'missile'),
    lesson('look',['Free look','自由观察'],['Hold the free-look control and move the pointer to look around.','按住自由观察键并移动鼠标，转动视角。触屏可切换视角完成本步。'],['look','camera'],s=>s.looked?1:0,[['look',2.6],['',.5]]),
    lesson('gear',['Landing gear','起落架'],['Deploy the gear and wait until it is fully extended.','放下起落架，等待完全展开。'],['gear'],s=>s.gear,[['gear',1.2]]),
    lesson('map',['Tactical map','战术地图'],['Open the map and resume your flight.','打开战术地图，再点击继续飞行。'],['map'],s=>Number(s.map)),
    lesson('pause',['Pause and resume','暂停与继续'],['Pause and then resume the flight.','暂停游戏，再点击继续飞行。'],['pause'],s=>Number(s.pause)),
    lesson('photo',['Photo mode','摄影模式'],['Hide and restore the flight HUD.','隐藏仪表，再恢复显示。'],['photo'],s=>Number(s.photoDone),[['photo',.8],['',.05],['photo',.65]]),
    lesson('skill',['Aircraft skill','战机技能'],['Activate Sparrow’s temporary thrust boost.','使用雀鹰的短时推进强化。'],['skill'],s=>Number(s.skillUsed),[['skill',1.5]]),
    lesson('repair',['Repair','维修组件'],['Use the supplied repair kit to restore hull.','使用训练提供的维修组件恢复生命。'],['repair'],s=>Number(s.repaired),[['repair',1.4]]),
    lesson('loot',['Collect salvage','拾取战利品'],['Fly through the purple salvage marker to pick up the parts.','飞近紫色战利品标记并拾取装备零件。'],[],s=>Number(s.collected),[['',3.3]]),
    lesson('craft',['Craft equipment','装备合成'],['Collect alloy and armor plate, then craft the Bastion System.','拾取强化合金和装甲板，然后合成重装防御系统。'],['craft'],s=>s.crafted?1:s.cargoCount/3,[['',3],['craft',1]]),
    lesson('extract',['Extraction','携带战利品撤离'],['Hold the extraction key in the green EXIT for 2.5 seconds. Releasing or leaving resets the bar.','在绿色 EXIT 区内持续按住撤离键 2.5 秒。松开或离开会清空进度，受伤不打断。'],['extract'],s=>s.extraction,[['extract',6.2]]),
    lesson('upgrade',['Field upgrade','局内强化'],['Choose one of the three field bonuses.','从三种随机强化中选一种，局内生效。'],['upgrade1','upgrade2','upgrade3'],s=>Number(s.upgraded),[['',1],['upgrade1',1.5]]),
    lesson('discard',['Make room','清理货舱'],['Drop the first item in the training hold.','丢弃货舱第一件训练物资。'],['discard'],s=>Number(s.discarded),[['',1],['discard',1]])
  ];
  function saves(){
    const saved=store.get('tutorial3');
    const completed=steps.filter(step=>Array.isArray(saved?.completed)&&saved.completed.includes(step.id)).map(step=>step.id);
    const next=steps.findIndex(step=>!completed.includes(step.id));
    return {next:next<0?steps.length:next,completed};
  }
  function create(index){
    return {index,age:0,steady:0,left:0,right:0,powerUp:0,powerDown:0,boost:0,climb:0,dive:0,
      radarOff:false,radarOn:false,targetSeen:false,map:false,pause:false,photoHidden:false,photoDone:false,
      altitude:ship.p[1],throttle:ship.throttle,gear:0,lock:0,gunHits:0,views:new Set([cameraMode])};
  }
  function start(run,index){
    const former=run.practice?.target;
    if(former){
      const slot=game.actors.indexOf(former);
      if(slot>=0) game.actors.splice(slot,1);
      if(run.target===former){run.target=null;run.lock=0;run.lockConfirmed=false;}
      if(run.gunTarget===former) run.gunTarget=null;
    }
    if(run.expedition?.exercise){run.expedition=null;game.goals.length=0;}
    run.training=clamp(index,0,steps.length-1);
    const id=steps[run.training].id;
    // The radar drill starts visible without overwriting the player's display preference.
    if(id==='radar') run.radar=true;
    else delete run.radar;
    if(id==='throttle') ship.throttle=.5;
    if(id==='gear'){ship.gear=0;ship.gearDown=false;}
    if(id==='dive') ship.p[1]=Math.max(ship.p[1],surface(ship.p[0],ship.p[2])+42);
    if(id==='climb') ship.p[1]=Math.min(ship.p[1],200);
    if(id==='gun') run.ammo=Math.max(60,run.ammo);
    if(id==='missile') run.reserve=Math.max(4,run.reserve);
    if(['loot','craft','extract','upgrade','discard'].includes(id)){
      ship.p[1]=195;ship.pitch=0;ship.throttle=.5;ship.speed=38;ship.gearDown=false;
    }
    run.practice=create(run.training);
    run.practice.demoIndex=0;run.practice.demoUntil=0;
    run.trainProgress=0;
    if(steps[run.training].target) spawnTarget();
    if(id==='repair'){ship.hp=ship.maxHp-35;run.repairs=1;run.recoveryAt=0;}
    if(id==='skill') run.skillReady=0;
    if(['loot','craft','extract','upgrade','discard'].includes(id)) survival.exercise(run,id);
    if(id==='upgrade') run.expedition.nextChoice=0;
    if(id==='discard') run.expedition.cargo.push('parts');
  }
  function spawnTarget(){
    const run=game.run;
    const f=frameAxes(ship.yaw,ship.pitch,0).f,p=add(ship.p,mul(f,steps[run.training].target==='missile'?117:88));
    const at=[p[0],Math.max(p[1],surface(p[0],p[2])+5),p[2]];
    const previous=run.practice.target;
    if(previous){
      const i=game.actors.indexOf(previous);
      if(i>=0) game.actors.splice(i,1);
      if(run.target===previous) run.target=null;
    }
    run.practice.target=game.createActor('enemy',at,{title:textFor('TRAINING DRONE','训练靶机'),dummy:true,drone:true,hp:29,yaw:ship.yaw});
  }
  function animate(run,apply,dt){
    if(!run.config.demo) return;
    const s=run.practice, sequence=steps[run.training].demo;
    s.demoUntil-=dt;
    if(s.demoUntil>0) return;
    const cue=sequence[s.demoIndex++];
    if(!cue){
      apply('');
      game.finish(true,['Demonstration ended','演示结束']);
      return;
    }
    s.demoUntil=cue[1];apply(cue[0]);
  }
  function weaponHit(run,target,kind){
    const s=run.practice;
    if(!s||s.target!==target) return;
    if(kind==='cannon'){s.gunHits++;if(target.hp===0) s.gunKill=true;}
    if(kind==='missile') s.missileHit=true;
  }
  function action(run,action){
    const s=run?.practice;
    if(!s) return;
    if(action==='radar'&&steps[run.training].id==='radar'){
      if(!run.radar) s.radarOff=true;
      s.radarOn=run.radar&&s.radarOff;
    }
    if(action==='target'&&s.radarOn&&run.radar&&s.target&&s.target===run.target) s.targetSeen=true;
    if(action==='map'||action==='pause') s[action]=true;
    if(action==='camera'&&matchMedia('(pointer:coarse)').matches) s.looked=true;
    if(action==='photo'){
      s.photoHidden ||= run.photo;
      s.photoDone ||= s.photoHidden&&!run.photo;
    }
  }
  function tick(run,dt){
    if(run.config.demo) return;
    const s=run.practice,step=steps[run.training];
    s.age+=dt;
    const turn=input.axisX||input.x;
    const pitch=input.axisY||-input.y;
    s.steady=Math.abs(ship.bank)<.12&&Math.abs(ship.pitch)<.12?s.steady+dt:0;
    if(turn<-.3&&ship.bank>.13) s.left+=dt;
    if(turn>.3&&ship.bank<-.13) s.right+=dt;
    if(pitch>.25) s.climb=Math.max(s.climb,ship.p[1]-s.altitude);
    if(pitch<-.25) s.dive=Math.max(s.dive,s.altitude-ship.p[1]);
    const powerChange=ship.throttle-s.throttle;
    s.powerUp+=Math.max(0,powerChange);
    s.powerDown+=Math.max(0,-powerChange);
    s.throttle=ship.throttle;
    s.boost=ship.boost&&ship.speed>44?s.boost+dt:0;
    s.banked ||= Math.abs(ship.bank)>.30;
    s.levelled ||= s.banked&&Math.abs(ship.bank)<.10;
    s.roll ||= ship.rollRemaining>0;
    s.rolled ||= s.roll&&ship.rollRemaining===0;
    s.views.add(cameraMode);
    s.lock=run.target===s.target?run.lock:0;
    s.gear=ship.gear>.95?1:ship.gear;
    s.skillUsed=run.skillReady>run.time;
    s.repaired=run.recoveryAt>run.time;
    s.collected=Boolean(run.expedition?.cargo.length);
    s.cargoCount=run.expedition?.cargo.length||0;
    s.crafted=Boolean(run.expedition?.crafts);
    s.upgraded=Boolean(run.expedition?.upgrades);
    s.discarded=run.expedition?.exercise==='discard'&&!s.cargoCount;
    s.extraction=run.expedition?.extracted?1:(run.expedition?.hold||0)/survival.rules.hold;
    // A non-finite HTMLProgressElement.value would terminate the animation loop.
    const progress=step.goal(s);
    run.trainProgress=Number.isFinite(progress)?clamp(progress,0,1):0;
    if(run.trainProgress>=1){
      const saved=saves();
      const completed=[...new Set([...saved.completed,step.id])];
      const next=completed.includes(steps[saved.next]?.id)?steps.findIndex(item=>!completed.includes(item.id)):saved.next;
      store.set('tutorial3',{completed,next:next<0?steps.length:next});
      game.notify(['LESSON COMPLETE','训练目标达成'],2,'team');game.playCue('select');
      if(run.config.singleLesson||run.training===steps.length-1){
        game.finish(true,['Training complete','训练完成']);return;
      }
      start(run,run.training+1);
      return;
    }
    if(step.target&&(!s.target?.alive||length(sub(s.target.p,ship.p))>180)&&s.age>.7) spawnTarget();
  }
  function hints(step,state){
    if(step.id!=='radar') return step.actions;
    if(state?.radarOn) return ['target'];
    return state?.radarOff?['radar','target']:['radar','radar','target'];
  }
  return {steps,saves,start,tick,animate,weaponHit,action,hints};
})();
