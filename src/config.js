'use strict';
const DEFAULT_KEYS=Object.freeze({camera:'Space',launch:'KeyF',cannon:'KeyG',target:'Tab',roll:'KeyR',boost:'ShiftLeft',powerUp:'KeyW',powerDown:'KeyS',radar:'KeyV',map:'KeyM',look:'AltLeft',gear:'KeyL',left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown',pause:'Escape'});
const DEFAULT_OPTIONS=Object.freeze({difficulty:'normal',language:'en',flight:'arcade',protect:true,sensitivity:1,inverted:false,quality:'auto',master:.65,engine:.7,combat:.7,muted:true,debug:false,radar:true,day:'sunset',weather:'clear',fuel:false,keys:DEFAULT_KEYS});
const DEFAULT_STATS=Object.freeze({sorties:0,seconds:0,distance:0,kills:0,shots:0,hits:0,missions:0,score:0,survival:0,rating:0,achievements:[],wins:0});
const DIFFICULTY=Object.freeze({
  easy:{turn:.63,react:.80,shot:1.10,damage:.58,hp:.85,assist:1.22},
  normal:{turn:.81,react:.55,shot:.75,damage:.85,hp:1,assist:1},
  hard:{turn:1.02,react:.38,shot:.51,damage:1,hp:1.06,assist:.88},
  ace:{turn:1.20,react:.24,shot:.38,damage:1.17,hp:1.12,assist:.78}
});
const WEAPONS=Object.freeze({
  cannon:{ammo:260,interval:.082,life:1.28,speed:220,damage:9.5,contact:.46},
  missile:{reserve:16,interval:.24,reload:3.6,life:7.8,speed:157,damage:58,contact:2}
});
const MODES=Object.freeze(['free','training','dogfight','survival']);
const QUALITY=Object.freeze({low:196,medium:268,high:340,auto:340});
const store=(()=>{
  let memory={};
  const name='patrol.golden-hour.v2';
  try{memory=JSON.parse(localStorage.getItem(name)||'{}')||{};}catch{}
  return {
    get:key=>memory[key],
    set(key,value){
      memory[key]=value;
      try{localStorage.setItem(name,JSON.stringify(memory));}catch{}
    }
  };
})();
const savedOptions=store.get('options')||{};
const options={...DEFAULT_OPTIONS,...savedOptions,keys:{...DEFAULT_KEYS,...savedOptions.keys}};
const stats={...DEFAULT_STATS,...store.get('stats')};
if(!Array.isArray(stats.achievements)) stats.achievements=[];
const textFor=(en,zh)=>options.language==='zh'?zh:en;
const formatTime=seconds=>{
  const s=Math.floor(Math.max(0,seconds));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
};
const formatKey=code=>code.replace(/^Key/,'').replace('Arrow','').replace(/^(Shift|Alt)(Left|Right)$/,'$1');
const ACHIEVEMENTS=Object.freeze({
  flight:['First Flight','首次起飞'],first:['First Confirmed Kill','首次击毁'],ace:['Ace Pilot','王牌飞行员'],
  clean:['Unscathed','无伤通关'],chain:['Double Strike','连续击毁'],survivor:['Survival Expert','生存专家'],low:['Lake Skimmer','低空飞行挑战']
});
const TRAINING=Object.freeze([
  ['Steer the aircraft with your mouse or arrow keys.','移动鼠标或按方向键控制飞机。'],
  ['Change camera view.','切换一次相机视角。'],
  ['Hold boost until the afterburner lights.','长按加力直到后燃器点亮。'],
  ['Select the drone and keep it ahead until locked.','选择无人靶机并保持机头朝向目标，直到锁定。'],
  ['Fire the cannon and launch a missile.','发射一次机炮和一枚导弹。'],
  ['Destroy the training drone.','击毁训练靶机。']
]);
