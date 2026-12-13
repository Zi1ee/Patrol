'use strict';
const campaign=(()=>{
  const chapters=[['Cadet','飞行学员'],['First Contact','初次空战'],['Flight Officer','战斗飞行员'],
    ['Elite Wing','精英飞行员'],['Sky Ace','天空王牌'],['Final Watch','终极挑战']];
  const objectives=[
    'Hold level flight for six seconds.','Turn 15° and climb to 600 ft.','Boost for one second at 40–160 ft above the ground.',
    'Visit all three views. Enable radar and lock the drone.','Destroy the training drone with the cannon. Missiles are disabled.',
    'Bring down one slow hostile.','Destroy the drone with a missile.','Clear two hostile aircraft.','Finish a barrel roll and survive 24 seconds.',
    'Intercept the leader before it reaches the boundary.','Destroy two aircraft before the short timer expires.',
    'Clear three aircraft with different speed and armor.','Keep Copper Lead alive until it reaches the gate.',
    'Defeat two waves without an automatic resupply.','Destroy the relay and fly back to the corridor.',
    'Intercept three fast scouts.','Defeat two armored aircraft.','Clear three threats coming from different directions.',
    'Clear two aircraft with 38 rounds and two missiles.','Defeat the captain and its escort.','Defend Elm Station against two waves.',
    'Clear the formation and pass through the recovery gate.','Fly through five low gates in order.',
    'Clear three patrols at night.','Defeat the command plane and two escorts.','Defeat three growing waves.',
    'Fly through three survey gates while under attack.','Clear four mixed contacts in a storm.',
    'Finish a barrel roll and survive 45 seconds.','Defeat the final command plane and three escorts.'
  ];
  const scenarios=[
    ['Level flight','平稳起飞','steady',24,9,95,0,'保持两翼水平六秒。'],
    ['Climb and turn','转向爬升','climb',45,15,90,0,'转向至少约 15°，并爬升至 600 英尺。'],
    ['Low run','低空加力','low',58,28,90,0,'在离地约 160 英尺内保持加力一秒。'],
    ['Three views','三个视角','instruments',52,18,90,0,'切换全部视角，打开雷达并锁定靶机。'],
    ['Cannon check','机炮检定','cannon',56,21,85,30,'用机炮击毁一架训练靶机，导弹已禁用。'],
    ['Single contact','单机接触','flight',75,38,80,1,'击毁一架低机动敌机。'],
    ['Guided hit','导弹命中','missile',65,28,80,46,'锁定并用导弹击毁靶机。'],
    ['Two aircraft','双机对抗','flight',96,53,80,2,'应对两架来袭敌机，从逐个击毁开始。'],
    ['Break contact','战斗规避','evade',72,38,78,2,'与两架敌机周旋，完成一次桶滚并存活 24 秒。'],
    ['Valley intercept','山谷拦截','intercept',85,55,75,0,'在领头敌机抵达边界前完成拦截。'],
    ['Quick reaction','限时反应','flight',57,37,80,2,'在较短时限内击毁两架来敌。'],
    ['Mixed patrol','混合巡逻','mixed',99,55,76,3,'逐个击毁不同生命和机动的三架敌机。'],
    ['Copper cover','铜翼护航','escort',145,98,77,0,'保护铜翼长机飞到目标区域。'],
    ['Consecutive flights','连续作战','waves',136,92,70,2,'在没有波间自动补给的情况下清除两波敌机。'],
    ['Relay shutdown','切断中继','strike',150,80,75,0,'摧毁地面中继，再返回走廊。'],
    ['Fast scouts','高速侦察队','fast',103,60,76,3,'追击三架高机动敌机，利用转弯时机。'],
    ['Heavy flight','重装小队','heavy',112,68,75,2,'集中火力击毁两架重装敌机。'],
    ['Crossfire','交叉来袭','cross',122,75,72,3,'处理来自多个方向的三架敌机。'],
    ['Last magazine','最后一匣','scarcity',109,69,75,2,'用 38 发机炮与两枚导弹清空空域。'],
    ['Iron captain','铁翼队长','boss',137,88,70,205,'击毁重装队长及其护卫。'],
    ['Elm formation','榆林防御','defense',155,110,72,0,'守住榆林设施并清除两次进攻。'],
    ['Sweep and return','扫荡归航','return',143,89,72,3,'清除巡逻编队后飞入归航门。'],
    ['Ridge runner','山脊计时','time',67,54,79,0,'穿越五座低空计时门。'],
    ['Night screens','夜间屏障','night',123,76,72,3,'夜间面对三个方向的巡逻敌机。'],
    ['Glass command','玻璃指挥机','boss',145,91,68,270,'击毁更坚固的指挥机和两架护卫。'],
    ['Northern pressure','北线压力','waves',180,121,64,3,'连续清除三批敌机，波次逐步增员。'],
    ['Survey under fire','火线测绘','gates',106,65,72,3,'躲开巡逻敌机并通过三座巡逻门。'],
    ['Storm pursuit','风暴追击','storm',136,91,70,4,'在风暴中击毁高机动和重装混合编队。'],
    ['Hold the line','守住防线','evade',110,60,65,4,'完成一次桶滚并在四架敌机围攻下坚持 45 秒。'],
    ['Last watch','终极守望','boss',180,114,65,340,'击毁最终指挥机及其三架护卫。']
  ].map(([en,zh,kind,limit,par,hull,count,brief],i)=>({id:i+1,title:[en,zh],objective:objectives[i],kind,limit,par,hull,count,brief,
    difficulty:['easy','easy','normal','hard','hard','ace'][Math.floor(i/5)]}));
  const legacy=new Set(['intercept','escort','strike','defense','time','gates']);
  const level=id=>scenarios[id-1];
  function personal(){return store.get('campaign3')||{};}
  const unlocked=(id,record)=>id===1||Number(record[id-1])>0;
  const enemyTitle=['IRON CAPTAIN','GLASS COMMAND','LAST WATCH'];
  const rank=['light','heavy','fast'];
  function start(run,id){
    const data=level(id);
    run.campaign={data,stage:0,views:new Set(),stable:0,boost:0,roll:false,initialYaw:ship.yaw,readout:''};
    const s=run.campaign,k=data.kind;
    if(legacy.has(k)){
      patrolMissions.start(k==='gates'?'patrol':k);
      if(k==='gates') game.spawnGroup(data.count,true);
      return;
    }
    if(['instruments','cannon','missile'].includes(k)){
      s.asset=game.createActor('enemy',game.safePoint(487,60,745),{title:'TARGET 01',dummy:true,drone:true,hp:k==='cannon'?data.count:46,yaw:ship.yaw});
      if(k==='cannon') run.reserve=0;
      if(k==='missile') run.ammo=0;
    }
    if(['flight','waves','evade','scarcity','return'].includes(k)) game.spawnGroup(k==='waves'?2:data.count,k==='return');
    if(['cross','night'].includes(k)) game.spawnGroup(data.count,true);
    if(['mixed','storm'].includes(k)) game.spawnGroup(data.count,true).forEach((a,i)=>applyEnemy(a,rank[i%rank.length]));
    if(k==='heavy'||k==='fast') game.spawnGroup(data.count,false).forEach(a=>applyEnemy(a,k));
    if(k==='scarcity'){run.ammo=38;run.reserve=2;}
    if(k==='boss'){
      const number=id===20?0:id===25?1:2;
      s.asset=game.createActor('enemy',game.safePoint(478,75,657),{title:enemyTitle[number],hp:data.count,armor:.26,turn:.83});
      game.spawnGroup(number+1,true);
    }
  }
  function applyEnemy(actor,role){
    const [health,turn,armor]={light:[.75,1.13,0],heavy:[1.4,.7,.24],fast:[.84,1.27,0]}[role];
    actor.hp*=health;actor.maxHp=actor.hp;actor.params.turn=turn;actor.params.armor=armor;
  }
  function tick(run,dt){
    const s=run.campaign, d=s.data, k=d.kind;
    if(run.time>d.limit){game.finish(false,['Campaign time expired','关卡超时']);return;}
    if(run.currentMission){s.readout=run.currentMission.readout;return;}
    let passed=false;
    const progress=(label,num,total)=>label+' '+Math.min(total,Math.floor(num))+' / '+total;
    if(k==='steady'){
      s.stable=Math.abs(ship.pitch)<.15&&Math.abs(ship.bank)<.16?s.stable+dt:0;
      s.readout=progress(textFor('Level flight','平飞秒数'),s.stable,6);passed=s.stable>=6;
    }else if(k==='climb'){
      const turn=Math.abs(nearAngle(s.initialYaw,ship.yaw));
      s.readout=Math.round(ship.p[1]*FEET_PER_UNIT)+' / 600 FT · '+Math.round(turn*180/Math.PI)+' / 15°';
      passed=ship.p[1]>=600/FEET_PER_UNIT&&turn>=Math.PI/12;
    }else if(k==='low'){
      s.boost=ship.clearance<20&&ship.clearance>5&&ship.boost?s.boost+dt:0;
      s.readout=Math.round(ship.clearance*FEET_PER_UNIT)+' FT · '+Math.min(1,s.boost).toFixed(1)+' / 1 S';passed=s.boost>=1;
    }else if(k==='instruments'){
      s.views.add(cameraMode);s.readout=progress(textFor('Views','视角'),s.views.size,3)+' · '+Math.floor(run.lock*100)+'%';
      passed=s.views.size===3&&(run.radar??options.radar)&&run.lockConfirmed;
    }else if(k==='cannon'||k==='missile'){
      s.readout=textFor('Target hull ','靶机机体 ')+Math.ceil(s.asset.hp/s.asset.maxHp*100)+'%';
      passed=(run.weaponKills[k]||0)>=1;
      if(!s.asset.alive&&!passed){game.finish(false,['Wrong weapon for this challenge','目标未被指定武器击毁']);return;}
    }else if(k==='evade'){
      const seconds=d.id===9?24:45;
      if(ship.rollRemaining) s.rolling=true;else if(s.rolling) s.roll=true;
      s.readout=progress(textFor('Survive','生存秒数'),run.time,seconds)+' · '+(s.roll?textFor('roll complete','已执行桶滚'):textFor('roll required','需要桶滚'));
      passed=s.roll&&!ship.rollRemaining&&run.time>=seconds;
    }else if(k==='waves'){
      s.readout=progress(textFor('Wave','波次'),s.stage+1,d.count)+' · '+game.enemies().length;
      if(!game.enemies().length){
        if(++s.stage===d.count) passed=true;
        else game.spawnGroup(2+s.stage,true);
      }
    }else if(k==='return'){
      if(!s.marker&&!game.enemies().length){
        const f=frameAxes(ship.yaw,0,0).f,mark=add(ship.p,mul(f,135));
        s.marker={p:game.safePoint(...mark),radius:32,short:'HOME',active:true,drawGate:true};game.goals.push(s.marker);
      }
      s.readout=s.marker?textFor('Fly through the yellow recovery gate','飞越黄色归航门'):textFor('Enemies remaining ','剩余敌机 ')+game.enemies().length;
      passed=!!s.marker&&length(sub(ship.p,s.marker.p))<=s.marker.radius;
    }else{
      s.readout=textFor('Hostiles remaining ','剩余敌机 ')+game.enemies().length;
      passed=game.enemies().length===0;
    }
    if(passed) game.finish(true,['Flight objective met','飞行目标完成']);
  }
  function finish(run,won){
    const {data}=run.campaign;
    const stars=won?1+Number(run.time<=data.par)+Number(ship.hp/ship.maxHp*100>=data.hull):0;
    if(won&&!run.config.formal){
      const record=personal();
      store.set('campaign3',{...record,[data.id]:Math.max(stars,Number(record[data.id])||0)});
    }
    return stars;
  }
  return {chapters,scenarios,level,personal,unlocked,start,tick,finish};
})();
