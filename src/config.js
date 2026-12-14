'use strict';
const MOUSE_CODES=Object.freeze(['Mouse0','Mouse1','Mouse2','Mouse3','Mouse4']);
const KEY_LAYOUT=3;
const PREVIEW_KEYS=Object.freeze({camera:'Space',launch:'Mouse2',cannon:'Mouse0',target:'Tab',roll:'KeyR',boost:'ControlLeft',powerUp:'Digit1',powerDown:'Digit2',radar:'KeyG',map:'KeyM',look:'AltLeft',gear:'KeyL',left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',pause:'Escape',photo:'KeyP',skill:'KeyX',repair:'KeyH',upgrade1:'KeyZ',upgrade2:'KeyC',upgrade3:'KeyV',craft:'KeyB',discard:'KeyJ',extract:'KeyQ'});
const DEFAULT_KEYS=Object.freeze({camera:'Space',launch:'KeyU',cannon:'KeyJ',target:'Tab',roll:'KeyR',boost:'ControlLeft',brake:'KeyE',radar:'KeyG',map:'KeyM',look:'AltLeft',gear:'KeyL',left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',pause:'Escape',photo:'KeyP',skill:'KeyI',repair:'KeyH',upgrade1:'Digit1',upgrade2:'Digit2',upgrade3:'Digit3',craft:'KeyB',discard:'KeyK',extract:'KeyQ'});
const LEGACY_KEYS=Object.freeze({launch:'KeyF',cannon:'KeyG',boost:'ShiftLeft',powerUp:'KeyW',powerDown:'KeyS',radar:'KeyV',left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'});
const DEFAULT_OPTIONS=Object.freeze({difficulty:'normal',language:'zh',flight:'arcade',protect:true,sensitivity:1,inverted:false,quality:'auto',master:.65,engine:.7,combat:.7,muted:true,debug:false,radar:true,hudMap:1,hudStatus:1,hudTask:1,day:'sunset',weather:'clear',fuel:false,keys:DEFAULT_KEYS});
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
const GUN_ASSIST=Object.freeze({angle:15,range:148,acquire:.16});
const MODES=Object.freeze(['free','training','campaign','survival','dogfight']);
const QUALITY=Object.freeze({low:196,medium:400,high:640,fullhd:1080,auto:448});
const store=(()=>{
  let memory={},session=null,flush=null;
  const name='patrol.golden-hour.v2';
  try{memory=JSON.parse(localStorage.getItem(name)||'{}')||{};}catch{}
  return {
    get:key=>(session||memory)[key],
    set(key,value){
      if(session){session[key]=value;flush?.(key,session);return;}
      memory[key]=value;
      try{localStorage.setItem(name,JSON.stringify(memory));}catch{}
    },
    open(data,write){session={options:data.options,tutorial3:data.tutorial};flush=write;},
    close(){session=null;flush=null;}
  };
})();
function keyboardCode(code){return typeof code==='string'&&/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(code)&&!code.startsWith('Mouse')&&code!=='Unidentified';}
function changeBinding(keys,action,code){
  if(!Object.hasOwn(keys,action)||!keyboardCode(code))return false;
  const owner=Object.keys(keys).find(key=>keys[key]===code);
  if(owner) keys[owner]=keys[action];
  keys[action]=code;
  return true;
}
function readOptions(){
  const savedOptions=store.get('options')||{}, keys={...DEFAULT_KEYS}, result={...DEFAULT_OPTIONS};
  for(const action of Object.keys(keys)){
    const saved=savedOptions.keys?.[action];
    if(!keyboardCode(saved))continue;
    if(savedOptions.keyLayout===KEY_LAYOUT){changeBinding(keys,action,saved);continue;}
    if(saved===PREVIEW_KEYS[action]||saved===LEGACY_KEYS[action]||Object.values(DEFAULT_KEYS).includes(saved))continue;
    changeBinding(keys,action,saved);
  }
  const choices={language:['zh','en'],difficulty:Object.keys(DIFFICULTY),flight:['arcade','advanced'],quality:Object.keys(QUALITY),
    day:['sunset','cycle','dawn','noon','night'],weather:['clear','cycle','fog','rain','storm']};
  for(const [key,defaultValue] of Object.entries(DEFAULT_OPTIONS)){
    const saved=savedOptions[key];
    if(choices[key]?.includes(saved)||typeof saved==='boolean'&&typeof defaultValue==='boolean') result[key]=saved;
    if(typeof saved==='number'&&Number.isFinite(saved)&&typeof defaultValue==='number'){
      result[key]=key.startsWith('hud')?Math.max(.7,Math.min(1.4,saved)):key==='sensitivity'?Math.max(.4,Math.min(1.8,saved)):Math.max(0,Math.min(1,saved));
    }
  }
  return {...result,keyLayout:KEY_LAYOUT,keys};
}
const options=readOptions();
const stats={...DEFAULT_STATS,...store.get('stats')};
if(!Array.isArray(stats.achievements)) stats.achievements=[];
const textFor=(en,zh)=>options.language==='zh'?zh:en;
const formatTime=seconds=>{
  const s=Math.floor(Math.max(0,seconds));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
};
const MOUSE_NAMES=[['LMB','鼠标左键'],['MMB','鼠标中键'],['RMB','鼠标右键'],['Mouse 4','鼠标侧键 1'],['Mouse 5','鼠标侧键 2']];
function formatKey(code){
  const mouse=MOUSE_NAMES[MOUSE_CODES.indexOf(code)];
  if(mouse) return textFor(...mouse);
  const modifier=/^(Control|Alt|Shift)(Left|Right)$/.exec(code);
  if(modifier){
    const name=modifier[1]==='Control'?'Ctrl':modifier[1];
    const side=modifier[2];
    return textFor(side+' '+name,(side==='Left'?'左 ':'右 ')+name);
  }
  return code.replace(/^(Key|Digit|Arrow)/,'');
}
const ACHIEVEMENTS=Object.freeze({
  flight:['First Flight','首次起飞'],first:['First Confirmed Kill','首次击毁'],ace:['Ace Pilot','王牌飞行员'],
  clean:['Unscathed','无伤通关'],chain:['Double Strike','连续击毁'],survivor:['Survival Expert','生存专家'],low:['Lake Skimmer','低空飞行挑战']
});
