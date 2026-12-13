'use strict';
// Title-screen selection is independent of flight bindings and of which dialog is open.
const homeMenu=(()=>{
  let nav,entries=[],selected=0,lastKey=-Infinity,lastWheel=-Infinity,delta=0,lastStep=-Infinity;
  const id=row=>row?.dataset.cmd||row?.id;
  const available=()=>ready&&game.phase==='menu'&&!ui.view&&!account.locked&&!document.querySelector('dialog[open]');
  const reserved=e=>e.altKey||e.metaKey||e.ctrlKey||e.isComposing||
    (e.target instanceof Element&&e.target.closest('dialog,form,input,textarea,select,[contenteditable]'));
  function cue(){
    if(options.muted||!options.master||!options.combat)return;
    // On a new session, unlock Web Audio on the first gesture without changing preferences.
    if(!sound?.enabled)toggleSound(true,true);
    if(!sound?.enabled)return;
    if(sound.audio.state==='suspended')sound.audio.resume().catch(()=>{});
    game.playCue('cursor');
  }
  function reveal(){
    const row=entries[selected];
    if(!row||!nav.clientHeight)return;
    // Scroll only this strip, never the page, the scene, or an open dialog.
    nav.scrollTop=row.offsetTop-Math.floor(nav.clientHeight/row.offsetHeight/2)*row.offsetHeight;
  }
  function show(index,focus=false){
    selected=index;
    entries.forEach((row,i)=>{
      row.tabIndex=i===selected?0:-1;
      if(i===selected)row.setAttribute('aria-current','true');else row.removeAttribute('aria-current');
    });
    const digits=n=>String(n).padStart(2,'0');
    $('#home-current').textContent=digits(selected+1);
    $('#home-count').textContent=digits(entries.length);
    $('#home-up').disabled=selected===0;
    $('#home-down').disabled=selected===entries.length-1;
    if(focus)entries[selected].focus({preventScroll:true});
    reveal();
  }
  function move(step){
    const next=selected+step;
    if(next<0||next>=entries.length)return;
    show(next,true);
    cue();
  }
  function key(e){
    if(!available()||reserved(e))return false;
    // A focused pilot name owns its native Enter/Space activation.
    if(e.target===$('#pilot-name')&&(e.code==='Enter'||e.code==='NumpadEnter'))return false;
    const step={KeyW:-1,ArrowUp:-1,KeyS:1,ArrowDown:1}[e.code];
    if(!step&&e.code!=='Enter'&&e.code!=='NumpadEnter')return false;
    e.preventDefault();e.stopPropagation();
    if(!step){if(!e.repeat)entries[selected].click();return true;}
    if(!e.repeat||e.timeStamp-lastKey>=105){lastKey=e.timeStamp;move(step);}
    return true;
  }
  function wheel(e){
    if(!available()||reserved(e)||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    e.preventDefault();
    const d=e.deltaY;
    const first=e.timeStamp-lastWheel>170;
    if(first||Math.sign(delta)!==Math.sign(d))delta=0;
    lastWheel=e.timeStamp;
    // One mouse notch is always one row. Coalesce the sub-pixel tail of a touchpad flick.
    if(!first&&!e.deltaMode&&Math.abs(d)<40){
      delta+=d;
      if(Math.abs(delta)<22||e.timeStamp-lastStep<85)return;
    }
    delta=0;lastStep=e.timeStamp;
    move(Math.sign(d));
  }
  function bind(){
    nav=$('#brief-nav');
    window.addEventListener('wheel',wheel,{passive:false});
    new ResizeObserver(reveal).observe(nav);
    $('#home-up').addEventListener('click',()=>{if(available())move(-1);});
    $('#home-down').addEventListener('click',()=>{if(available())move(1);});
    nav.addEventListener('click',e=>{
      const next=entries.indexOf(e.target.closest('button'));
      if(next<0||!available()||next===selected)return;
      show(next);
      if(id(entries[next])!=='menu-sound')cue();
    },true);
  }
  function refresh({button,word,esc}){
    const home=game.phase==='menu',app=$('#app'),wasHome=app.classList.contains('home');
    app.classList.toggle('home',home);
    $('#brief-nav').hidden=!home;
    const name=$('#pilot-name');
    name.hidden=!home||!account.profile;
    name.textContent=account.profile?.username||'';
    name.title=word('Pilot profile','飞行员资料');
    if(!home)return;
    const previous=wasHome?id(entries[selected]):'launch',focus=nav.contains(document.activeElement);
    const p=account.profile,stock=account.inventory?.hangar,info=$('#pilot-card');
    info.hidden=!stock;
    if(stock){
      const plane=patrolCatalog.aircraft[stock.active];
      info.innerHTML=itemArt.icon(stock.active)+'<b>'+esc(word(plane.name,plane.zh))+' · LV '+p.level+'</b>'+
        '<span title="'+word('Coins','金币')+'">'+itemArt.icon('coins')+p.coins+'</span>'+
        '<span title="'+word('Diamonds','钻石')+'">'+itemArt.icon('diamonds')+p.diamonds+'</span>';
    }else info.replaceChildren();
    const rewards=account.pendingGoals().length;
    const row=(action,en,zh,style='subtle')=>button(action,word(en,zh),style);
    // Launch is the fixed first button. Keep the DOM and scroll order identical.
    $('#home-routes').innerHTML=row('lessons','Flight academy','飞行学院')+
      (stock?row('hangar','Hangar','机库'):'')+
      (account.goals?button('achievements',word('Rewards','成就与任务')+(rewards?' · '+rewards:''),rewards?'ready-reward':'subtle'):'')+
      row('stats','Record','战绩')+
      row('controls','Guide','指南')+row('perspective','Starting view','起飞视角')+
      row('menu-sound',options.muted?'Sound · Off':'Sound · On',options.muted?'声音 · 关':'声音 · 开')+
      row('settings','Settings','设置');
    nav.setAttribute('aria-label',word('Main menu','主菜单'));
    $('#home-up').setAttribute('aria-label',word('Previous entry','上一项'));
    $('#home-down').setAttribute('aria-label',word('Next entry','下一项'));
    nav.querySelector('[data-cmd=menu-sound]').setAttribute('aria-pressed',String(!options.muted));
    entries=[...nav.querySelectorAll('button')];
    show(Math.max(0,entries.findIndex(row=>id(row)===previous)),focus&&!ui.view);
  }
  return {bind,refresh,key,cue};
})();
