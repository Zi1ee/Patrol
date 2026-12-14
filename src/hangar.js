'use strict';
const hangar=(()=>{
  let selected='',angle=0,zoom=1,user=null,saved=null;
  const previews=new Map();
  const word=(en,zh)=>textFor(en,zh);
  const label=entry=>word(entry.name,entry.zh);
  const root=()=>document.querySelector('[data-market-screen="hangar"]');
  const skins=()=>['default',...Object.keys(loadout.skins).filter(id=>patrolCatalog.items[id]?.skin)];
  const paintLabel=id=>id==='default'?word('Original','原色'):label(patrolCatalog.items[id]);
  const hasPaint=(stock,id)=>id==='default'||(stock.items[id]||0)>0||stock.cosmetics?.[selected]?.includes(id);
  const equippedPaint=stock=>stock.liveries?.[selected]||(stock.active===selected?stock.skin:'default')||'default';
  const previewPaint=stock=>previews.get(selected)||equippedPaint(stock);
  const effectDefaults={boost:['Temporary thrust boost.','短时间提高推进力。'],shield:['Adds 38 shield, limited by maximum shield.','立即获得 38 护盾，受护盾上限限制。'],
    rapid:['Temporarily increases arcade cannon fire rate.','短时间提高机炮射速。'],agility:['Temporarily improves turning response.','短时间提升转向响应。'],
    guidance:['Temporary bonus to the in-game lock and tracking stats.','短时间强化游戏内锁定和追踪。'],repair:['Restores 24 hull, up to maximum hull.','立即恢复 24 点机体生命，不超过生命上限。']};
  function statline(stats){
    return [['hp',stats.hp],['armor',Math.round(stats.armor*100)+'%'],['speed',Math.round(stats.speed*100)+'%'],
      ['turn',Math.round(stats.turn*100)+'%'],['gunRate',Math.round(stats.gunRate*100)+'%'],['missiles',stats.missiles]];
  }
  function button(action,id,title,esc,disabled=false,style='outline'){
    return '<button type="button" class="'+style+'" data-hangar4="'+action+'" data-item="'+esc(id)+'" data-hangar-focus="'+action+':'+esc(id)+'"'+
      (disabled?' disabled':'')+'>'+esc(title)+'</button>';
  }
  function cosmetics(stock,model,esc){
    const preview=previewPaint(stock),equipped=equippedPaint(stock),owned=hasPaint(stock,preview);
    const cost=model.cosmeticPrices?.[preview],charge=Number.isFinite(cost);
    const options=(ids)=>ids.map(id=>{
      const status=id===equipped?word(' · Equipped',' · 已应用'):hasPaint(stock,id)?word(' · Owned',' · 已拥有'):'';
      return '<option value="'+esc(id)+'"'+(id===preview?' selected':'')+'>'+esc(paintLabel(id)+status)+'</option>';
    }).join('');
    const special=skins().filter(id=>patrolCatalog.items[id]?.tier>=5);
    const painted=skins().filter(id=>!special.includes(id));
    return '<section class="hangar4-cosmetics"><div><small>'+word('FINISH / AIRFRAME EXTERIOR','外观工坊 / 当前机型')+'</small><h4>'+
      word('Liveries & special finishes','涂装与炫彩')+'</h4></div><p>'+word('Previewing is free. Unlocks apply to this aircraft; owned legacy paints still work.',
      '预览不扣费、不换装。新外观按机型解锁；原先拥有的外观仍可用。')+'</p>'+
      '<div class="hangar4-paint"><label>'+word('Preview finish','预览外观')+'<select id="skin-picker" data-hangar-focus="skin-picker">'+
      '<optgroup label="'+word('Liveries','涂装')+'">'+options(painted)+'</optgroup>'+
      (special.length?'<optgroup label="'+word('Special finishes','炫彩')+'">'+options(special)+'</optgroup>':'')+'</select></label>'+
      (preview===equipped?'<span class="market4-sold">'+word('Applied','已应用')+'</span>':
      owned?button('skin',preview,word('Apply finish','应用外观'),esc):
      charge?button('unlockskin',preview,word('Unlock','解锁')+' · '+market4.diamonds(cost),esc,model.diamonds<cost):'')+
      '</div></section>';
  }
  function contents({word,esc,nav,finishButton}){
    const model=account.inventory;
    if(!model)return [word('Hangar','机库'),'<p class="market4-empty">'+word('Sign in to see your aircraft.','登录后查看已拥有的战机。')+'</p>'+nav([finishButton()])];
    const {hangar:stock}=model;
    const key=account.profile?.id??account.profile?.username??null;
    if(user!==key){user=key;saved=null;selected='';previews.clear();angle=0;zoom=1;}
    const owned=Object.entries(patrolCatalog.aircraft).filter(([id])=>stock.aircraft[id]>0);
    if(!owned.some(([id])=>id===selected))selected=owned.some(([id])=>id===stock.active)?stock.active:owned[0]?.[0];
    if(!selected)return [word('Hangar','机库'),'<p class="market4-empty">'+word('No aircraft in your hangar.','机库还没有战机。')+'</p>'+
      nav(['<button type="button" class="outline" data-cmd="shop">'+word('Open shop','前往商店')+'</button>',finishButton()])];
    const plane=patrolCatalog.aircraft[selected],level=stock.aircraft[selected],xp=stock.experience?.[selected]||0;
    const fee=model.upgradeCosts?.[selected];
    const snapshot={...loadout.snapshot(stock),aircraft:selected,level,...(selected===stock.active?{}:{fitted:[]})};
    const stats=loadout.combat(snapshot);
    const next=fee?statline(loadout.combat({...snapshot,level:level+1})):null;
    const skillName=word(...(loadout.skills[stats.skill]||[stats.skill,stats.skill]));
    const skillEffect=word(...(loadout.skillEffects?.[stats.skill]||effectDefaults[stats.skill]||['See the flight guide for this arcade ability.','请在飞行指南中查看游戏技能说明。']));
    const body=market4.wallet(model)+'<div class="hangar4-grid"><section class="market4-pane hangar4-roster">'+
      '<header><div><small>'+word('AIRFRAME / OWNED','机库 / 已拥有')+'</small><h3>'+word('Aircraft roster','战机名册')+'</h3></div><b>'+
      owned.length+'</b></header><div class="modes hangar4-aircraft" data-hangar-scroll="roster">'+owned.map(([id,p])=>
      '<button type="button" class="mode" data-hangar4="aircraft" data-item="'+esc(id)+'" data-aircraft="'+esc(id)+'" data-hangar-focus="aircraft:'+esc(id)+
      '" aria-pressed="'+(id===selected)+'">'+itemArt.icon(id)+'<span><strong>'+esc(label(p))+'</strong><small>Lv.'+stock.aircraft[id]+
      (stock.active===id?' · '+word('Active','出战'):'')+'</small></span></button>').join('')+
      '</div><div class="hangar4-shop"><button type="button" class="outline" data-cmd="shop">'+word('View daily aircraft','查看商店每日战机')+' →</button></div></section>'+
      '<section class="market4-pane hangar4-detail" data-hangar-scroll="detail"><header><div><small>'+word('AIRFRAME / PROFILE','机库 / 战机档案')+
      '</small><h3>'+esc(label(plane))+'</h3></div><b>Lv.'+level+'</b></header>'+
      '<div class="hangar4-canvas"><canvas width="490" height="242" id="aircraft-preview" role="img" aria-label="'+esc(label(plane))+'"></canvas>'+
      '<div class="preview-controls"><button type="button" class="outline" data-hangar4="preview" data-item="left" data-preview="left" aria-label="'+word('Rotate left','左转模型')+'">←</button>'+
      '<button type="button" class="outline" data-hangar4="preview" data-item="right" data-preview="right" aria-label="'+word('Rotate right','右转模型')+'">→</button>'+
      '<button type="button" class="outline" data-hangar4="preview" data-item="zoom" data-preview="zoom" aria-label="'+word('Toggle zoom','切换缩放')+'">±</button>'+
      '<span>'+esc(paintLabel(previewPaint(stock)))+'</span>'+itemArt.icon(previewPaint(stock))+'</div></div>'+
      cosmetics(stock,model,esc)+'<dl class="aircraft-spec">'+statline(stats).map(([key,value],i)=>'<div><dt>'+word(...loadout.labels[key])+'</dt><dd>'+value+
      (next&&next[i][1]!==value?' → '+next[i][1]:'')+'</dd></div>').join('')+'</dl>'+
      '<div class="hangar4-skill"><div><small>'+word('AIRCRAFT SKILL','战机专属技能')+'</small><strong>'+esc(skillName)+'</strong></div>'+
      '<div><p>'+esc(skillEffect)+'</p><small>'+word('Cooldown ','冷却 ')+stats.cooldown+' s</small></div></div>'+
      '<p class="hangar4-xp">'+word('Power ','战力 ')+loadout.power(stats)+' · '+word('Aircraft XP ','战机经验 ')+xp+'</p>'+
      '<div class="hangar4-plane-actions">'+button('choose',selected,stock.active===selected?word('Active aircraft','当前出战'):word('Set active','设为出战'),esc,stock.active===selected,'solid')+
      (fee?button('upgrade',selected,market4.upgradeLabel(fee),esc,model.coins<fee.coins||model.parts<fee.parts):
        (model.upgradeCosts?'<small>'+word('Maximum level','已达最高等级')+'</small>':''))+'</div>'+'</section></div>';
    return [word('Hangar','机库'),'<div class="market4-shell" data-market-screen="hangar">'+body+'</div>'+nav([finishButton()])];
  }
  function drawPreview(){
    const preview=$('#aircraft-preview'),stock=account.inventory?.hangar;
    if(!preview||!stock)return;
    const skin=previewPaint(stock),sprite=itemArt.aircraft(selected,loadout.skins[skin]);
    preview.dataset.aircraftId=selected;
    preview.setAttribute('aria-label',label(patrolCatalog.aircraft[selected])+' · '+paintLabel(skin));
    const c=preview.getContext('2d'),w=preview.width,h=preview.height;
    const glow=c.createRadialGradient(w/2,h/2,16,w/2,h/2,w/2);
    glow.addColorStop(0,'#3e344e');glow.addColorStop(1,'#171721');
    c.fillStyle=glow;c.fillRect(0,0,w,h);
    c.fillStyle='#c9acdb16';
    for(let x=w/2%28;x<w;x+=28)c.fillRect(x,0,1,h);
    for(let y=h/2%28;y<h;y+=28)c.fillRect(0,y,w,1);
    c.strokeStyle='#9adaaf39';c.beginPath();c.ellipse(w/2,h/2,126,76,0,0,2*Math.PI);c.stroke();
    c.fillStyle='#b07c69';
    for(const dx of [-1,1])for(const dy of [-1,1]){
      const x=dx<0?w-14:14,y=dy<0?h-14:14;
      c.fillRect(x,y,dx*20,dy*3);c.fillRect(x,y,dx*3,dy*20);
    }
    c.save();c.translate(w/2,h/2);c.rotate(angle);c.imageSmoothingEnabled=false;
    const size=5.25*zoom;
    c.drawImage(sprite,-15.5*size,-16*size,32*size,32*size);
    c.restore();
  }
  function beforeDraw(){
    const el=root();if(!el)return;
    saved={scroll:Array.from(el.querySelectorAll('[data-hangar-scroll]'),e=>[e.dataset.hangarScroll,e.scrollTop]),
      page:el.closest('dialog')?.scrollTop??0,focus:el.contains(document.activeElement)?document.activeElement.dataset.hangarFocus:null};
  }
  function afterDraw(){
    drawPreview();
    const el=root();
    if(!el||!saved)return;
    const dialog=el.closest('dialog');if(dialog)dialog.scrollTop=saved.page;
    for(const [id,offset] of saved.scroll){
      const area=el.querySelector('[data-hangar-scroll="'+id+'"]');if(area)area.scrollTop=offset;
    }
    let focus=Array.from(el.querySelectorAll('[data-hangar-focus]')).find(e=>e.dataset.hangarFocus===saved.focus&&!e.disabled);
    if(!focus&&saved.focus){
      focus=/^(unlockskin|skin):/.test(saved.focus)?el.querySelector('#skin-picker'):el.querySelector('[data-aircraft][aria-pressed=true]');
    }
    focus?.focus({preventScroll:true});
  }
  async function click(el){
    const stock=account.inventory?.hangar,{hangar4:action,item:id}=el.dataset;
    if(!stock||el.disabled||ui.view!=='hangar')return;
    if(action==='aircraft'&&stock.aircraft[id]){
      selected=id;angle=0;zoom=1;ui.redraw('[data-aircraft="'+id+'"]');return;
    }
    if(action==='preview'){
      if(id==='zoom')zoom=zoom===1?1.25:1;
      else angle+=(id==='left'?-1:1)*Math.PI/12;
      drawPreview();return;
    }
    if(action==='upgrade'){
      const model=account.inventory,fee=model.upgradeCosts?.[id];if(!fee)return;
      await market4.submit({action,item:id},market4.confirmation(word('Upgrade aircraft?','升级战机？'),
        label(patrolCatalog.aircraft[id])+' · '+market4.upgradeLabel(fee)));return;
    }
    if(action==='choose'){await market4.submit({action,item:id});return;}
    if(!stock.aircraft[selected]||!skins().includes(id))return;
    const aircraft=selected;
    if(action==='skin'&&hasPaint(stock,id)){await market4.submit({action,item:id,aircraft});return;}
    if(action==='unlockskin'&&!hasPaint(stock,id)){
      const fee=account.inventory.cosmeticPrices?.[id];if(!Number.isFinite(fee))return;
      await market4.submit({action,item:id,aircraft},market4.confirmation(word('Unlock this finish?','解锁此外观？'),
        label(patrolCatalog.aircraft[aircraft])+' · '+paintLabel(id)+' · '+market4.diamonds(fee)));
    }
  }
  document.addEventListener('change',event=>{
    if(ui.view!=='hangar'||event.target.id!=='skin-picker'||!skins().includes(event.target.value))return;
    previews.set(selected,event.target.value);
    ui.redraw('#skin-picker');
  });
  return {contents,drawPreview,beforeDraw,afterDraw,click};
})();
