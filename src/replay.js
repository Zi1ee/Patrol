'use strict';
const replay=(()=>{
  const held=['left','right','up','down','boost','powerUp','powerDown','cannon'];
  const tapped=['launch','target','roll','gear','camera','radar','skill','repair','upgrade1','upgrade2','upgrade3','craft','discard'];
  const maxFrame=(1<<30)|(30<<25)|(30<<20)|0xfffff;
  const bit=action=>{
    const index=held.indexOf(action);
    return index<0?0:1<<index;
  };
  const queued=action=>{
    // B now opens a paused dialog. Its former tap bit is free for the held
    // extraction key in survival; the academy's B drill is not a formal run.
    if(action==='extract')return queued('craft');
    if(action==='discard') return 1<<30;
    const index=tapped.indexOf(action);
    return index<0?bit(action):1<<(held.length+index);
  };
  const encode=value=>Math.round(clamp(value,-1,1)*15)+15;
  const stick=frame=>frame===undefined?[0,0]:[(((frame>>>20)&31)-15)/15,(((frame>>>25)&31)-15)/15];
  const valid=frame=>Number.isInteger(frame)&&frame>=0&&frame<=maxFrame&&(frame>>>20&31)<=30&&(frame>>>25&31)<=30;
  function capture(run){
    let frame=run.pendingCommands||0;
    for(const action of held) if(input.keys.has(options.keys[action])) frame|=bit(action);
    if(run.config.mode==='survival'&&!run.breakHold&&input.keys.has(options.keys.extract))frame|=queued('extract');
    run.breakHold=false;
    if(input.touchBoost) frame|=bit('boost');
    if(game.pointerGun) frame|=bit('cannon');
    frame|=(encode(input.x)<<20)|(encode(input.y)<<25);
    run.pendingCommands=0;
    const last=run.trace.at(-1);
    if(last?.[0]===frame) last[1]++;
    else run.trace.push([frame,1]);
    return frame;
  }
  const idle=(15<<20)|(15<<25);
  return {tapped,bit,queued,stick,valid,capture,idle,manual:false};
})();
