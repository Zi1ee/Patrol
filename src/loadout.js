'use strict';
const loadout=(()=>{
  const caps={hp:[70,235],armor:[0,.52],speed:[.68,1.48],accel:[.65,1.6],turn:[.62,1.6],gunRate:[.65,1.68],
    gunDamage:[.7,1.9],ammo:[140,420],missiles:[6,32],missileDamage:[.75,1.68],lock:[.7,1.65],tracking:[.7,1.62],
    radar:[.7,1.55],fuel:[.75,1.75],cooldown:[12,38],regen:[0,.7],shield:[0,62],ward:[0,2],bump:[0,2]};
  const base={hp:100,armor:0,speed:1,accel:1,turn:1,gunRate:1,gunDamage:1,ammo:260,missiles:16,missileDamage:1,
    lock:1,tracking:1,radar:1,fuel:1,cooldown:22,regen:0,shield:0,ward:0,bump:0};
  const starter={aircraft:'sparrow',level:1,skin:'default',fitted:[],ammo:-1,missiles:-1,repairs:0};
  const skills={boost:['Thrust boost','推进强化'],shield:['Energy shield','紧急护盾'],rapid:['Rapid fire','速射'],
    agility:['Agility pulse','机动强化'],guidance:['Guidance pulse','追踪强化'],repair:['Quick repair','快速维修']};
  const skillEffects={boost:['Briefly boosts cruise speed','短时提升巡航速度'],shield:['Restore 38 shield, up to 62','恢复 38 点护盾，最多 62 点'],
    rapid:['Fire 28% faster for 5 seconds','5 秒内机炮射速提高 28%'],agility:['Turn 26% faster for 5 seconds','5 秒内转向提高 26%'],
    guidance:['Enhance missile skill for 5 seconds','5 秒内强化导弹效果'],repair:['Restore 24 hull','恢复 24 点机体耐久']};
  const synergies={fire:{gunDamage:.13},armor:{hp:14,armor:.035},missile:{tracking:.10,missiles:3},
    agility:{turn:.085,speed:.04},repair:{regen:.15},energy:{cooldown:-4,shield:12}};
  const labels={hp:['Hull','生命'],armor:['Armor','护甲'],speed:['Speed','速度'],accel:['Acceleration','加速'],turn:['Turn rate','转向'],
    gunRate:['Fire rate','射速'],gunDamage:['Cannon damage','机炮伤害'],ammo:['Cannon capacity','机炮容量'],missiles:['Missiles','导弹容量'],
    missileDamage:['Missile damage','导弹伤害'],lock:['Lock range','锁定范围'],tracking:['Tracking','追踪'],radar:['Radar','雷达范围'],
    fuel:['Fuel','燃油'],cooldown:['Cooldown','冷却'],regen:['Repair rate','恢复速度'],shield:['Shield','护盾'],ward:['Guard charges','防御次数'],bump:['Impact charges','碰撞防护']};
  const skins={sand:[[.9,.77,.6],[1,.84,.39]],forest:[[.36,.77,.51],[.36,.94,.61]],prism:[[.86,.55,1],[1,.42,.84]],sunrise:[[1,.54,.24],[.97,.54,.31]],bluehour:[[.38,.68,.92],[.40,.68,1]]};
  // This affects derived stats only. Saved rank and ownership are never changed.
  const effectiveSteps=steps=>{const extra=Math.max(0,steps-2);return Math.min(steps,2)+extra/(1+.0375*extra);};
  const combat=(snapshot=starter,temporary={})=>{
    const plane=patrolCatalog.aircraft[snapshot.aircraft]||patrolCatalog.aircraft.sparrow;
    const attributes={...base};
    for(const key of Object.keys(base)) if(typeof plane[key]==='number') attributes[key]=plane[key];
    const level=clamp(Math.trunc(Number(snapshot.level))||1,1,8)-1;
    const gain=effectiveSteps(level);
    attributes.hp+=gain*3;attributes.gunDamage+=gain*.014;attributes.armor+=gain*.005;attributes.speed+=gain*.006;
    const addEffects=(mods,scale=1)=>{for(const key of Object.keys(mods)) if(key in base) attributes[key]+=mods[key]*scale;};
    const tags={};
    for(const item of [...new Set(snapshot.fitted||[])].slice(0,plane.slots)){
      const data=patrolCatalog.items[item];
      if(data?.mods){
        const gear=clamp(Math.trunc(Number(snapshot.gearLevels?.[item]))||1,1,10)-1;
        addEffects(data.mods,1+effectiveSteps(gear)*.025);tags[data.tag]=(tags[data.tag]||0)+1;
      }
    }
    for(const [tag,count] of Object.entries(tags)) if(count>=2) addEffects(synergies[tag],count>=4?1.65:1);
    addEffects(temporary);
    for(const [key,[lo,hi]] of Object.entries(caps)) attributes[key]=clamp(attributes[key],lo,hi);
    attributes.ammo=Math.round(attributes.ammo);attributes.missiles=Math.round(attributes.missiles);
    return {...attributes,skill:plane.skill,slots:plane.slots,tags,tint:skins[snapshot.skin]||null};
  };
  function setup(run){
    const snapshot=run.config.loadout||starter;
    run.loadout=snapshot;run.build=combat(snapshot);run.skillReady=0;run.skillUntil=0;run.repairs=snapshot.repairs||0;
    run.recoveryAt=0;run.shield=run.build.shield;run.ward=run.build.ward;run.bumpShield=run.build.bump;
    ship.hp=ship.maxHp=run.build.hp;
    run.ammo=snapshot.ammo>=0?Math.min(snapshot.ammo,run.build.ammo):run.build.ammo;
    run.reserve=snapshot.missiles>=0?Math.min(snapshot.missiles,run.build.missiles):run.build.missiles;
  }
  function skill(run){
    if(run.time<run.skillReady) return;
    const id=run.build.skill;
    run.skillReady=run.time+run.build.cooldown;run.skillUntil=run.time+5;
    if(id==='shield') run.shield=Math.min(62,run.shield+38);
    if(id==='repair') ship.hp=Math.min(ship.maxHp,ship.hp+24);
    game.notify(skills[id],1.8,'team');game.playCue('select');
  }
  function repair(run){
    if(run.repairs<=0||ship.hp>=ship.maxHp||run.time<run.recoveryAt) return;
    run.repairs--;run.recoveryAt=run.time+7;ship.hp=Math.min(ship.maxHp,ship.hp+34);
    game.notify(['REPAIR KIT USED','已使用维修组件'],1.8,'team');game.playCue('select');
  }
  function snapshot(stock){
    if(!stock) return starter;
    const {active,aircraft,skin,fitted,gearLevels}=stock;
    return {...starter,aircraft:active,level:aircraft[active],skin,fitted,gearLevels};
  }
  const power=b=>Math.round((b.hp+b.shield*.45)/(1-b.armor)*2.6+120*b.gunRate*b.gunDamage+66*b.missileDamage*b.tracking+36*(b.speed+b.turn)+b.missiles*2);
  return {power,skins,base,starter,combat,effectiveSteps,setup,skill,repair,snapshot,labels,skills,skillEffects,synergies};
})();
