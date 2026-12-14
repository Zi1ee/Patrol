'use strict';
// Player-only, handcrafted silhouettes. The hangar cards and in-flight paint share
// the same colour keys. These are local drawing coordinates, not flight settings.
const playerAirframes=(()=>{
  // Each strip proceeds outwards: [distance from spine, front, back, height].
  // The paired crests are [tip offset, height, front, back].
  const forms={
    sparrow:{
      width:.81,nose:5.3,crest:[1.87,1.74,-3.04,-3.92],
      wing:[[.53,1.87,-1.68,.09],[1.85,1.03,-1.89,.08],[4.85,-.58,-2.21,.03],[5.74,-1.07,-2.33,.14]],
      tail:[[.58,-1.73,-3.88,.05],[2.05,-3.10,-4.30,.11],[2.66,-4.16,-4.56,.24]]
    },
    falcon:{
      width:.68,nose:5.96,crest:[1.29,2.21,-3.46,-4.07],
      wing:[[.48,1.42,-1.42,.11],[1.65,.92,-1.67,.04],[4.65,-1.32,-2.44,-.16],[6.10,-2.80,-2.95,-.24]],
      tail:[[.63,-1.95,-3.42,.06],[2.26,-3.31,-4.29,.19],[3.46,-4.80,-4.96,.64]]
    },
    guardian:{
      width:1.02,nose:4.87,crest:[1.30,1.29,-2.10,-4.08],
      wing:[[.56,2.2,-2.17,.13],[2.25,1.97,-2.17,.15],[4.02,1.88,-2.17,.25],[5.60,1.02,-2.17,.25],[6,.82,-2.17,.18]],
      tail:[[.65,-1.80,-4.04,.05],[2.64,-2.09,-4.04,.14],[2.91,-3.92,-4.04,.14]],
      tips:[[2.63,2.98,.22,.42],[3.95,2.98,.22,.42],[4.08,1.80,.31,.34]]
    },
    viper:{
      width:.67,nose:5.79,crest:[2.52,1.35,-3.65,-4.29],
      wing:[[.46,1.11,-1.67,.07],[1.59,.75,-1.71,.11],[4.61,-.29,-2.37,.18],[5.21,.77,-2.55,.52],[5.82,1.73,-2.78,1.07]],
      tail:[[.57,-1.85,-3.54,.06],[2.05,-2.41,-4.32,.09],[2.71,-4.56,-5.02,-.22]]
    },
    phantom:{
      width:.88,nose:5.04,crest:[2.06,.72,-2.91,-3.29],
      wing:[[.36,4.36,-4.13,.12],[1.84,2.65,-2.75,.22],[3.27,.97,-3.72,.16],[4.28,-.18,-2.07,.05],[6.51,-2.73,-2.87,-.24]]
    },
    tempest:{
      width:.69,nose:5.97,crest:[2.56,2.06,-3.06,-3.74],
      wing:[[.5,1.23,-1.80,.16],[1.71,.71,-2.07,.13],[4.15,-.52,-2.43,.08],[5,2.42,-2.63,.62],[6.45,-3.02,-3.16,.01]],
      tail:[[.62,-1.84,-3.39,.1],[1.94,-2.27,-4.31,.30],[2.28,-4.06,-4.52,.34]],
      tips:[[.49,4.7,2.12,.24],[1.9,2.15,2.02,.11]]
    },
    phoenix:{
      width:.72,nose:5.47,crest:[1.58,1.50,-3.21,-3.91],
      wing:[[.49,1.26,-2.23,.13],[1.65,1.14,-2.67,.17],[3.18,1.85,-2.94,.34],[4.63,2.54,-1.34,.73],[5.93,3.26,3.02,1.38]],
      tail:[[.57,-1.71,-3.94,.11],[2.24,-2.65,-4.34,.34],[4.13,-4.73,-4.90,.97]],
      tips:[[3.16,.55,-2.84,.36],[4.64,.31,-1.46,.81],[6.62,.56,.35,1.26]]
    },
    titan:{
      width:1.18,nose:5.14,crest:[3.32,1.49,-2.56,-4.24],
      wing:[[.58,2.26,-2.59,.16],[2.97,1.85,-2.68,.23],[4.93,1.66,-2.59,.28],[6.23,.74,-2.82,.08],[6.74,.44,-2.92,.08]],
      tail:[[.75,-2.14,-3.96,.11],[2.16,-2.48,-3.23,.14],[2.81,-2.15,-4.69,.23],[4.24,-2.17,-4.69,.23]],
      tips:[[2.98,1.66,-.76,.42],[3.35,3.44,-.76,.54],[5.08,3.44,-.76,.54],[5.22,1.19,-.76,.25]]
    }
  };
  // Original drawing plates only: no flight parameters.
  Object.assign(forms,{
    kestrel:{width:.68,nose:5.75,crest:[2.09,1.64,-3.17,-4.29],
      wing:[[.44,2.2,-1.52,.15],[1.52,1.03,-1.69,.15],[2.9,.45,-2.61,.24],[4.15,2.47,-1.14,.56],[5.63,3.34,2.30,1.04],[6.46,-.77,-2.92,.39]],
      tail:[[.6,-2.23,-4.11,.09],[2.43,-2.62,-4.03,.24],[3.12,-4.19,-4.81,.48]]},
    manta:{width:1.27,nose:4.48,crest:[2.12,.8,-2.68,-3.84],
      wing:[[.64,2.31,-2.78,.10],[2.65,2.97,-2.72,.19],[4.8,2.27,-2.91,.14],[6.10,1.16,-2.38,-.12],[7.1,-.23,-1.98,-.5]],
      tail:[[.84,-2.48,-4.01,.10],[2.57,-2.73,-3.32,.14],[3.33,-3.86,-4.04,.2]]},
    aurora:{width:.91,nose:6,crest:[1.84,2.13,-2.89,-4.26],
      wing:[[.53,1.7,-1.56,.18],[1.64,1.24,-1.94,.21],[3.38,.68,-2.56,.34],[4.25,2.79,-1.27,.77],[5.28,2.55,-2.21,.71],[6.0,-1.23,-2.27,.63],[6.51,-2.96,-3.12,.49]],
      tail:[[.65,-1.74,-4.0,.07],[2.17,-2.24,-4.32,.11],[3.49,-3.9,-4.59,.52]],
      tips:[[2.7,2.43,1.02,.31],[3.47,3.12,1.19,.37],[4.15,3.89,1.96,.49]]}
  });
  const cache=new Map(),enemyCache=new Map();
  const silhouettes=['guardian','phantom','viper','kestrel','manta','aurora'];
  const opposition=[
    {body:[.61,.26,.27],accent:[.98,.71,.34]}, {body:[.40,.25,.48],accent:[.98,.62,.72]},
    {body:[.46,.32,.25],accent:[1,.54,.31]}, {body:[.46,.48,.57],accent:[.98,.51,.38]},
    {body:[.57,.41,.31],accent:[1,.80,.37]}, {body:[.48,.20,.35],accent:[.95,.68,.65]}
  ];
  const hash32=n=>{n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return (n^(n>>>16))>>>0;};
  function enemy(actorId,seed=0){
    const h=hash32(Math.imul((Number(actorId)||0)>>>0,0x9e3779b9)^((Number(seed)||0)>>>0)^0xa513cc47);
    const form=silhouettes[(h&0xffff)%silhouettes.length],color=(h>>>16)%opposition.length;
    const key=form+':'+color;
    if(!enemyCache.has(key))enemyCache.set(key,make(form,'default',opposition[color]));
    return enemyCache.get(key);
  }
  function make(id,skin,override){
    const {width:w,nose,wing,tail,tips,crest}=forms[id],paint=override||itemArt.aircraftPaint(id);
    const tint=loadout.skins[skin]||null;
    const body=tint?tint[0]:paint.body,accent=tint?mul(tint[1],.74):paint.accent;
    const mid=mul(body,.72),shadow=mul(body,.46),light=mixV(body,[1,1,.97],.32);
    const {dark,iron}=palette,mesh=[];
    const panel=[body,mid,shadow],trim=[accent,mul(accent,.8),dark];
    meshTube(mesh,[[0,0,nose,.025,.018],[0,0,3.58,w*.63,.38],[0,-.07,1.2,w,.55],[0,-.10,-3.6,w*.82,.43],[0,-.12,-4.15,.2,.17]],
      [[light,body,shadow],panel,[light,mid,shadow],trim]);
    meshTube(mesh,[[0,.34,3.22,.18,.027],[0,.56,2.43,.53,.22],[0,.61,1.33,.55,.37],[0,.4,.04,.22,.06]],
      [[[.79,1,.94],[.28,.68,.76],iron],[[.45,.89,.91],[.12,.36,.49],dark],[[.13,.35,.5],shadow,dark]]);
    for(const side of [-1,1]){
      const p=(x,y,z)=>V(x*side,y,z);
      function strip(stations,base,thickness){
        // Connected panels rather than a triangle fan: negative space between
        // swept tips, notches and feather ends stays open from every view.
        let prev;
        for(const [i,[x,front,back,y]] of stations.entries()){
          const section=f=>p(x,y,front+(back-front)*f);
          const a=section(0),b=section(.33),c=section(.56),d=section(1);
          const e=p(x,y-thickness,back),f=p(x,y-thickness,front);
          if(prev){
            const [A,B,C,D,E,F]=prev,last=i===stations.length-1;
            face(mesh,last?accent:base,A,a,b,B);
            face(mesh,last?light:accent,B,b,c,C);
            face(mesh,last?accent:mid,C,c,d,D);
            face(mesh,shadow,F,f,e,E);
            face(mesh,dark,A,a,f,F);face(mesh,dark,D,d,e,E);
          }
          if(!prev||i===stations.length-1)face(mesh,shadow,a,d,e,f);
          prev=[a,b,c,d,e,f];
        }
      }
      strip(wing,body,.15);
      if(tail)strip(tail,light,.12);
      if(tips)strip(tips,light,.32);
      const x=side*1.01;
      meshTube(mesh,[[x,-.08,1.58,.38,.34],[x,-.12,.79,.68,.51],[x,-.12,-2.64,.6,.56],[x,-.12,-3.86,.52,.46],[x,-.12,-4.19,.38,.35]],
        [[shadow,iron,dark],panel,trim,[light,shadow,dark]]);
      const [peak,h,lead,end]=crest,root=id==='titan'?2.96:1.12;
      const blade=[p(root,.08,-1.67),p(peak,h,lead),p(peak+.06,h,end),p(root+.08,.08,-4.03)];
      const rim=blade.map(v=>add(v,p(.17,0,0)));
      for(const [A,B,C,D] of [blade,rim]){
        const m=mixV(A,B,.68),n=mixV(D,C,.68);
        face(mesh,body,A,m,n,D);face(mesh,accent,m,B,C,n);
      }
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        face(mesh,[shadow,light,accent,dark][i],blade[i],blade[j],rim[j],rim[i]);
      }
    }
    const flap=wing.slice(1,3).map(([x,,back,y])=>[x,y,back]);
    return {mesh,flap,tint,shadow,accent};
  }
  function current(){
    // A server ticket or a local flight plan is authoritative for this sortie.
    // The menu alone follows the equipped aircraft, never the hovered card.
    const run=game.run,stock=account.inventory?.hangar;
    const active=run?run.loadout?.aircraft:stock?.active,skin=run?run.loadout?.skin:stock?.skin;
    const id=Object.hasOwn(forms,active)?active:loadout.starter.aircraft;
    const paint=Object.hasOwn(loadout.skins,skin)?skin:'default';
    const key=id+':'+paint;
    if(!cache.has(key))cache.set(key,make(id,paint));
    return cache.get(key);
  }
  return {current,enemy};
})();
