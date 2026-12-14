'use strict';
const ui=(()=>{
  const desc={
    free:['Free Flight','自由飞行','Explore the lake district and practice with your weapons.','自由探索湖区并练习使用武器。'],
    training:['Training','飞行训练','Learn the controls and take down a training drone.','学习操控并击毁训练靶机。'],
    campaign:['Campaign','闯关模式','Complete successive objectives and earn up to three stars.','依次完成关卡目标并挑战三星。'],
    dogfight:['Dogfight','空中对战','Engage a hostile flight or fly a mission.','与敌机空战或执行指定任务。'],
    survival:['Survival','生存夺宝','Collect salvage, choose field upgrades and extract with your cargo.','搜集战利品、组合局内强化，并带着货物撤离。']
  };
  const fields={
    camera:['Camera','切换视角'],launch:['Missile','发射导弹'],cannon:['Cannon','机炮'],target:['Target','选择目标'],
    roll:['Roll','滚转'],boost:['Boost','加力'],powerUp:['Throttle up','增加油门'],powerDown:['Throttle down','减少油门'],
    radar:['Radar','切换雷达'],map:['Tactical map','战术地图'],look:['Free look','自由观察'],gear:['Landing gear','起落架'],
    left:['Left','向左'],right:['Right','向右'],up:['Climb','爬升'],down:['Dive','俯冲'],pause:['Pause','暂停'],photo:['Photo HUD toggle','隐藏／显示 HUD'],
    skill:['Aircraft skill','战机技能'],repair:['Use repair kit','使用维修组件'],upgrade1:['First field upgrade','选择强化一'],
    upgrade2:['Second field upgrade','选择强化二'],upgrade3:['Third field upgrade','选择强化三'],craft:['Warehouse / academy craft','生存仓库／学院合成'],discard:['Star seeker / academy discard','生存追踪弹／学院丢弃'],
    extract:['Hold to extract','长按撤离']
  };
  const word=(en,zh)=>textFor(en,zh);
  const pair=a=>word(a[0],a[1]);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let view='',tab='flight',rebinding='',radarTick=0,uiTick=0,compact=false,lessonIndex=0,shownLesson=-1,chapterIndex=0,levelIndex=1;
  const cfg={mode:'free',region:'lake',count:3,mission:'',enemies:false,seed:'',altitude:'',day:'',weather:'',infinite:false,
    invulnerable:false,protection:true,fuel:options.fuel,drones:false};
  const prep={insured:true,ammo:140,missiles:4,repairs:1};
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
    const missions=globalThis.patrolMissions?.list||[];
    let html='<h3>'+word('Flight plan','飞行计划')+'</h3>';
    if(cfg.mode==='dogfight') html+=row(word('Assignment','任务'),pick('mission',cfg.mission,[['',word('Skirmish','遭遇战')],...missions.map(m=>[m.id,pair(m.title)])],'cfg'));
    if(cfg.mode==='free'){
      const stock=account.inventory?.hangar;
      html+=row(word('Map','地图'),pick('region',cfg.region,[['lake',word('Lake District','秋日湖区')],['fjord',word('High Fjords','峡湾群峰')],['isles',word('Island Chain','千岛湾')]],'cfg'));
      if(stock) html+=row(word('Aircraft','战机'),pick('plane',cfg.plane||stock.active,Object.keys(stock.aircraft).map(id=>{
        const spec=patrolCatalog.aircraft[id];return [id,word(spec.name,spec.zh)];
      }),'cfg'));
      html+=row(word('Hostile patrol','敌方巡逻机'),check('enemies',cfg.enemies,'cfg'))+
      row(word('Start altitude (ft)','初始高度（英尺）'),'<input type="number" min="120" max="1776" data-cfg="altitude" value="'+esc(cfg.altitude)+'">')+
      row(word('Time of day','时段'),pick('day',cfg.day,[['',word('Current setting','跟随设置')],['dawn',word('Dawn','清晨')],['noon',word('Noon','正午')],['sunset',word('Golden hour','黄昏')],['night',word('Night','夜晚')]],'cfg'))+
      row(word('Weather','天气'),pick('weather',cfg.weather,[['',word('Current setting','跟随设置')],['clear',word('Clear','晴朗')],['fog',word('Fog','雾')],['rain',word('Rain','雨')],['storm',word('Storm','雷暴')]],'cfg'))+
      [['infinite','Unlimited ammunition','无限弹药'],['invulnerable','Invulnerable','无敌'],['protection','Terrain protection','地形保护'],
        ['fuel','Fuel limits','燃油限制'],['drones','Training drone','训练靶机']].map(([key,en,zh])=>row(word(en,zh),check(key,cfg[key],'cfg'))).join('');
    }
    if(cfg.mode==='dogfight'&&!cfg.mission||cfg.mode==='free'&&cfg.enemies){
      html+=row(word('Enemy aircraft','敌机数量'),pick('count',String(cfg.count),Array.from({length:8},(_,i)=>[String(i+1),String(i+1)]),'cfg'));
    }
    if(['free','dogfight'].includes(cfg.mode)) html+=row(word('Seed (optional)','种子（可选）'),'<input type="number" min="0" max="4294967295" placeholder="Auto" data-cfg="seed" value="'+esc(cfg.seed)+'">');
    const mission=cfg.mode==='dogfight'&&missions.find(m=>m.id===cfg.mission);
    if(mission) html+='<p class="route-copy">'+esc(pair(mission.brief))+'</p>';
    if(cfg.mode==='training') html+='<p class="modal-copy">'+word('Choose a lesson to practice or watch a flight demonstration.','挑选单项练习、观看飞行演示，或继续上次课程。')+'</p>';
    if(cfg.mode==='survival') html+='<p class="modal-copy">'+word('Fly through purple supplies and escape at a green gate. Free training gear is available.','飞近紫色标记收集物资，在绿色门内撤离。建议先用免费新手配置。')+'</p>';
    if(cfg.mode==='campaign') html+='<p class="modal-copy">'+word('Objectives set the difficulty. Earn a star to unlock the next level.','难度由关卡决定。获得一星即可解锁下一关。')+'</p>';
    return html;
  }
  function setup(){
    return '<div class="picker"><div class="modes" aria-label="'+word('Game mode','游戏模式')+'">'+MODES.map(mode=>
      '<button type="button" class="mode" data-mode="'+mode+'" aria-pressed="'+(cfg.mode===mode)+'"><strong>'+esc(modeTitle(mode))+
      '</strong><span>'+esc(word(desc[mode][2],desc[mode][3]))+'</span></button>').join('')+
      '</div><div class="options-well">'+optionsList()+'</div></div>'+
      nav([button('settings',word('Settings','设置')),cfg.mode==='training'?button('lessons',word('Choose lesson','选择训练'),'solid'):
        cfg.mode==='campaign'?button('campaign',word('Choose level','选择关卡'),'solid'):
        cfg.mode==='survival'?button('survival-prep',word('Prepare expedition','准备夺宝'),'solid'):button('launch',word('Launch sortie','起飞'),'solid')]);
  }
  function survivalPrep(){
    const active=account.expedition?.active;
    const stock=account.inventory?.hangar;
    const profile=stock&&!prep.insured?loadout.snapshot(stock):loadout.starter;
    const shipName=patrolCatalog.aircraft[profile.aircraft];
    const attributes=loadout.combat(profile);
    const counts=stock?.items||{};
    const cost=(key,id)=>Math.min(prep[key],counts[id]||0)*patrolCatalog.items[id].price/patrolCatalog.items[id].pack;
    const risk=prep.insured?0:profile.fitted.reduce((sum,id)=>sum+patrolCatalog.items[id].price,0)+Math.ceil(cost('ammo','cannon')+cost('missiles','missile')+cost('repairs','repairkit'));
    const amount=(key,inventoryKey,cap,label)=>row(label,itemArt.icon(inventoryKey)+'<input type="number" data-prep="'+key+'" min="0" max="'+
      Math.min(cap,counts[inventoryKey]||0)+'" value="'+Math.min(prep[key],counts[inventoryKey]||0)+'"> <small>'+word('Have ','库存 ')+(counts[inventoryKey]||0)+'</small>');
    return '<p class="modal-copy">'+word('Fly near salvage to collect it. A green extraction gate opens once you collect cargo. Hold the extraction key inside EXIT for 2.5 s. Stay alive; damage won’t reset the bar. Gates last 44 s and reopen after 15 s. After your first settlement, a kill is required to earn new loot and coins.','飞近战利品即可拾取。带上货物后绿色撤离区会开启。在 EXIT 内长按撤离键 2.5 秒，受伤不中断，离开或松手将重置。每个窗口持续 44 秒，关闭 15 秒后刷新。首局结算后，零击毁出击不再获得新物资和货币。')+'</p>'+
      '<div class="stats-grid">'+stat(word('Aircraft','战机'),word(shipName.name,shipName.zh))+stat(word('Hull','机体'),attributes.hp)+
      stat(word('Cannon damage','机炮伤害'),(attributes.gunDamage*WEAPONS.cannon.damage).toFixed(1))+stat(word('Cargo capacity','货舱容量'),survival.rules.cargo)+stat(word('Power','战力'),loadout.power(attributes))+stat(word('Risk value · coins','风险估值 · 金币'),risk)+'</div>'+
      (active?'<p class="account-status">'+word('An expedition is still open. Abandoning it forfeits the reserved supplies.','有一局生存任务尚未结算。放弃会损失已带入的物资。')+'</p>':
        stock?'<div class="options-well">'+row(word('Free training loadout','免费新手配置'),'<input type="checkbox" data-prep="insured"'+(prep.insured?' checked':'')+'>')+
        (prep.insured?'<p class="route-copy">'+word('Sparrow, 140 cannon rounds, four missiles and one repair kit. Your warehouse is untouched. First contact at 29 s.','雀鹰、140 发机炮弹、4 枚导弹和 1 个维修组件，不消耗仓库库存。首批敌机在第 29 秒到达。')+'</p>':
        amount('ammo','cannon',140,word('Cannon rounds','机炮弹'))+amount('missiles','missile',6,word('Missiles','导弹'))+amount('repairs','repairkit',3,word('Repair kits','维修组件'))+
        '<p class="route-copy">'+esc(profile.fitted.map(survival.lootName).join(' / '))+' · '+word('A failed or abandoned expedition loses the carried equipment and ammunition. On defeat, the safety pocket retains up to two parts.','失败或中断会损失携带装备与弹药。战斗失败时安全槽最多保留两个零件。')+'</p>')+'</div>':'')+
      '<p class="route-copy">'+esc(formatKey(options.keys.craft))+word(' · Pause for storage and supplies. ',' · 暂停整理仓库和购买补给。')+
        esc(formatKey(options.keys.target))+' → '+esc(formatKey(options.keys.discard))+word(' · Star seeker (3 at start, no waiting). ',' · 追踪弹（初始 3 枚，范围内无遮挡即命中）。')+
        esc(formatKey(options.keys.extract))+word(' · Hold at EXIT for 2.5 s.',' · 在 EXIT 内长按 2.5 秒。')+'</p>'+
      flightDeck.legend(esc)+(account.survivalMessage?'<p class="account-status">'+esc(account.survivalMessage)+'</p>':'')+nav([finishButton(),active?
        button('survival-abandon',word('Abandon active flight','放弃未结算任务')):button('survival-launch',word('Enter region','进入区域'),'solid')]);
  }
  function campaignMap(){
    const records=account.online?(account.campaign?.stars||{}):campaign.personal();
    const level=campaign.level(levelIndex),available=campaign.unlocked(levelIndex,records);
    const recommended=480+Math.floor((levelIndex-1)/5)*43;
    const power=loadout.power(loadout.combat(loadout.snapshot(account.inventory?.hangar)));
    const onBoard=campaign.scenarios.slice(chapterIndex*5,chapterIndex*5+5);
    return '<div class="tabs" aria-label="'+word('Chapters','章节')+'">'+campaign.chapters.map((name,i)=>
      '<button type="button" class="tab-button" aria-selected="'+(chapterIndex===i)+'" data-chapter="'+i+'">'+esc(pair(name))+'</button>').join('')+'</div>'+
      '<div class="picker"><div class="modes">'+onBoard.map(item=>'<button type="button" class="mode" data-level="'+item.id+'" aria-pressed="'+(item.id===levelIndex)+'"><strong>'+String(item.id).padStart(2,'0')+' · '+esc(pair(item.title))+
      '</strong><span>'+ (campaign.unlocked(item.id,records)?'★'.repeat(records[item.id]||0)+'☆'.repeat(3-(records[item.id]||0)):word('Locked','未解锁'))+'</span></button>').join('')+'</div>'+
      '<div class="options-well"><h3>'+esc(pair(level.title))+'</h3><p class="modal-copy">'+esc(word(level.objective,level.brief))+'</p>'+
      '<p class="route-copy">'+word('Power / suggested ','当前 / 推荐战力 ')+power+' / '+recommended+'</p><ol class="star-goals"><li>'+word('Complete the main objective','完成主要目标')+'</li><li>'+word('Finish within ','在 ')+level.par+word(' seconds',' 秒内完成')+'</li><li>'+word('Keep at least ','剩余机体至少 ')+level.hull+'%</li></ol>'+
      '<p class="route-copy">'+(available?word('Time limit ','时限 ')+formatTime(level.limit):word('Complete level ','请先完成第 ')+(levelIndex-1)+word(' to unlock',' 关'))+'</p></div></div>'+
      (account.campaignMessage?'<p class="account-status">'+esc(account.campaignMessage)+'</p>':'')+nav([finishButton(),
        available?button('level-launch',word('Start level','开始关卡'),'solid'):'']);
  }
  function lessonList(){
    const saved=tutorial.saves(),lesson=tutorial.steps[lessonIndex];
    const welcome=account.profile&&!saved.completed.length?'<p class="route-copy">'+word('Welcome, ','欢迎，')+esc(account.profile.username)+word('! Your Sparrow and starter supplies are in the hangar. Try one lesson, or start the course.','！雀鹰与初始物资已入库。可先练一项，也可以开始完整课程。')+'</p>':'';
    return welcome+'<div class="picker"><div class="modes lesson-list">'+tutorial.steps.map((step,i)=>
      '<button type="button" class="mode" data-lesson="'+i+'" aria-pressed="'+(i===lessonIndex)+'"><strong>'+
      (saved.completed.includes(step.id)?'✓ ':'')+esc(pair(step.title))+'</strong></button>').join('')+'</div><div class="options-well">'+
      '<h3>'+esc(pair(lesson.title))+'</h3><p class="modal-copy">'+esc(pair(lesson.brief))+'</p>'+lessonHints(lesson)+
      '<p class="route-copy">'+saved.completed.length+' / '+tutorial.steps.length+' '+word('completed','已完成')+'</p>'+account.saveIndicator()+nav([
        ...(lesson.demo.length?[button('demonstrate',word('Watch demo','观看演示'))]:[]),button('practice',word('Practice this lesson','单项练习'),'solid')])+
      '</div></div>'+nav([finishButton(),
        ...(saved.completed.length&&saved.next<tutorial.steps.length?[button('course-start',word('Replay from lesson 1','从第 1 课重练'))]:[]),
        button('course',saved.next===tutorial.steps.length?word('Replay course','重练课程'):saved.completed.length?
          word('Continue · Lesson '+(saved.next+1),'继续课程 · 第 '+(saved.next+1)+' 课'):word('Start course','开始课程'),'solid')]);
  }
  const keyHints=actions=>actions.map(action=>'<kbd title="'+esc(pair(fields[action]))+'">'+esc(formatKey(options.keys[action]))+'</kbd>').join(' ');
  function lessonHints(step,state){
    const actions=tutorial.hints(step,state);
    return step.id==='radar'?actions.map(action=>keyHints([action])).join(' → '):keyHints(actions);
  }
  function settings(){
    const tabs=[['flight','Flight','飞行'],['graphics','Graphics','画质'],['hud','Survival HUD','生存界面'],['audio','Audio','音频'],['controls','Controls','操控']];
    if(desktopUpdates.enabled())tabs.push(['updates','Updates','更新']);
    else if(tab==='updates')tab='flight';
    let html='<div class="tabs" role="tablist">'+tabs.map(([id,en,zh])=>
      '<button class="tab-button" type="button" role="tab" aria-selected="'+(tab===id)+'" data-tab="'+id+'">'+word(en,zh)+'</button>').join('')+'</div>';
    if(tab==='updates'){
      html+=desktopUpdates.markup();
    }else if(tab==='flight'){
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
    }else if(tab==='hud'){
      html+=flightDeck.settings({row,range,button});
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
    if(account.goals){
      const t=account.goals.totals,history=account.expedition.recent;
      return '<div class="stats-grid">'+[[word('Verified flights','已验证飞行'),t.flights||0],[word('Flight time','总飞行时间'),formatTime((t.ticks||0)/60)],
        [word('Distance','航程'),((t.meters||0)/1000).toFixed(1)+' km'],[word('Kills','击毁'),t.kills||0],
        [word('Campaign stars','关卡星数'),t.stars||0],[word('Extractions','撤离数'),t.exits||0]].map(([k,v])=>stat(k,v)).join('')+'</div>'+
        '<h3>'+word('Campaign','关卡战绩')+'</h3>'+account.campaign.recent.map(r=>'<p class="route-copy">'+esc(pair(campaign.level(r.level).title))+' · '+('★'.repeat(r.stars)+'☆'.repeat(3-r.stars))+' · '+formatTime(r.ticks/60)+' · +'+r.coins+'</p>').join('')+
        '<h3>'+word('Survival','生存战绩')+'</h3>'+history.map(r=>'<p class="route-copy">'+(r.stars?word('Extracted','已撤离'):r.ticks?word('Defeat','战败'):word('Abandoned or expired','已放弃或过期'))+' · '+formatTime(r.ticks/60)+' · +'+r.coins+'</p>').join('')+
        nav([finishButton(),button('achievements',word('Rewards','成就与任务'))]);
    }
    const accuracy=stats.shots?Math.round(stats.hits/stats.shots*100):0;
    return '<div class="stats-grid">'+[
      [word('Sorties','出动次数'),stats.sorties],[word('Flight time','总飞行时间'),formatTime(stats.seconds)],
      [word('Distance','总飞行距离'),stats.distance.toFixed(1)+' km'],[word('Kills','击毁敌机'),stats.kills],
      [word('Accuracy','武器命中率'),accuracy+'%'],[word('Missions','任务完成'),stats.missions],
      [word('Survival score','生存最高分'),stats.score],[word('Longest survival','最长生存'),formatTime(stats.survival)],
      [word('Best mission rating','最佳任务评分'),stats.rating],[word('Victories','获胜次数'),stats.wins]
    ].map(([k,v])=>stat(k,v)).join('')+'</div>'+ (account.campaign?.recent.length?'<h3>'+word('Verified campaign flights','已验证关卡战绩')+'</h3>'+
      account.campaign.recent.map(r=>'<p class="route-copy">'+esc(pair(campaign.level(r.level).title))+' · '+('★'.repeat(r.stars)+'☆'.repeat(3-r.stars))+
        ' · '+formatTime(r.ticks/60)+' · '+r.kills+word(' kills',' 击毁')+'</p>').join(''):'')+nav([finishButton(),button('achievements',word('Achievements','成就'))]);
  }
  function results(){
    const r=game.run;
    return '<p class="modal-copy">'+esc(pair(r.finish.reason))+'</p><div class="stats-grid">'+
      [[word('Flight time','飞行时间'),formatTime(r.time)],[word('Kills','击毁数'),r.kills],
       [word('Score','分数'),Math.floor(r.score)],[word('Accuracy','命中率'),(r.shots?Math.round(r.hits/r.shots*100):0)+'%'],
       [word('Damage dealt','输出伤害'),Math.round(r.damage)],[word('Damage taken','受到伤害'),Math.round(r.taken)],[word('Rounds fired','弹药消耗'),r.shots],
       ...(r.rating?[[word('Mission rating','任务评分'),r.rating]]:[]),
       ...(r.config.mode==='survival'?[[word('Waves','波次'),r.wave],[word('Best survival score','生存最高分'),stats.score]]:[])].map(([k,v])=>stat(k,v)).join('')+
      '</div>'+(r.campaign?'<p class="modal-copy">'+('★'.repeat(r.finish.stars)+'☆'.repeat(3-r.finish.stars))+' · '+
        (r.finish.won?word('Objective complete','目标完成'):esc(r.campaign.readout))+'</p>':'')+
      (r.campaign&&!r.finish.won?'<p class="route-copy">'+word('Try ','建议 ')+(r.taken>50?word('using armor or shields and break away when hit.','装备装甲板或护盾，受击时及时转向拉开距离。'):word('reviewing the objective and practicing the maneuver in the academy.','重新检查关卡目标，在学院中练习所需操作。'))+'</p>':'')+
      (r.settling?'<p role="status">'+word('Verifying the flight…','正在验证飞行记录…')+'</p>':r.settlementError?'<p role="status" class="account-status">'+esc(r.settlementError)+'</p>':'')+
      (r.settlement?'<div class="stats-grid">'+stat(word('Coins earned','获得金币'),r.settlement.coins)+stat(word('Diamonds earned','获得钻石'),r.settlement.diamonds)+stat(word('Pilot XP earned','飞行员经验'),r.settlement.xp)+'</div>':'')+
      (r.expedition&&!r.practice?'<p class="modal-copy">'+word('Recovered cargo ','带回货物 ')+esc(Object.entries(r.settlement?.cargo||survival.result(r).cargo)
        .map(([id,count])=>survival.lootName(id)+' ×'+count).join(' / ')||word('None','无'))+'</p>':'')+
      (r.settlement&&account.pendingGoals().length?'<p class="reward-unlocked">★ '+word('Rewards ready in the lobby','大厅可领取奖励')+' ×'+account.pendingGoals().length+'</p>':'')+
      (r.practice&&!r.config.demo?account.saveIndicator():'')+
      (r.settling?'':nav([button('menu',word('Main menu','返回主菜单')),
        ...(r.settlementError&&!r.settlement?[button('retry-settlement',word('Retry settlement','重试结算'))]:[]),
        ...(r.campaign?[button('campaign',word('Chapter map','章节地图'))]:[]),
        ...(r.practice?[button('lessons',word('Lessons','训练课程'))]:[]),
        r.config.demo?button('practice',word('Try it yourself','开始练习'),'solid'):button('restart',word('Fly again','再飞一局'),'solid')]));
  }
  function contents(page){
    if(page==='account') return account.contents({word,esc,button,nav,finishButton});
    if(page==='hangar') return hangar.contents({word,esc,button,nav,finishButton});
    if(page==='perspective') return [word('Starting view','起飞视角'),
      '<div class="start-views">'+[word('Overhead','俯视'),word('Chase','追尾'),word('Cockpit','驾驶舱')].map((title,i)=>
        '<button type="button" class="outline" data-start-view="'+i+'">'+title+'</button>').join('')+'</div>'+nav([finishButton()])];
    if(page==='setup') return [word('Choose a sortie','选择飞行模式'),setup()];
    if(page==='lessons') return [word('Flight academy','飞行学院'),lessonList()];
    if(page==='campaign') return [word('Chapter map','章节地图'),campaignMap()];
    if(page==='survival-prep') return [word('Expedition preparation','生存出击准备'),survivalPrep()];
    if(page==='settings') return [word('Settings','设置'),settings()];
    if(page==='stats') return [word('Service record','个人战绩'),personal()];
    if(page==='result') return [game.run.finish.won?word(...game.run.finish.reason):word('Sortie ended','对局失败'),results()];
    if(page==='achievements'&&account.goals) return account.awards({word,esc,nav,finishButton});
    if(page==='achievements') return [word('Achievements','成就'),Object.entries(ACHIEVEMENTS).map(([k,name])=>
      '<div class="trophy"><strong>'+esc(pair(name))+'</strong><span class="'+(stats.achievements.includes(k)?'earned':'')+'">'+
      (stats.achievements.includes(k)?word('Earned','已解锁'):word('Locked','未解锁'))+'</span></div>').join('')+nav([finishButton()])];
    if(page==='controls') return [word('Flight guide','游戏指南'),
      '<p class="modal-copy">'+word('Use the flight keys below to steer. Hold Free look and move your mouse to look around. Press Escape to pause and release the flight pointer. On touch screens, drag to steer and use the on-screen combat buttons.','用下方的飞行键控制飞机。按住自由观察键并移动鼠标可调整视角。按 Esc 暂停并释放鼠标。触屏设备可拖动转向，并用屏幕按钮操作武器。')+'</p>'+
      '<details class="guide-item" open><summary>'+word('Cannon and missiles','机炮和导弹')+'</summary><p>'+word('Bring a target into the firing brackets. Green brackets mean cannon rounds hit while the target stays in range and clear of terrain. For missiles, select a target and wait for its separate lock meter before launching.','让目标进入机炮辅助框。绿框亮起且目标在射程内、未被地形遮挡时，机炮开火可直接命中。导弹需要先选定目标，再等独立的锁定条填满。')+'</p></details>'+
      '<details class="guide-item"><summary>'+word('Instruments and resupply','仪表与补给')+'</summary><p>'+word('Track hull, cannon, missiles and fuel on the left. The radar shows nearby traffic. Fly low over a marked airfield with boost off to repair and resupply in practice modes.','左侧查看机体、机炮、导弹和燃油。雷达显示附近飞机。练习模式中可关闭加力并低空飞越标记机场来维修和补给。')+'</p></details>'+
      '<details class="guide-item"><summary>'+word('Hangar and upgrades','战机与成长')+'</summary><p>'+word('Earn coins and parts from first clears and extra objectives. A perfect score and chapter clears earn diamonds. Plane XP discounts upgrades. Equipping two or four matching modules activates bonuses. Paint is cosmetic.','首次通关、领取成就与任务奖励可得金币和零件。首次三星与完成章节可得钻石。战机经验降低升级金币成本，同系列装备凑齐两件或四件可激活羁绊。涂装只影响外观。')+'</p></details>'+
      '<details class="guide-item"><summary>'+word('Recipe index','合成图鉴')+'</summary><p>'+word('Each hangar recipe consumes two unequipped components, 220 coins and four parts. Select a component in the paused warehouse to see matching recipes and craft at no charge.','机库合成需要两件未装备、未锁定的组件、220 金币和 4 零件。生存局内请暂停打开仓库，选择组件查看配方，消耗两件材料即可免费合成。')+'</p>'+
      flightDeck.guide(account.inventory,esc)+'</details>'+
      '<details class="guide-item"><summary>'+word('Extraction and loss','撤离与损失')+'</summary><p>'+word('Hold the extraction key in the green zone for 2.5 s. Damage is allowed; leaving or releasing resets progress. Expand 10 slots to 18 using run credits. Defeat retains at most two parts. Abandoning a flight loses the reserved gear and supplies. Aircraft and paint are permanent.','在绿色 EXIT 内长按撤离键 2.5 秒，受伤不打断，松开或离开重置。用局内积分可将 10 格扩到 18 格。战败最多保留两个零件。放弃、超时未结算会失去带入的装备和物资。战机与涂装永久保留。')+'</p></details>'+
      '<details class="guide-item"><summary>'+word('Missing rewards?','为什么没有收益？')+'</summary><p>'+word('Offline practice and free flights have no payouts. Campaign bonuses are one-time. After the first survival flight, earn a kill for new loot.','离线练习和自由飞行没有正式收益。关卡首次奖励只发一次。首局生存出击结算后，需要击毁敌机才能带回新物资。')+'</p></details>'+
      '<details class="guide-item"><summary>'+word('Flight modes','游玩模式')+'</summary><p>'+word('Free Flight and Dogfight are practice. Clear one campaign level to open the next. Earn additional stars for speed and remaining hull.','自由飞行和空中对战用于练习。闯关通过一关解锁下一关，满足时间与剩余生命条件可加星。')+'</p></details>'+
      '<div class="key-grid">'+Object.entries(fields).map(([id,title])=>'<label>'+esc(pair(title))+'<kbd>'+esc(formatKey(options.keys[id]))+'</kbd></label>').join('')+'</div>'+nav([finishButton(),button('lessons',word('Flight academy','飞行学院'))])];
    if(page==='warehouse')return warehouse.content({esc,button,nav});
    if(page==='map') return [word('Tactical map','战术地图'),'<div class="map-layout"><canvas id="tactical-map" width="386" height="310"></canvas><div class="map-legend">'+
      [['#fff2d3','Player','玩家'],['#fa8c72','Hostile','敌机'],['#8ed7df','Friendly','友机'],['#ffe494','Objective','目标'],['#edc07c','Airfield','机场']].map(([color,en,zh])=>
        '<span><i style="color:'+color+'"></i>'+word(en,zh)+'</span>').join('')+'</div></div>'+nav([finishButton(),button('resume',word('Resume flight','继续飞行'),'solid')])];
    return [word('Flight paused','飞行已暂停'),'<div class="stats-grid">'+stat(word('Flight time','飞行时间'),formatTime(game.run.time))+
      stat(word('Mode','模式'),modeTitle(game.run.config.mode))+'</div>'+
      (fieldBay.enabled(game.run)&&ship.alive?nav([button('warehouse',word('Warehouse','局内仓库')+' · '+formatKey(options.keys.craft),'solid'),
        button('bay-shop',word('Resupply','补给商店')+' · '+game.run.expedition.credits+word(' CR',' 分'))]):'')+
      (game.run.practice&&!game.run.config.demo?account.saveIndicator():'')+
      nav([button('map',word('Tactical map','战术地图')),button('settings',word('Settings','设置')),button('restart',game.run.practice?word('Restart lesson','重练本课'):word('Restart','重新开始')),button('menu',word('Main menu','主菜单'))])+
      nav([button('controls',word('Controls','操作说明')),button('resume',word('Resume flight','继续飞行'),'solid')])];
  }
  const history=[];
  function drawDialog(focus){
    const el=dialog(),[title,body]=contents(view);
    el.dataset.view=view;
    el.classList.toggle('narrow',!['setup','settings','map','controls','lessons','campaign','hangar','survival-prep','achievements','warehouse'].includes(view));
    el.innerHTML='<header class="dialog-head"><div><small>PATROL 3.0</small><h2 id="dialog-title">'+esc(title)+'</h2></div>'+
      (view==='result'||view==='account'&&account.locked?'':'<button type="button" class="close" aria-label="'+word('Close','关闭')+'" data-cmd="back">×</button>')+'</header><div class="dialog-body">'+body+'</div>';
    if(view==='settings') desktopUpdates.paint();
    if(view==='map') game.renderRadar($('#tactical-map'),true);
    if(view==='hangar') hangar.drawPreview();
    const node=focus&&el.querySelector(focus);
    if(node) node.focus({preventScroll:true});
  }
  function open(page){
    if(desktopUpdates.busy()&&view==='settings'&&page!=='settings') return;
    // A free-flight override is local to this plan, not another sortie or pilot.
    if(page==='warehouse'){
      if(game.phase!=='paused'||!fieldBay.enabled(game.run)||!ship.alive)return;
      warehouse.reset();
    }
    if(page==='setup')cfg.plane=account.inventory?.hangar.active||'';
    if(page==='lessons') lessonIndex=tutorial.saves().next%tutorial.steps.length;
    if(view && view!==page && page!=='result' && page!=='pause') history.push(view);
    if(page==='result'||page==='pause') history.length=0;
    view=page;rebinding='';
    drawDialog();
    if(!dialog().open) dialog().showModal();
    if(page==='lessons') dialog().querySelector('[data-lesson][aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    const first=dialog().querySelector(view==='setup'?'[aria-pressed=true]':view==='pause'?'[data-cmd=resume]':'button');
    first?.focus({preventScroll:true});
  }
  function close(){
    if(desktopUpdates.busy()&&view==='settings') return;
    rebinding='';history.length=0;view='';
    if(dialog().open) dialog().close();
  }
  function back(gesture){
    if(desktopUpdates.busy()&&view==='settings') return;
    if(rebinding){rebinding='';drawDialog();return;}
    if(view==='result') return;
    if(view==='account'&&account.locked) return;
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
    $('#combat-layer').hidden=!game.run||Boolean(game.run.photo&&game.playing);
    skybox.classList.toggle('photo',Boolean(game.run?.photo&&game.playing));
    homeMenu.refresh({button,word,esc});
    desktopUpdates.paintBadge();
    game.refreshAudio();
    const captions=[['Overhead','俯视'],['Chase','追尾'],['Cockpit','驾驶舱']];
    all('button[data-camera]').forEach((b,i)=>{b.textContent=pair(captions[i]);});
    all('#touch [data-action]').forEach(b=>{
      const names={roll:['ROLL','滚转'],boost:['BOOST','加力'],target:['LOCK','锁定'],fire:['FIRE','发射'],cannon:['GUN','机炮']};
      b.textContent=pair(names[b.dataset.action]);
    });

    for(const hint of all('.keys [data-control]')){
      const action=hint.dataset.control,flight=action==='flight';
      const actions=flight?['up','left','down','right']:[action];
      hint.querySelector('kbd').textContent=actions.map(key=>formatKey(options.keys[key]).toUpperCase()).join(' ');
      hint.querySelector('i').textContent=flight?word('Fly','飞行'):pair(fields[action]);
    }
    $('.brand small').textContent=word('LAKE DISTRICT','湖区');
    $('.eyebrow').textContent=word('Arcade flight  /  3.0','街机飞行  /  3.0');
    $('.launch h2').textContent=word('GOLDEN HOUR','黄金时刻');
    $('.launch .desc').textContent=word('Fly the lakes. Train, intercept, or survive the next wave.','飞越秋日湖区。训练、拦截，或在来袭的战机中生存。');
    $('.rack label').textContent=word('MISSILES','导弹');
    $('[data-cmd=flightpause]').textContent=word('Pause','暂停');
    $('[data-cmd=flightmap]').textContent=word('Map','地图');
    $('#compact-avionics').textContent=compact?word('RADAR','雷达'):word('ENGINE','引擎');
    const instruments=[['HULL','机体'],['GUN','机炮'],['MSL','导弹'],['FUEL','燃油'],['KILLS','击毁'],['THROTTLE','油门']];
    all('.instrument-grid > span').forEach((span,i)=>{span.textContent=pair(instruments[i]);});
    flightDeck.sync(game.run);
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
    if(name.startsWith('hud'))flightDeck.scale();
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
      const hp=Math.ceil(ship.hp/ship.maxHp*100), a=r.target;
      $('#health-num').textContent=hp+'%';$('#health-bar').style.transform='scaleX('+hp/100+')';
      $('#ammo-num').textContent=r.config.infinite?'∞':Math.floor(r.ammo);$('#reserve-num').textContent=r.config.infinite?'∞':Math.floor(r.reserve);
      $('#fuel-num').textContent=r.hasFuel?Math.floor(ship.fuel)+'%':'∞';
      $('#kills-num').textContent=r.kills;$('#throttle-num').textContent=Math.round(ship.throttle*100)+'%';
      $('#skill-display').hidden=Boolean(r.practice);
      $('#skill-display').textContent=formatKey(options.keys.skill)+' · '+word(...loadout.skills[r.build.skill])+' '+
        (r.skillUntil>r.time?word('ACTIVE ','生效中 ')+Math.ceil(r.skillUntil-r.time)+'s':r.time>=r.skillReady?word('READY','就绪'):Math.ceil(r.skillReady-r.time)+'s')+(r.repairs?' · '+formatKey(options.keys.repair)+' ×'+r.repairs:'');
      const aim=r.gunTarget?.alive?r.gunTarget:a, title=$('#target-title'), tBox=$('#air-target');tBox.hidden=!aim?.alive;
      if(aim?.alive){
        title.textContent=aim.title+(aim.shield?' ◈'+Math.ceil(aim.shield):'')+' · '+Math.ceil(aim.hp/aim.maxHp*100)+'%';
        $('#target-range').textContent=Math.round(length(sub(aim.p,ship.p))*2.44)+' M';
        $('#target-weapons').textContent=(aim===r.gunTarget&&r.gunReady?word('CANNON LOCK','机炮已锁定'):r.gunReason||word('CANNON · ALIGN','机炮 · 对准目标'))+
          (a?.alive?' / '+word('MSL ','导弹 ')+Math.floor(r.lock*100)+'%':'');
        $('#lock-bar').style.transform='scaleX('+(a?.alive?r.lock:r.gunLock/GUN_ASSIST.acquire)+')';tBox.dataset.locked=String(r.gunReady||r.lockConfirmed);
      }
      const pilotNote=r.note?.time>0?r.note:null;
      const warning=pilotNote?pair(pilotNote.label):ship.low?word('PULL UP','请拉起'):ship.hp<25?word('ENGINE DAMAGE','引擎严重受损'):
        ship.hp<50?word('AIRFRAME DAMAGE','机身受损'):r.hasFuel&&ship.fuel<20?word('LOW FUEL','燃油过低'):r.refuelling?word('RESUPPLY','补给中'):'';
      const note=$('#combat-note');note.hidden=!warning;note.textContent=warning;note.dataset.tone=pilotNote?.style||(r.refuelling?'team':'danger');
      const mission=$('#mission-info');
      mission.hidden=r.config.mode==='free'&&!r.currentMission;
      const progress=$('#exit-progress'),s=r.expedition;
      progress.hidden=!(s?.exit?.active&&s.inExit&&ship.alive);
      if(!progress.hidden){
        progress.querySelector('progress').value=s.hold/survival.rules.hold;
        progress.querySelector('span').textContent=word('Hold ','长按 ')+formatKey(options.keys.extract)+word(' to exit · ',' 撤离 · ')+(Math.floor(s.hold*10+1e-8)/10).toFixed(1)+' / '+survival.rules.hold+' s';
      }
      const step=r.practice?tutorial.steps[r.training]:null;
      $('#objective-name').textContent=r.campaign?pair(r.campaign.data.title):step?pair(step.title)+' · '+(r.training+1)+'/'+tutorial.steps.length:r.expedition?word('EXPEDITION','生存行动')+' · '+formatTime(survival.rules.limit-r.time):r.currentMission?pair(r.currentMission.data.title):
        r.config.mode==='survival'?word('WAVE ','波次 ')+r.wave+'  /  '+formatTime(r.aliveTime):word('DOGFIGHT','空中对战');
      $('#objective-value').textContent=(r.campaign?r.campaign.readout+' · '+formatTime(r.campaign.data.limit-r.time):'')||(!step&&r.expedition?.readout)||r.currentMission?.readout||(
        step?(r.config.demo?word('Demonstration · controls play automatically','演示中 · 系统正在操作'):pair(step.brief)+(r.practice.age>18?word(' Reopen the academy to replay this lesson.',' 可返回飞行学院重练或观看演示。'):'')):
        r.nextWave?word('Next wave in ','下一波还有 ')+Math.ceil(Math.max(0,r.nextWave-r.time))+'s':
          game.enemies().length+word(' hostile aircraft',' 架敌机'));
      const lessonHud=$('#lesson-hud');lessonHud.hidden=!step;
      if(step){
        $('#lesson-meter').value=r.trainProgress;
        const hints=lessonHints(step,r.practice);
        if(shownLesson!==r.training||$('#lesson-keys').dataset.keys!==hints){
          $('#lesson-keys').dataset.keys=hints;
          shownLesson=r.training;
          $('#lesson-keys').innerHTML=hints;
          $('#lesson-touch').innerHTML=step.actions.map(action=>'<button type="button" data-lesson-input="'+action+'">'+esc(pair(fields[action]))+'</button>').join('');
        }
      }else shownLesson=-1;
      const cargo=$('#survival-cargo');cargo.hidden=!r.expedition;
      if(r.expedition)flightDeck.cargo(cargo,r.expedition,esc);
      $('#flight-debug').hidden=!options.debug;
      if(options.debug) $('#flight-debug').textContent=Math.round(frameRate)+' FPS / '+(1000/frameRate).toFixed(1)+' ms\n'+
        world.width+' × '+world.height+'  ·  '+drawCalls+' draws\n'+game.screenCount()+' visible  ·  '+game.enemies().length+' foes\n'+
        particles.length+' particles  ·  '+missiles.length+' missiles\n'+formatTime(r.time)+'  ·  seed '+r.seed;
    }
    const radar=$('#radar-module');
    radar.hidden=!(r.radar??options.radar);
    const expedition=r.config.mode==='survival',showEngine=!expedition&&compact&&cameraMode===2&&window.innerWidth<=530;
    $('#contact-scope').hidden=showEngine;
    $('#engine-scope').hidden=!showEngine;
    if(!radar.hidden && radarTick>=.066){
      radarTick=0;
      game.renderRadar($('#contact-scope'),expedition);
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
      '</div><div id="skill-display"></div></section><section id="mission-info"><strong id="objective-name"></strong><span id="objective-value"></span><div id="lesson-hud" hidden><div id="lesson-keys"></div><progress id="lesson-meter" max="1" aria-label="Lesson progress"></progress><div id="lesson-touch"></div><span data-save-state="compact" role="status"></span></div><div id="exit-progress" hidden><span></span><progress max="1" value="0" aria-label="EXIT"></progress></div><div id="survival-cargo" hidden></div></section>'+
      '<section id="air-target" hidden><strong id="target-title"></strong><span id="target-range"></span><span id="target-weapons"></span><div class="lock-track"><i id="lock-bar"></i></div></section>'+
      '<div id="combat-note" hidden></div><pre id="flight-debug" hidden></pre>'+
      '<figure id="radar-module"><canvas id="contact-scope" width="117" height="108" aria-label="Combat radar"></canvas><pre id="engine-scope" hidden></pre><figcaption><span>RADAR</span><span>0.8 KM</span></figcaption></figure></div>');
    homeMenu.bind();
    document.body.insertAdjacentHTML('beforeend','<dialog id="patrol-dialog" aria-labelledby="dialog-title"></dialog>');
    dialog().addEventListener('cancel',e=>{e.preventDefault();back(e);});
    desktopUpdates.bind();
    $('#lesson-touch').addEventListener('pointerdown',e=>{
      const button=e.target.closest('[data-lesson-input]');
      if(!button||!game.playing) return;
      const action=button.dataset.lessonInput;
      button.setPointerCapture(e.pointerId);
      button.addEventListener('lostpointercapture',()=>game.release(action),{once:true});
      game.perform(action);
    });
    document.addEventListener('input',e=>{if(e.target.type==='range') changeOpt(e);});
    document.addEventListener('change',e=>{
      const name=e.target.dataset.cfg;
      const supply=e.target.dataset.prep;
      if(supply){
        prep[supply]=supply==='insured'?e.target.checked:clamp(Math.floor(Number(e.target.value)||0),0,Number(e.target.max));
        drawDialog('[data-prep=insured]');
      }
      if(name){
        cfg[name]=e.target.type==='checkbox'?e.target.checked:e.target.value;
        if(name==='enemies'||name==='mission') drawDialog('[data-cfg="'+name+'"]');
      }
      if(e.target.type!=='range') changeOpt(e);
    });
    document.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b) return;
      if(view==='settings'&&b.dataset.updateAction){desktopUpdates.click(b.dataset.updateAction);return;}
      if(view==='settings'&&desktopUpdates.busy())return;
      if(view==='achievements'&&(b.dataset.goals||b.dataset.claim)){account.rewardClick(b);return;}
      if(view==='warehouse'&&warehouse.click(b,drawDialog))return;
      if(view==='hangar'&&(b.dataset.hangar||b.dataset.aircraft||b.dataset.preview||b.dataset.compare||b.dataset.order)){hangar.click(b);return;}
      if(b.dataset.chapter!==undefined){chapterIndex=Number(b.dataset.chapter);levelIndex=chapterIndex*5+1;drawDialog('[data-chapter="'+chapterIndex+'"]');return;}
      if(b.dataset.level!==undefined){levelIndex=Number(b.dataset.level);drawDialog('[data-level="'+levelIndex+'"]');return;}
      if(b.dataset.lesson!==undefined){lessonIndex=Number(b.dataset.lesson);drawDialog('[data-lesson="'+lessonIndex+'"]');return;}
      if(b.dataset.mode){cfg.mode=b.dataset.mode;drawDialog('[data-mode="'+cfg.mode+'"]');return;}
      if(b.dataset.tab){tab=b.dataset.tab;drawDialog('[data-tab="'+tab+'"]');return;}
      if(b.dataset.bind){
        rebinding=b.dataset.bind;
        all('.bind-key').forEach(n=>{n.classList.toggle('listening',n===b);n.textContent=n===b?word('Press key or button','按键盘或鼠标键'):formatKey(options.keys[n.dataset.bind]);});
        return;
      }
      if(b.dataset.startView!==undefined){game.openSetup(Number(b.dataset.startView));return;}
      const action=b.dataset.cmd;
      if(!action) return;
      if((action==='warehouse'||action==='bay-shop')&&view==='pause'&&fieldBay.enabled(game.run)&&ship.alive){
        open('warehouse');
        if(action==='bay-shop'){warehouse.reset('shop');drawDialog('[data-bay-tab="shop"]');}
        return;
      }
      if(action==='menu-sound'){toggleSound();if(!options.muted)homeMenu.cue();return;}
      if(action==='hud-reset'){flightDeck.scale(true);drawDialog('[data-cmd=hud-reset]');return;}
      if(account.command(action)) return;
      if(!b.closest('#brief-nav'))game.playCue('select');
      if(action==='achievements'&&account.profile) account.loadGoals().then(()=>{if(view==='achievements') drawDialog();}).catch(()=>{});
      if(['settings','controls','stats','achievements','map','lessons','campaign','hangar','survival-prep','perspective'].includes(action)){open(action);return;}
      if(action==='level-launch'){
        if(account.online){account.launchCampaign(levelIndex,e);return;}
        if(campaign.unlocked(levelIndex,campaign.personal())) game.startRound({mode:'campaign',level:levelIndex},e);
        return;
      }
      if(action==='retry-settlement'){account.settleCampaign(game.run);return;}
      if(action==='survival-abandon'){account.abandonSurvival();return;}
      if(action==='survival-launch'){
        if(!account.online){game.startRound({mode:'survival',difficulty:'easy',insured:true,loadout:{...loadout.starter,repairs:1}},e);return;}
        const stock=account.inventory.hangar.items,values={...prep};
        for(const [key,item] of [['ammo','cannon'],['missiles','missile'],['repairs','repairkit']]) values[key]=Math.min(values[key],stock[item]||0);
        account.launchSurvival(values,e);return;
      }
      if(['practice','course','course-start','demonstrate'].includes(action)){
        const course=action==='course'||action==='course-start';
        const lesson=action==='course-start'?0:course?(tutorial.saves().next%tutorial.steps.length):lessonIndex;
        game.startRound({mode:'training',difficulty:'easy',lesson,singleLesson:!course,demo:action==='demonstrate'},e);return;
      }
      if(action==='back') back(e);
      if(action==='launch'){
        const stock=account.inventory?.hangar;
        const preview=cfg.mode==='free'&&stock?.aircraft[cfg.plane]?{...stock,active:cfg.plane}:stock;
        game.startRound({...cfg,mission:cfg.mode==='dogfight'?cfg.mission:'',loadout:loadout.snapshot(preview)},e);
      }
      if(action==='menu'){
        if(game.phase==='paused'&&game.run?.expedition&&game.run.config.ticket) account.abandonSurvival();
        else game.menu();
      }
      if(action==='restart') game.restart(e);
      if(action==='resume'||action==='flightpause') game.togglePause(e);
      if(action==='flightmap'){tutorial.action(game.run,'map');game.togglePause();open('map');}
      if(action==='resetkeys'){options.keys={...DEFAULT_KEYS};store.set('options',options);refresh();drawDialog();}
      if(action==='avionics'){compact=!compact;refresh();}
    });
    refresh();
  }
  return Object.assign(api,{bind,open,close,refresh,update,rebind,redraw:drawDialog,ready:refresh});
})();
