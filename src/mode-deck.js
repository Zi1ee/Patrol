'use strict';
const modeDeck=(()=>{
  const cards=[
    ['free','FREE FLIGHT','自由飞行','PRACTICE · NO PAYOUT','练习 · 无账号奖励',
      'Set the region, aircraft and weather. Explore at your own pace.',
      '自选地图、战机和天气，找一条舒服的航线。',
      ['Choose a region, weather and starting altitude. Optional protection and drones help you practise.',
       '选择地图、天气和初始高度，也可以打开地形保护或加入练习靶机。'],
      ['Nothing is spent from your account and flight loot is not awarded.',
       '不消耗账号库存，也不结算账号奖励。']],
    ['dogfight','DOGFIGHT','空中对战','PRACTICE · ASSIGNMENTS','练习 · 多种任务',
      'Fly a quick skirmish or choose a specific assignment.',
      '进入短程遭遇战，或选择护航等指定任务。',
      ['Pick a skirmish or an assignment. The flight plan shows the objective before launch.',
       '可选择遭遇战或指定任务，起飞前会显示任务目标。'],
      ['Practice assignments do not affect permanent inventory.',
       '练习任务不会改变永久仓库。']],
    ['campaign','CAMPAIGN','闯关模式','6 CHAPTERS · 30 STAGES','六章 · 三十关',
      'Climb from familiar skies to night operations and storms.',
      '从基础飞行到夜航与雷暴，逐章解锁。',
      ['Earn one star to unlock the next stage. Time and remaining hull count toward additional stars.',
       '获得一星就能解锁下一关，完成用时和剩余机体决定额外星级。'],
      ['First clears, first three-star clears and chapters grant rewards after verification.',
       '首次通关、首次三星与章节奖励都在验证结算后发放。']],
    ['survival','SURVIVAL','生存夺宝','COLLECT · EXTRACT · SETTLE','拾取 · 撤离 · 结算',
      'Collect parts, manage supplies and bring loot through a green exit.',
      '搜集零件、暂停补给，在窗口内把战利品带回账号仓库。',
      ['Fly near crates to collect salvage. Pause for run-only cargo, supplies and crafting.',
       '靠近补给箱自动拾取。可暂停打开局内仓库整理装备、合成或买补给。'],
      ['Hold the extraction key inside the green exit for 2.5 s. Releasing or leaving resets the bar; non-fatal damage does not.',
       '进入绿色 EXIT 后长按撤离键 2.5 秒。松开或离区重置，非致命伤不打断。']]
  ];
  let current=0;
  const name=(index=current)=>cards[index][0];
  const select=id=>{const next=cards.findIndex(row=>row[0]===id);if(next>=0)current=next;};
  const t=(en,zh)=>textFor(en,zh);
  const styled=(id,esc)=>typeof patrolModeArt==='undefined'?'':esc(patrolModeArt.background(id));
  function deck({esc,nav,finishButton}){
    const [id,en,zh,enTag,zhTag,enHint,zhHint]=cards[current],num=String(current+1).padStart(2,'0');
    const arrow=(dir,en,z)=>'<button type="button" class="mode-arrow" data-mode-step="'+dir+
      '" aria-label="'+esc(t(en,z))+'"><span aria-hidden="true">'+(dir<0?'◀':'▶')+'</span></button>';
    const style='style="--mode-background:'+styled(id,esc)+'"';
    const label=t(en,zh);
    return '<section class="mode-carousel" aria-label="'+esc(t('Game modes','飞行模式'))+'" aria-roledescription="'+esc(t('carousel','轮播'))+'" '+style+'>'+
      arrow(-1,'Previous mode','上一模式')+
      '<button class="mode-card" type="button" data-open-mode="'+id+'" data-mode="'+id+'" aria-label="'+esc(label+' · '+t('Read rules','查看规则'))+'">'+
      '<small>FLIGHT DECK · '+num+'</small><strong>'+esc(label)+'</strong><em>'+esc(t(enTag,zhTag))+'</em>'+
      '<span>'+esc(t(enHint,zhHint))+'</span><b>'+esc(t('Read rules ↗','查看规则 ↗'))+'</b></button>'+
      arrow(1,'Next mode','下一模式')+
      '<p class="mode-index" aria-live="polite">'+num+' / 04 <span>'+esc(t('A / D · Choose mode','A / D · 切换模式'))+'</span></p></section>'+
      nav([finishButton()]);
  }
  function rules(id,{esc}){
    const data=cards.find(row=>row[0]===id)||cards[0];
    return '<section class="mode-rules" style="--mode-background:'+styled(data[0],esc)+'"><div><small>'+esc(t(data[3],data[4]))+
      '</small><h3>'+esc(t(data[1],data[2]))+'</h3><ul>'+data.slice(7).map(v=>'<li>'+esc(t(...v))+'</li>').join('')+'</ul></div></section>';
  }
  function move(dir){
    if(dir!==1&&dir!==-1)return;
    current=(current+dir+cards.length)%cards.length;
    homeMenu.cue();ui.redraw('.mode-card');
  }
  function key(e){
    if(ui.view!=='setup'||pilotDialogs.active()||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||
       e.target?.closest?.('textarea,input,select,[contenteditable]'))return;
    const dir={KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1}[e.code];
    if(dir){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)move(dir);
    }
  }
  return {name,select,deck,rules,move,key};
})();
