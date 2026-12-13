'use strict';
const ui=(()=>{
  const desc={
    free:['Free Flight','自由飞行','Explore the lake district and practice with your weapons.','自由探索湖区并练习使用武器。'],
    training:['Training','飞行训练','Learn the controls and take down a training drone.','学习操控并击毁训练靶机。'],
    dogfight:['Dogfight','空中对战','Engage a hostile flight or fly a mission.','与敌机空战或执行指定任务。'],
    survival:['Survival','生存模式','Stay airborne through escalating waves.','在逐渐增强的敌军波次中坚持飞行。']
  };
  const fields={
    camera:['Camera','切换视角'],launch:['Missile','发射导弹'],cannon:['Cannon','机炮'],target:['Target','选择目标'],
    roll:['Roll','滚转'],boost:['Boost','加力'],powerUp:['Throttle up','增加油门'],powerDown:['Throttle down','减少油门'],
    radar:['Radar','切换雷达'],map:['Tactical map','战术地图'],look:['Free look','自由观察'],gear:['Landing gear','起落架'],
    left:['Left','向左'],right:['Right','向右'],up:['Climb','爬升'],down:['Dive','俯冲'],pause:['Pause','暂停']
  };
  const word=(en,zh)=>textFor(en,zh);
  const pair=a=>word(a[0],a[1]);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let view='',tab='flight',rebinding='',radarTick=0,uiTick=0,compact=false;
  const cfg={mode:'free',count:3,difficulty:options.difficulty,mission:'',enemies:false,seed:''};
  const api={};
  Object.defineProperty(api,'view',{get:()=>view});
  const dialog=()=>$('#patrol-dialog');
  const button=(action,title,style='outline')=>'<button type="button" class="'+style+'" data-cmd="'+action+'">'+esc(title)+'</button>';
  const nav=(actions)=>'<div class="dialog-foot">'+actions.join('')+'</div>';
  const row=(label,field)=>'<label class="formrow"><span>'+esc(label)+'</span>'+field+'</label>';
  const pick=(name,value,list,kind='opt')=>'<select data-'+kind+'="'+name+'">'+list.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';
  const check=(name,value,kind='opt')=>'<input type="checkbox" data-'+kind+'="'+name+'"'+(value?' checked':'')+'>';
  const range=(name,value,min,max,step)=>'<input type="range" data-opt="'+name+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output>'+Math.round(value*100)+'%</output>';
  const stat=(title,value)=>'<div class="stat"><span>'+esc(title)+'</span><strong>'+esc(value)+'</strong></div>';
  const finishButton=()=>button('back',word('Back','返回'));
  const modeTitle=mode=>pair(desc[mode]);
  function optionsList(){
    const levels=[['easy','Easy','简单'],['normal','Normal','普通'],['hard','Hard','困难'],['ace','Ace','王牌']];
    const missions=globalThis.patrolMissions?.list||[];
    let html='<h3>'+word('Flight plan','飞行计划')+'</h3>';
    html+=row(word('Difficulty','难度'),pick('difficulty',cfg.difficulty,levels.map(([k,en,zh])=>[k,word(en,zh)]),'cfg'));
    if(cfg.mode==='dogfight') html+=row(word('Assignment','任务'),pick('mission',cfg.mission,[['',word('Skirmish','遭遇战')],...missions.map(m=>[m.id,pair(m.title)])],'cfg'));
    if(cfg.mode==='free') html+=row(word('Hostile patrol','敌方巡逻机'),check('enemies',cfg.enemies,'cfg'));
    if(cfg.mode==='dogfight'&&!cfg.mission||cfg.mode==='free'&&cfg.enemies){
      html+=row(word('Enemy aircraft','敌机数量'),pick('count',String(cfg.count),Array.from({length:8},(_,i)=>[String(i+1),String(i+1)]),'cfg'));
    }
    html+=row(word('Seed (optional)','种子（可选）'),'<input type="number" min="0" max="4294967295" placeholder="Auto" data-cfg="seed" value="'+esc(cfg.seed)+'">');
    const mission=cfg.mode==='dogfight'&&missions.find(m=>m.id===cfg.mission);
    if(mission) html+='<p class="route-copy">'+esc(pair(mission.brief))+'</p>';
    return html;
  }
  function setup(){
    return '<div class="picker"><div class="modes" aria-label="'+word('Game mode','游戏模式')+'">'+MODES.map(mode=>
      '<button type="button" class="mode" data-mode="'+mode+'" aria-pressed="'+(cfg.mode===mode)+'"><strong>'+esc(modeTitle(mode))+
      '</strong><span>'+esc(word(desc[mode][2],desc[mode][3]))+'</span></button>').join('')+
      '</div><div class="options-well">'+optionsList()+'</div></div>'+
      nav([button('settings',word('Settings','设置')),button('launch',word('Launch sortie','起飞'),'solid')]);
  }
  function settings(){
    const tabs=[['flight','Flight','飞行'],['graphics','Graphics','画质'],['audio','Audio','音频'],['controls','Controls','操控']];
    let html='<div class="tabs" role="tablist">'+tabs.map(([id,en,zh])=>
      '<button class="tab-button" type="button" role="tab" aria-selected="'+(tab===id)+'" data-tab="'+id+'">'+word(en,zh)+'</button>').join('')+'</div>';
    if(tab==='flight'){
      html+='<div class="options-well">'+row(word('Language','语言'),pick('language',options.language,[['en','English'],['zh','简体中文']]))+
        row(word('Flight model','飞行模型'),pick('flight',options.flight,[['arcade',word('Arcade','街机')],['advanced',word('Advanced','进阶')]]))+
        row(word('Advanced terrain assist','进阶地形保护'),check('protect',options.protect))+
        row(word('Touch and free-look sensitivity','触屏与自由观察灵敏度'),range('sensitivity',options.sensitivity,.4,1.8,.05))+
        row(word('Invert touch and free-look pitch','反转触屏与自由观察俯仰'),check('inverted',options.inverted))+
        row(word('Fuel in Free Flight','自由飞行燃油限制'),check('fuel',options.fuel))+'</div>';
    }else if(tab==='graphics'){
      const qualityChoices=[['auto',word('Auto','自动')],...[
        ['low',word('Low','低')],['medium',word('Medium','中')],
        ['high',word('High','高清')],['fullhd',word('Full HD','全高清')]
      ].map(([id,title])=>[id,title+' · '+QUALITY[id]+'p'])];
      html+='<div class="options-well">'+row(word('Render quality','渲染质量'),pick('quality',options.quality,qualityChoices))+
        row(word('Time of day','时段'),pick('day',options.day,[['sunset',word('Golden hour','黄昏')],['cycle',word('Dynamic cycle','动态循环')],['dawn',word('Dawn','清晨')],['noon',word('Noon','正午')],['night',word('Night','夜晚')]]))+
        row(word('Weather','天气'),pick('weather',options.weather,[['clear',word('Clear','晴朗')],['cycle',word('Dynamic','动态')],['fog',word('Fog','雾')],['rain',word('Rain','雨')],['storm',word('Storm','雷暴')]]))+
        row(word('Developer metrics','开发指标'),check('debug',options.debug))+'</div>';
    }else if(tab==='audio'){
      html+='<div class="options-well">'+row(word('Mute','静音'),check('muted',options.muted))+
        row(word('Master','总音量'),range('master',options.master,0,1,.05))+
        row(word('Engine and wind','引擎和风噪'),range('engine',options.engine,0,1,.05))+
        row(word('Combat and cues','战斗及提示'),range('combat',options.combat,0,1,.05))+'</div>';
    }else{
      html+='<p class="modal-copy">'+word('Select a binding, then press a keyboard key or a mouse button. Press Escape to cancel.','选择一项后，按键盘键或鼠标按键，支持鼠标侧键。按 Escape 取消。')+'</p><div class="key-grid">'+
        Object.entries(fields).map(([id,label])=>'<label>'+esc(pair(label))+'<button class="bind-key" data-bind="'+id+'" type="button">'+esc(formatKey(options.keys[id]))+'</button></label>').join('')+'</div>';
    }
    return html+nav([finishButton(),...(tab==='controls'?[button('resetkeys',word('Restore defaults','恢复默认'))]:[])]);
  }
  function personal(){
    const accuracy=stats.shots?Math.round(stats.hits/stats.shots*100):0;
    return '<div class="stats-grid">'+[
      [word('Sorties','出动次数'),stats.sorties],[word('Flight time','总飞行时间'),formatTime(stats.seconds)],
      [word('Distance','总飞行距离'),stats.distance.toFixed(1)+' km'],[word('Kills','击毁敌机'),stats.kills],
      [word('Accuracy','武器命中率'),accuracy+'%'],[word('Missions','任务完成'),stats.missions],
      [word('Survival score','生存最高分'),stats.score],[word('Longest survival','最长生存'),formatTime(stats.survival)],
      [word('Best mission rating','最佳任务评分'),stats.rating],[word('Victories','获胜次数'),stats.wins]
    ].map(([k,v])=>stat(k,v)).join('')+'</div>'+nav([finishButton(),button('achievements',word('Achievements','成就'))]);
  }
  function results(){
    const r=game.run;
    return '<p class="modal-copy">'+esc(pair(r.finish.reason))+'</p><div class="stats-grid">'+
      [[word('Flight time','飞行时间'),formatTime(r.time)],[word('Kills','击毁数'),r.kills],
       [word('Score','分数'),Math.floor(r.score)],[word('Accuracy','命中率'),(r.shots?Math.round(r.hits/r.shots*100):0)+'%'],
       ...(r.rating?[[word('Mission rating','任务评分'),r.rating]]:[]),
       ...(r.config.mode==='survival'?[[word('Waves','波次'),r.wave],[word('Best survival score','生存最高分'),stats.score]]:[])].map(([k,v])=>stat(k,v)).join('')+
      '</div>'+nav([button('menu',word('Main menu','返回主菜单')),button('restart',word('Fly again','再飞一局'),'solid')]);
  }
  function contents(page){
    if(page==='setup') return [word('Choose a sortie','选择飞行模式'),setup()];
    if(page==='settings') return [word('Settings','设置'),settings()];
    if(page==='stats') return [word('Service record','个人战绩'),personal()];
    if(page==='result') return [game.run.finish.won?word(game.run.config.mode==='training'?'Training complete':'Victory',game.run.config.mode==='training'?'训练完成':'胜利'):word('Sortie ended','对局失败'),results()];
    if(page==='achievements') return [word('Achievements','成就'),Object.entries(ACHIEVEMENTS).map(([k,name])=>
      '<div class="trophy"><strong>'+esc(pair(name))+'</strong><span class="'+(stats.achievements.includes(k)?'earned':'')+'">'+
      (stats.achievements.includes(k)?word('Earned','已解锁'):word('Locked','未解锁'))+'</span></div>').join('')+nav([finishButton()])];
    if(page==='controls') return [word('Flight controls','操作说明'),
      '<p class="modal-copy">'+word('Use the flight keys below to steer. Hold Free look and move your mouse to look around. Press Escape to pause and release the flight pointer. On touch screens, drag to steer and use the on-screen combat buttons.','用下方的飞行键控制飞机。按住自由观察键并移动鼠标可调整视角。按 Esc 暂停并释放鼠标。触屏设备可拖动转向，并用屏幕按钮操作武器。')+'</p>'+
      '<div class="key-grid">'+Object.entries(fields).map(([id,title])=>'<label>'+esc(pair(title))+'<kbd>'+esc(formatKey(options.keys[id]))+'</kbd></label>').join('')+'</div>'+nav([finishButton()])];
    if(page==='map') return [word('Tactical map','战术地图'),'<div class="map-layout"><canvas id="tactical-map" width="386" height="310"></canvas><div class="map-legend">'+
      [['#fff2d3','Player','玩家'],['#fa8c72','Hostile','敌机'],['#8ed7df','Friendly','友机'],['#ffe494','Objective','目标'],['#edc07c','Airfield','机场']].map(([color,en,zh])=>
        '<span><i style="color:'+color+'"></i>'+word(en,zh)+'</span>').join('')+'</div></div>'+nav([finishButton(),button('resume',word('Resume flight','继续飞行'),'solid')])];
    return [word('Flight paused','飞行已暂停'),'<div class="stats-grid">'+stat(word('Flight time','飞行时间'),formatTime(game.run.time))+
      stat(word('Mode','模式'),modeTitle(game.run.config.mode))+'</div>'+
      nav([button('map',word('Tactical map','战术地图')),button('settings',word('Settings','设置')),button('restart',word('Restart','重新开始')),button('menu',word('Main menu','主菜单'))])+
      nav([button('controls',word('Controls','操作说明')),button('resume',word('Resume flight','继续飞行'),'solid')])];
  }
  const history=[];
  function drawDialog(focus){
    const el=dialog(),[title,body]=contents(view);
    el.classList.toggle('narrow',!['setup','settings','map','controls'].includes(view));
    el.innerHTML='<header class="dialog-head"><div><small>PATROL 2.0</small><h2 id="dialog-title">'+esc(title)+'</h2></div>'+
      (view==='result'?'':'<button type="button" class="close" aria-label="'+word('Close','关闭')+'" data-cmd="back">×</button>')+'</header><div class="dialog-body">'+body+'</div>';
    if(view==='map') game.renderRadar($('#tactical-map'),true);
    const node=focus&&el.querySelector(focus);
    if(node) node.focus({preventScroll:true});
  }
  function open(page){
    if(view && view!==page && page!=='result' && page!=='pause') history.push(view);
    if(page==='result'||page==='pause') history.length=0;
    view=page;rebinding='';
    drawDialog();
    if(!dialog().open) dialog().showModal();
    const first=dialog().querySelector(view==='setup'?'[aria-pressed=true]':view==='pause'?'[data-cmd=resume]':'button');
    first?.focus({preventScroll:true});
  }
  function close(){
    rebinding='';history.length=0;view='';
    if(dialog().open) dialog().close();
  }
  function back(gesture){
    if(rebinding){rebinding='';drawDialog();return;}
    if(view==='result') return;
    const parent=history.pop();
    if(parent){view=parent;drawDialog();dialog().querySelector('button')?.focus();return;}
    if(game.phase==='paused'){
      if(view==='pause') game.togglePause(gesture);
      else open('pause');
    }else close();
  }
  function rebind(e,code){
    if(!rebinding) return false;
    e.preventDefault();e.stopPropagation();
    if(!code||code==='Unidentified'||e.repeat) return true;
    const action=rebinding;
    rebinding='';
    if(code!=='Escape'){
      changeBinding(options.keys,action,code);store.set('options',options);refresh();
    }
    drawDialog('[data-bind="'+action+'"]');
    return true;
  }
  function soundLabel(){
    $('#soundLabel').textContent=options.muted?word('SOUND OFF','声音关闭'):word('SOUND ON','声音开启');
    $('#sound').setAttribute('aria-pressed',String(!options.muted));
  }
  function refresh(){
    document.documentElement.lang=options.language==='zh'?'zh-CN':'en';
    document.body.dataset.lang=options.language;
    soundLabel();
    if(ready) $('#launchLabel').textContent=word('START FLIGHT','开始飞行');
    $('#sortie-load').hidden=game.phase!=='loading';
    $('#sortie-load').textContent=word('PREPARING FLIGHT','正在准备飞行');
    $('#combat-layer').hidden=!game.run;
    $('#brief-nav').hidden=game.phase!=='menu';
    const captions=[['Overhead','俯视'],['Chase','追尾'],['Cockpit','驾驶舱']];
    all('button[data-camera]').forEach((b,i)=>{b.textContent=pair(captions[i]);});
    all('#touch [data-action]').forEach(b=>{
      const names={roll:['ROLL','滚转'],boost:['BOOST','加力'],target:['LOCK','锁定'],fire:['FIRE','发射'],cannon:['GUN','机炮']};
      b.textContent=pair(names[b.dataset.action]);
    });
    $('#brief-nav').innerHTML=button('controls',word('CONTROLS','操作'),'subtle')+button('stats',word('RECORD','战绩'),'subtle')+button('settings',word('SETTINGS','设置'),'subtle');
    for(const hint of all('.keys [data-control]')){
      const action=hint.dataset.control,flight=action==='flight';
      const actions=flight?['up','left','down','right']:[action];
      hint.querySelector('kbd').textContent=actions.map(key=>formatKey(options.keys[key]).toUpperCase()).join(' ');
      hint.querySelector('i').textContent=flight?word('Fly','飞行'):pair(fields[action]);
    }
    $('.brand small').textContent=word('LAKE DISTRICT','湖区');
    $('.eyebrow').textContent=word('Arcade flight  /  2.0','街机飞行  /  2.0');
    $('.launch h2').textContent=word('GOLDEN HOUR','黄金时刻');
    $('.launch .desc').textContent=word('Fly the lakes. Train, intercept, or survive the next wave.','飞越秋日湖区。训练、拦截，或在来袭的战机中生存。');
    $('.rack label').textContent=word('MISSILES','导弹');
    $('[data-cmd=flightpause]').textContent=word('Pause','暂停');
    $('[data-cmd=flightmap]').textContent=word('Map','地图');
    $('#compact-avionics').textContent=compact?word('RADAR','雷达'):word('ENGINE','引擎');
    const instruments=[['HULL','机体'],['GUN','机炮'],['MSL','导弹'],['FUEL','燃油'],['KILLS','击毁'],['THROTTLE','油门']];
    all('.instrument-grid > span').forEach((span,i)=>{span.textContent=pair(instruments[i]);});
    $('#radar-module figcaption span').textContent=word('RADAR','雷达');
  }
  function changeOpt(e){
    const field=e.target,name=field.dataset.opt;
    if(!name) return;
    const value=field.type==='checkbox'?field.checked:field.type==='range'?Number(field.value):field.value;
    if(name==='muted'){
      if(value!==options.muted) toggleSound();
    }else{
      options[name]=value;
      if(field.type==='range'&&field.nextElementSibling) field.nextElementSibling.textContent=Math.round(value*100)+'%';
    }
    store.set('options',options);
    if(name==='language'){refresh();drawDialog('[data-opt=language]');}
    if(name==='quality') game.adjustQuality(0);
    game.refreshAudio();
  }
  function update(dt){
    const r=game.run;
    if(!r) return;
    radarTick+=dt;uiTick+=dt;
    const layer=$('#combat-layer');
    layer.dataset.camera=modeNames[cameraMode];layer.classList.toggle('damaged',ship.hp<50);
    if(uiTick>=.08){
      uiTick=0;
      const hp=Math.ceil(ship.hp), a=r.target;
      $('#health-num').textContent=hp+'%';$('#health-bar').style.transform='scaleX('+hp/100+')';
      $('#ammo-num').textContent=Math.floor(r.ammo);$('#reserve-num').textContent=Math.floor(r.reserve);
      $('#fuel-num').textContent=r.hasFuel?Math.floor(ship.fuel)+'%':'∞';
      $('#kills-num').textContent=r.kills;$('#throttle-num').textContent=Math.round(ship.throttle*100)+'%';
      const title=$('#target-title'), tBox=$('#air-target');tBox.hidden=!a?.alive;
      if(a?.alive){
        title.textContent=a.title;
        $('#target-range').textContent=Math.round(length(sub(a.p,ship.p))*2.44)+' M · '+(r.lockConfirmed?word('LOCKED','已锁定'):Math.floor(r.lock*100)+'%');
        $('#lock-bar').style.transform='scaleX('+r.lock+')';tBox.dataset.locked=String(r.lockConfirmed);
      }
      const pilotNote=r.note?.time>0?r.note:null;
      const warning=pilotNote?pair(pilotNote.label):ship.low?word('PULL UP','请拉起'):ship.hp<25?word('ENGINE DAMAGE','引擎严重受损'):
        ship.hp<50?word('AIRFRAME DAMAGE','机身受损'):r.hasFuel&&ship.fuel<20?word('LOW FUEL','燃油过低'):r.refuelling?word('RESUPPLY','补给中'):'';
      const note=$('#combat-note');note.hidden=!warning;note.textContent=warning;note.dataset.tone=pilotNote?.style||(r.refuelling?'team':'danger');
      const mission=$('#mission-info');
      mission.hidden=r.config.mode==='free'&&!r.currentMission;
      $('#objective-name').textContent=r.currentMission?pair(r.currentMission.data.title):r.config.mode==='training'?word('TRAINING ','训练 ')+Math.min(r.training+1,6)+'/6':
        r.config.mode==='survival'?word('WAVE ','波次 ')+r.wave+'  /  '+formatTime(r.aliveTime):word('DOGFIGHT','空中对战');
      $('#objective-value').textContent=r.currentMission?.readout||(
        r.config.mode==='training'&&TRAINING[r.training]?pair(TRAINING[r.training]):
        r.nextWave?word('Next wave in ','下一波还有 ')+Math.ceil(Math.max(0,r.nextWave-r.time))+'s':
          game.enemies().length+word(' hostile aircraft',' 架敌机'));
      $('#flight-debug').hidden=!options.debug;
      if(options.debug) $('#flight-debug').textContent=Math.round(frameRate)+' FPS / '+(1000/frameRate).toFixed(1)+' ms\n'+
        world.width+' × '+world.height+'  ·  '+drawCalls+' draws\n'+game.screenCount()+' visible  ·  '+game.enemies().length+' foes\n'+
        particles.length+' particles  ·  '+missiles.length+' missiles\n'+formatTime(r.time)+'  ·  seed '+r.seed;
    }
    const radar=$('#radar-module');
    radar.hidden=!options.radar;
    $('#contact-scope').hidden=compact&&cameraMode===2&&window.innerWidth<=530;
    $('#engine-scope').hidden=!(compact&&cameraMode===2&&window.innerWidth<=530);
    if(!radar.hidden && radarTick>=.066){
      radarTick=0;
      game.renderRadar($('#contact-scope'));
      $('#engine-scope').textContent=word('POWER ','功率 ')+Math.round(ship.speed/76*100)+'%\n'+word('FUEL ','燃油 ')+Math.floor(ship.fuel)+'%\n'+word('GEAR ','起落架 ')+(ship.gearDown?word('DOWN','放下'):word('UP','收起'));
    }
  }
  function bind(){
    skybox.insertAdjacentHTML('beforeend','<div id="sortie-load" hidden></div><div id="combat-layer" hidden>'+
      '<div id="sortie-tools"><button type="button" data-cmd="flightmap">Map</button><button type="button" data-cmd="flightpause">Pause</button></div>'+
      '<button type="button" id="compact-avionics" data-cmd="avionics">ENGINE</button>'+
      '<section id="combat-instruments"><div class="instrument-grid">'+
      '<span>HULL</span><strong id="health-num">100%</strong><div class="health-track"><i id="health-bar"></i></div>'+
      '<span>GUN</span><strong id="ammo-num">260</strong><span>MSL</span><strong id="reserve-num">16</strong>'+
      '<span>FUEL</span><strong id="fuel-num">100%</strong><span>KILLS</span><strong id="kills-num">0</strong>'+
      '<span class="small-hide">THROTTLE</span><strong class="small-hide" id="throttle-num">50%</strong>'+
      '</div></section><section id="mission-info"><strong id="objective-name"></strong><span id="objective-value"></span></section>'+
      '<section id="air-target" hidden><strong id="target-title"></strong><span id="target-range"></span><div class="lock-track"><i id="lock-bar"></i></div></section>'+
      '<div id="combat-note" hidden></div><pre id="flight-debug" hidden></pre>'+
      '<figure id="radar-module"><canvas id="contact-scope" width="117" height="108" aria-label="Combat radar"></canvas><pre id="engine-scope" hidden></pre><figcaption><span>RADAR</span><span>0.8 KM</span></figcaption></figure></div>');
    $('.tools').insertAdjacentHTML('afterbegin','<nav id="brief-nav" aria-label="Game menu"></nav>');
    document.body.insertAdjacentHTML('beforeend','<dialog id="patrol-dialog" aria-labelledby="dialog-title"></dialog>');
    dialog().addEventListener('cancel',e=>{e.preventDefault();back(e);});
    document.addEventListener('input',e=>{if(e.target.type==='range') changeOpt(e);});
    document.addEventListener('change',e=>{
      const name=e.target.dataset.cfg;
      if(name){
        cfg[name]=e.target.type==='checkbox'?e.target.checked:e.target.value;
        if(name==='enemies'||name==='mission') drawDialog('[data-cfg="'+name+'"]');
      }
      if(e.target.type!=='range') changeOpt(e);
    });
    document.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b) return;
      if(b.dataset.mode){cfg.mode=b.dataset.mode;drawDialog('[data-mode="'+cfg.mode+'"]');return;}
      if(b.dataset.tab){tab=b.dataset.tab;drawDialog('[data-tab="'+tab+'"]');return;}
      if(b.dataset.bind){
        rebinding=b.dataset.bind;
        all('.bind-key').forEach(n=>{n.classList.toggle('listening',n===b);n.textContent=n===b?word('Press key or button','按键盘或鼠标键'):formatKey(options.keys[n.dataset.bind]);});
        return;
      }
      const action=b.dataset.cmd;
      if(!action) return;
      game.playCue('select');
      if(['settings','controls','stats','achievements','map'].includes(action)){open(action);return;}
      if(action==='back') back(e);
      if(action==='launch') game.startRound({...cfg,mission:cfg.mode==='dogfight'?cfg.mission:''},e);
      if(action==='menu') game.menu();
      if(action==='restart') game.restart(e);
      if(action==='resume'||action==='flightpause') game.togglePause(e);
      if(action==='flightmap'){game.togglePause();open('map');}
      if(action==='resetkeys'){options.keys={...DEFAULT_KEYS};store.set('options',options);refresh();drawDialog();}
      if(action==='avionics'){compact=!compact;refresh();}
    });
    refresh();
  }
  return Object.assign(api,{bind,open,close,refresh,update,rebind,ready:refresh});
})();
