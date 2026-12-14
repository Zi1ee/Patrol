'use strict';
// Display only. The same catalog, drop tables and inventory snapshot drive both the
// workshop and the read-only index in the guide. Crafting still goes through the server.
const flightDeck=(()=>{
  const icon=itemArt.icon;
  const word=(en,zh)=>textFor(en,zh);
  const resources={coins:['Coins','金币'],diamonds:['Diamonds','钻石'],parts:['Parts','装备零件']};
  const name=id=>resources[id]?word(...resources[id]):survival.lootName(id);
  function sources(id){
    const {campaign,items,starting}=patrolCatalog;
    const item=items[id],lines=[];
    if(id==='coins'){
      lines.push(word('Campaign · first clear or first three stars (+'+campaign.threeStars+').','闯关 · 首次通关，或首次三星（额外 '+campaign.threeStars+' 金币）。'),
        word('Sell spare gear in the Warehouse, claim rewards or extract from Survival.','在仓库出售闲置装备、领取成就与任务奖励，或在生存模式撤离。'));
    }else if(id==='parts'){
      lines.push(word('Campaign · first clear +'+campaign.parts+'; chapter finale +'+campaign.chapterParts+' instead.',
        '闯关 · 普通关首次通关 +'+campaign.parts+'，每章末关首次通关 +'+campaign.chapterParts+'。'),
        word('Recycle gear in the Warehouse for parts equal to its tier, or claim rewards.','在仓库拆解闲置装备，获得与品阶相同数量的零件；也可领取成就与任务奖励。'));
    }else if(item?.price>0){
      const currency=name(item.currency||'coins');
      lines.push(word('Shop › Equipment · '+item.price+' '+currency+' each.','商店 › 装备 · 每件 '+item.price+' '+currency+'。'));
      if(starting.items[id])lines.push(word('Starter inventory ×'+starting.items[id]+' (once).','新账号初始赠送 ×'+starting.items[id]+'，仅一次。'));
    }
    const field=[];
    if(survival.opening.includes(id))field.push(word('opening supply','开局补给'));
    if(survival.supplyPool.includes(id))field.push(word('random supply','后续随机补给'));
    const stages=survival.stageCargo.flatMap((key,i)=>key===id?[i+1]:[]);
    if(stages.length)field.push(word('risk '+stages.join('/')+' drop','危险等级 '+stages.join('/')+' 补给'));
    const roles=survival.traits.filter((_,i)=>survival.pools[Math.min(i,survival.pools.length-1)].includes(id)).map(([role])=>role.toUpperCase());
    if(roles.length)field.push(word('possible loot from ','随机掉落：')+roles.join(' / '));
    if(field.length)lines.push(word('Survival · '+field.join('; ')+'. Extract to keep it. After first settlement, a kill is required.',
      '生存夺宝 · '+field.join('；')+'。拾取后撤离带回；首局结算后需有击毁才有新收益。'));
    return lines.length?lines:[word('No current source.','当前暂无获取途径。')];
  }
  function needs(item,model){
    const requirements=new Map();
    for(const id of item.recipe)requirements.set(id,(requirements.get(id)||0)+1);
    requirements.set('parts',patrolCatalog.economy.craftParts);
    requirements.set('coins',patrolCatalog.economy.craftFee);
    const stock=model?.hangar;
    return Array.from(requirements,([id,required])=>{
      const owned=(resources[id]?model?.[id]:stock?.items[id])||0;
      const locked=!!stock?.locked.includes(id),fitted=!!stock?.fitted.includes(id);
      const free=locked?0:Math.max(0,owned-Number(fitted));
      return {id,required,owned,free,locked,fitted,missing:Math.max(0,required-free)};
    });
  }
  function ingredient({id,required,owned,free,locked,fitted,missing},online,esc){
    const status=!online?word('Need ','需要 ')+required:missing?word('Short ','还差 ')+missing:word('Ready','齐全');
    return '<details class="material" data-material="'+id+'" data-state="'+(!online?'offline':missing?'short':'ready')+'">'+
      '<summary>'+icon(id)+'<span>'+esc(name(id))+'<small>'+
      (online?word('Owned ','持有 ')+owned+word(' / Need ',' / 需 ')+required:'')+
      (locked?word(' · Locked',' · 锁定'):'')+(fitted?word(' · In use',' · 已装'):'')+'</small></span>'+
      '<span><b>'+status+'</b><small>'+word('Sources','获取途径')+' <i></i></small></span></summary>'+
      '<div class="sources">'+
      (locked||fitted?'<p>'+word('Available ','可用 ')+free+' · '+
        (locked?word('Unlock in the Warehouse. ','请在仓库解锁。'):'')+
        (fitted?word('One copy is equipped.','当前装备占用 1 件，可卸下。'):'')+'</p>':'')+
      sources(id).map(s=>'<p>'+esc(s)+'</p>').join('')+'</div></details>';
  }
  function title(id,item,count,esc){
    return '<header class="gear-title">'+icon(id)+'<div><small>T'+item.tier+
      (count===null?'':' · '+word('Own ','持有 ')+count)+'</small><strong>'+esc(name(id))+'</strong></div></header>';
  }
  function recipe(id,item,model,esc,description='',order=null){
    const list=needs(item,model),owned=model?.hangar.items[id]||0,full=owned>=9999;
    const ready=!full&&list.every(n=>!n.missing);
    return '<article class="market-entry blueprint" data-recipe="'+id+'" data-tier="'+item.tier+'">'+
      title(id,item,model?owned:null,esc)+(description?'<p>'+esc(description)+'</p>':'')+
      list.map(m=>ingredient(m,!!model,esc)).join('')+
      (order?order('craft',id,full?word('Storage full','库存已满'):ready?word('Craft','合成'):word('Missing materials','材料不足'),!ready):'')+'</article>';
  }
  function guide(model,esc){
    return '<div class="market-list recipes">'+Object.entries(patrolCatalog.items).filter(([,item])=>item.recipe)
      .map(([id,item])=>recipe(id,item,model,esc)).join('')+'</div>';
  }
  function legend(esc){
    const list=[...Object.keys(survival.supplies).map(key=>[key,name(key)]),
      ...survival.upgrades.map(([en,zh],i)=>['upgrade'+i,word(en,zh)])];
    return '<details class="field-guide"><summary>'+word('Field supplies and temporary upgrades','局内补给与临时强化')+'</summary>'+
      '<div>'+list.map(([id,title])=>'<span>'+icon(id)+esc(title)+'</span>').join('')+'</div></details>';
  }
  function cargo(element,s,esc){
    const field=!s.exercise,tip=field&&game.run.time<s.hintUntil?s.hint:'';
    const code=[options.language,s.capacity,s.credits,s.stars,tip,s.cargo.join(','),s.choices.map(c=>c.id).join(','),
      ...['upgrade1','upgrade2','upgrade3','discard','craft','target'].map(k=>options.keys[k])].join('|');
    if(element.dataset.manifest===code)return;
    element.dataset.manifest=code;
    const key=id=>'<kbd>'+esc(formatKey(options.keys[id]))+'</kbd>';
    if(field){
      const available=fieldBay.ready(s);
      const note=available.length?word('Ready: ','可合成：')+available.map(name).join(' / '):tip;
      element.innerHTML='<div class="manifest">'+key('craft')+word(' Cargo ',' 仓库 ')+s.cargo.length+'/'+s.capacity+
        ' · '+s.credits+word(' CR',' 分')+'</div>'+
        '<div class="bay-icons">'+s.cargo.slice(0,6).map(id=>icon(id)).join('')+(s.cargo.length>6?' +'+(s.cargo.length-6):'')+'</div>'+
        (note?'<div class="bay-tip">'+esc(note)+'</div>':'')+
        '<div class="bay-stars">'+key('target')+' → '+key('discard')+word(' Star ×',' 追踪弹 ×')+s.stars+word(' · Instant',' · 免锁定')+'</div>'+
        survival.choiceNames(s).map((text,i)=>'<div class="choice">'+icon('upgrade'+s.choices[i].id)+key('upgrade'+(i+1))+' '+esc(text)+'</div>').join('');
      return;
    }
    element.innerHTML='<div class="manifest">'+word('Cargo ','货舱 ')+s.cargo.length+'/'+survival.rules.cargo+
      s.cargo.map(id=>icon(id)).join('')+'</div>'+
      (s.cargo.length?'<div class="cargo-line">'+esc(s.cargo.map(name).join(' / '))+'</div>'+
        key('discard')+word(' Drop first ',' 丢弃首件 ')+(s.cargo.length>1?key('craft')+word(' Craft',' 合成'):''):'')+
      survival.choiceNames(s).map((text,i)=>'<div class="choice">'+icon('upgrade'+s.choices[i].id)+key('upgrade'+(i+1))+' '+esc(text)+'</div>').join('');
  }
  const panels=[['hudMap','#radar-module','Map · upper left','地图 · 左上'],['hudStatus','#combat-instruments','Status · lower left','信息 · 左下'],['hudTask','#mission-info','Mission · upper right','任务 · 右上']];
  function settings({row,range,button}){
    return '<div class="hud-editor"><div class="hud-preview" aria-hidden="true">'+
      panels.map(([id,,en,zh])=>'<span class="'+id+'">'+word(en.split(' · ')[0],zh.split(' · ')[0])+'</span>').join('')+
      icon('sparrow')+'</div><div class="options-well">'+
      panels.map(([id,,en,zh])=>row(word(en,zh),range(id,options[id],.7,1.4,.05))).join('')+
      button('hud-reset',word('Reset HUD','恢复默认大小'))+'</div></div>'+
      '<p class="modal-copy">'+word('Survival only. Smaller screens cap each panel to prevent overlap.','只影响生存模式。小窗口下会自动限制各区域的最大尺寸，避免相互遮挡。')+'</p>';
  }
  let observer;
  function fit(){
    if(!skybox.classList.contains('expedition'))return;
    const w=skybox.clientWidth,h=skybox.clientHeight;
    if(!w||!h)return;
    const limits={hudMap:[.32,.44],hudStatus:[.36,.53],hudTask:[.37,.68]};
    for(const [id,selector] of panels){
      const el=$(selector),[x,y]=limits[id];
      if(!el.offsetWidth||!el.offsetHeight)continue;
      const scale=Math.min(options[id],(w*x-12)/el.offsetWidth,(h*y-12)/el.offsetHeight);
      el.style.setProperty('--panel-zoom',String(Math.max(.1,scale)));
    }
  }
  function scale(reset=false){
    for(const [id] of panels){
      if(reset)options[id]=DEFAULT_OPTIONS[id];
      document.documentElement.style.setProperty('--'+id,String(options[id]));
    }
    if(reset)store.set('options',options);
    fit();
  }
  function sync(run){
    const active=run?.config.mode==='survival',telemetry=$('.readout');
    skybox.classList.toggle('expedition',active);
    if(active&&telemetry.parentElement===skybox)$('#combat-instruments').prepend(telemetry);
    if(!active&&telemetry.parentElement!==skybox)skybox.insertBefore(telemetry,$('.views'));
    if(!observer){
      observer=new ResizeObserver(fit);observer.observe(skybox);
      for(const [,selector] of panels)observer.observe($(selector));
    }
    $('#radar-module figcaption span').textContent=active?word('MAP','地图'):word('RADAR','雷达');
    $('#radar-module figcaption span:last-child').textContent=active?'N ↑':'0.8 KM';
    $('#contact-scope').setAttribute('aria-label',active?word('Survival map','生存地图'):word('Radar','雷达'));
    scale();
  }
  return {needs,sources,title,recipe,guide,legend,cargo,settings,scale,sync};
})();
