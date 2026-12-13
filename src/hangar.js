'use strict';
const hangar=(()=>{
  let section='planes',selected='sparrow',category='all',search='',notice='',busy=false,retry=null;
  let angle=0,zoom=1,preset='fire',tier='all',sort='tier',compare='',previewSkin='';
  const groups=[['planes','Aircraft','战机'],['inventory','Equipment','装备'],['shop','Store','商店'],['recipes','Recipes','合成图鉴']];
  const names={fire:['Firepower','火力'],armor:['Heavy armor','重装'],missile:['Missile','导弹'],agility:['Agility','机动'],repair:['Recovery','恢复'],energy:['Energy','能量']};
  const reasons={item_locked:['Unlock this item first.','请先解锁物品。'],insufficient_coins:['Earn coins by clearing campaign levels.','金币不足，可通过闯关获得。'],insufficient_diamonds:['Need more diamonds.','钻石不足。'],
    insufficient_items:['Materials or items are missing.','仓库物品或材料不足。'],insufficient_parts:['Earn parts in campaign and survival.','装备零件不足，可通过关卡和生存获得。'],
    item_equipped:['Unequip the item before using it.','请先卸下装备。'],already_owned:['Already owned.','已拥有。'],no_slots:['No empty equipment slot.','装备槽已满。'],
    verification_unavailable:['Try the order again.','请重试操作。'],unreachable:['Connection interrupted. Retry to use the same order ID.','连接中断。重试会沿用同一笔订单。']};
  const label=item=>textFor(item.name,item.zh);
  const money=item=>item.price+' '+(item.currency==='diamonds'?textFor('diamonds','钻石'):textFor('coins','金币'));
  function details(mods){
    return Object.entries(mods||{}).map(([key,value])=>textFor(...loadout.labels[key])+' '+
      (value>0?'+':'')+(Number.isInteger(value)?value:Math.round(value*100)+'%')).join(' · ');
  }
  function statline(stats){
    return [['hp',stats.hp],['armor',Math.round(stats.armor*100)+'%'],['speed',Math.round(stats.speed*100)+'%'],
      ['turn',Math.round(stats.turn*100)+'%'],['gunRate',Math.round(stats.gunRate*100)+'%'],['missiles',stats.missiles]];
  }
  function contents({word,esc,nav,finishButton}){
    const model=account.inventory;
    if(!model) return [word('Hangar','机库'),nav([finishButton()])];
    const stock=model.hangar,catalog=patrolCatalog;
    const order=(action,id,title,disabled=false)=>'<button type="button" class="outline" data-order="'+action+'" data-item="'+id+'"'+(busy||disabled?' disabled':'')+'>'+esc(title)+'</button>';
    const header='<div class="market-wallet">'+[['coins','Coins','金币'],['diamonds','Diamonds','钻石'],['parts','Parts','零件']].map(([id,en,zh])=>
      '<strong>'+itemArt.icon(id)+'<span>'+word(en,zh)+'</span> '+model[id]+'</strong>').join('')+'</div>'+
      '<div class="tabs">'+groups.map(([id,en,zh])=>'<button type="button" class="tab-button" data-hangar="'+id+'" aria-selected="'+(section===id)+'">'+word(en,zh)+'</button>').join('')+'</div>';
    let body;
    if(section==='planes'){
      const aircraft=catalog.aircraft[selected],level=stock.aircraft[selected]||1;
      const xp=stock.experience[selected]||0,fee=level*catalog.economy.upgradeBase;
      const skinPicker='<select id="skin-picker" aria-label="Livery">'+['default',...Object.keys(loadout.skins)].map(id=>'<option value="'+id+'"'+((previewSkin||stock.skin)===id?' selected':'')+'>'+
        (id==='default'?word('Default','原色'):label(catalog.items[id]))+'</option>').join('')+'</select>';
      const stats=loadout.combat({...loadout.snapshot(stock),aircraft:selected,level});
      const next=loadout.combat({...loadout.snapshot(stock),aircraft:selected,level:Math.min(5,level+1)});
      body='<div class="picker"><div class="modes">'+Object.entries(catalog.aircraft).map(([id,p])=>
        '<button type="button" class="mode" data-aircraft="'+id+'" aria-pressed="'+(id===selected)+'">'+itemArt.icon(id)+'<strong>'+esc(label(p))+'</strong><span>'+
        (stock.aircraft[id]?word('Level ','等级 ')+stock.aircraft[id]:money(p))+(stock.active===id?word(' · Selected',' · 出战'):'')+'</span></button>').join('')+'</div>'+
        '<div class="options-well"><h3>'+esc(label(aircraft))+' · '+word('Level ','等级 ')+level+'</h3><canvas width="490" height="276" id="aircraft-preview" role="img"></canvas>'+
        '<div class="preview-controls"><button type="button" class="outline" data-preview="left" aria-label="Rotate left">←</button><button type="button" class="outline" data-preview="right" aria-label="Rotate right">→</button><button type="button" class="outline" data-preview="zoom" aria-label="Zoom">±</button>'+itemArt.icon(previewSkin||stock.skin)+skinPicker+'</div>'+
        '<dl class="aircraft-spec">'+statline(stats).map(([key,value],i)=>'<div><dt>'+word(...loadout.labels[key])+'</dt><dd>'+value+
          (stock.aircraft[selected]&&level<5&&value!==statline(next)[i][1]?' → '+statline(next)[i][1]:'')+'</dd></div>').join('')+'</dl>'+
        '<p class="modal-copy">'+word('Power ','战力 ')+loadout.power(stats)+' · '+xp+' XP · '+word(...loadout.skills[stats.skill])+' · '+stats.cooldown+' s</p>'+nav(stock.aircraft[selected]?
          [order('choose',selected,word('Select','设为出战')),...(level<5?[order('upgrade',selected,word('Upgrade ','升级 ')+(fee-Math.min(fee/4,Math.floor(xp/5)))+' / '+level*2+' '+word('parts','零件'))]:[])]:
          [order('buy',selected,word('Buy ','购买 ')+money(aircraft))])+'</div></div>';
    }else{
      const all=Object.entries(catalog.items).filter(([id,item])=>{
        if(tier!=='all'&&item.tier!==Number(tier)) return false;
        if(search&&!label(item).toLowerCase().includes(search.toLowerCase())&&!id.includes(search.toLowerCase())) return false;
        if(section==='inventory') return Boolean(stock.items[id]);
        if(section==='recipes') return Boolean(item.recipe);
        return category==='all'||category==='equipment'&&item.mods||category==='supplies'&&item.pack||category==='skins'&&item.skin;
      });
      const presetPicker=section==='inventory'?'<div class="market-tools"><select id="gear-plan" aria-label="Loadout">'+
        ['fire','armor','agility','missile','budget'].map(key=>'<option value="'+key+'"'+(preset===key?' selected':'')+'>'+word(...(names[key]||['Budget','低成本']))+'</option>').join('')+
        '</select>'+order('save',preset,word('Save current','保存当前搭配'))+
        (stock.presets[preset]?order('apply',preset,word('Apply','套用'))+' '+esc(stock.presets[preset].map(survival.lootName).join(' / ')):'')+'</div>':'';
      const quantity='<label>'+word('Quantity ','数量 ')+'<input type="number" id="market-quantity" min="1" max="20" value="1"></label>';
      body=presetPicker+'<div class="market-tools"><label>'+word('Search ','搜索 ')+'<input type="search" id="market-search" value="'+esc(search)+'"></label>'+
        '<select id="market-tier" aria-label="Tier">'+['all','1','2','3','4','5'].map(v=>'<option value="'+v+'"'+(tier===v?' selected':'')+'>'+ (v==='all'?word('All tiers','全部品阶'):word('Tier ','品阶 ')+v)+'</option>').join('')+'</select>'+
        '<select id="market-sort" aria-label="Sort">'+[['tier','Rarity','稀有度'],['price','Price','售价'],['count','Owned','持有量']].map(([k,en,zh])=>'<option value="'+k+'"'+(sort===k?' selected':'')+'>'+word(en,zh)+'</option>').join('')+'</select>'+
        (section==='shop'?'<select id="market-category" aria-label="Category">'+[['all','All','全部'],['equipment','Equipment','装备'],['supplies','Supplies','补给'],['skins','Liveries','涂装']].map(([id,en,zh])=>
          '<option value="'+id+'"'+(category===id?' selected':'')+'>'+word(en,zh)+'</option>').join('')+'</select>'+quantity:section==='inventory'?quantity:'')+'</div>'+
        '<div class="market-list '+section+'">'+all.sort((a,b)=>sort==='count'?(stock.items[b[0]]||0)-(stock.items[a[0]]||0):b[1][sort]-a[1][sort]).map(([id,item])=>{
          const equipped=stock.fitted.includes(id),owned=stock.items[id]||0;
          if(section==='recipes')return flightDeck.recipe(id,item,model,esc,details(item.mods),order);
          const description=item.mods?details(item.mods):item.pack?word('Per purchase ','每份 ')+item.pack:word('Livery','机身涂装');
          const controls=section==='shop'?[order('buy',id,word('Buy ','购买 ')+money(item))]:
            item.mods?[order('toggle',id,equipped?word('Unequip','卸下'):word('Equip','装备')),order('protect',id,stock.locked.includes(id)?word('Unlock','解锁'):word('Protect','锁定')),order('sell',id,word('Sell','出售')),order('recycle',id,word('Recycle','拆解'))]:item.skin?[order('skin',id,word('Apply livery','应用涂装'))]:[];
          if(item.mods) controls.push('<button type="button" class="outline" data-compare="'+id+'">'+word('Compare','对比')+'</button>');
          const change=compare===id?difference(stock,id,word):'';
          return '<article class="market-entry" data-tier="'+item.tier+'">'+flightDeck.title(id,item,owned,esc)+(description?'<p>'+esc(description)+'</p>':'')+
            change+(controls.length?'<div class="market-actions">'+controls.join('')+'</div>':'')+'</article>';
        }).join('')+'</div>';
      if(!all.length) body+='<p class="modal-copy">'+word('No matching items.','没有符合条件的物品。')+'</p>';
    }
    const stats=loadout.combat(loadout.snapshot(stock));
    const fitted='<p class="route-copy">'+word('Equipped ','已装备 ')+stock.fitted.length+' / '+stats.slots+' · '+esc(stock.fitted.map(id=>label(catalog.items[id])).join(' / '))+'</p>'+
      Object.entries(stats.tags).filter(([,count])=>count>=2).map(([tag,count])=>'<p class="route-copy">'+word(...names[tag])+' '+count+' · '+esc(details(loadout.synergies[tag]))+'</p>').join('');
    return [word('Hangar','机库与仓库'),header+body+fitted+'<p class="account-status" role="status">'+esc(notice)+'</p>'+nav([
      finishButton(),...(stock.skin!=='default'?[order('skin','default',word('Default livery','默认涂装'))]:[])
    ])];
  }
  function difference(stock,id,word){
    const now=loadout.snapshot(stock),before=loadout.combat(now);
    const items=now.fitted.filter(mod=>mod!==id);
    if(!now.fitted.includes(id)){
      if(items.length===before.slots) items.pop();
      items.push(id);
    }
    const after=loadout.combat({...now,fitted:items});
    const changes=Object.keys(loadout.labels).filter(k=>before[k]!==after[k]).map(k=>word(...loadout.labels[k])+' '+Number(before[k].toFixed(3))+' → '+Number(after[k].toFixed(3)));
    return '<p>'+word('Preview · full slots replace the last item','预览 · 满槽时替换末位')+'<br>'+word('Power ','战力 ')+loadout.power(before)+' → '+loadout.power(after)+'<br>'+changes.join(' · ')+'</p>';
  }
  function drawPreview(){
    const preview=$('#aircraft-preview');
    if(!preview)return;
    const skin=previewSkin||account.inventory.hangar.skin||'default';
    const sprite=itemArt.aircraft(selected,loadout.skins[skin]);
    const paint=skin==='default'?textFor('Original','原色'):label(patrolCatalog.items[skin]);
    preview.dataset.aircraftId=selected;
    preview.setAttribute('aria-label',label(patrolCatalog.aircraft[selected])+' · '+paint);
    const c=preview.getContext('2d'),w=preview.width,h=preview.height;
    const glow=c.createRadialGradient(w/2,h/2,16,w/2,h/2,w/2);
    glow.addColorStop(0,'#413348');glow.addColorStop(1,'#191724');
    c.fillStyle=glow;c.fillRect(0,0,w,h);
    c.fillStyle='#c9acdb14';
    for(let x=w/2%28;x<w;x+=28)c.fillRect(x,0,1,h);
    for(let y=h/2%28;y<h;y+=28)c.fillRect(0,y,w,1);
    c.fillStyle='#b07c69';
    for(const dx of [-1,1])for(const dy of [-1,1]){
      const x=dx<0?w-14:14,y=dy<0?h-14:14;
      c.fillRect(x,y,dx*20,dy*3);c.fillRect(x,y,dx*3,dy*20);
    }
    // Rotate the same source pixels as the picker, with room for a full turn
    // at either zoom level. Nearest-neighbour sampling keeps the edges crisp.
    c.save();c.translate(w/2,h/2);c.rotate(angle);c.imageSmoothingEnabled=false;
    const size=6*zoom;
    c.drawImage(sprite,-15.5*size,-16*size,32*size,32*size);
    c.restore();
  }
  async function click(button){
    if(button.dataset.compare){compare=compare===button.dataset.compare?'':button.dataset.compare;ui.redraw('[data-compare="'+button.dataset.compare+'"]');return;}
    if(button.dataset.hangar){section=button.dataset.hangar;search='';notice='';tier='all';compare='';previewSkin='';ui.redraw('[data-hangar="'+section+'"]');return;}
    if(button.dataset.aircraft){selected=button.dataset.aircraft;ui.redraw('[data-aircraft="'+selected+'"]');return;}
    if(button.dataset.preview){
      const action=button.dataset.preview;
      if(action==='zoom') zoom=zoom===1?1.25:1;
      else angle+=(action==='left'?-1:1)*Math.PI/12;
      drawPreview();return;
    }
    const action=button.dataset.order,item=button.dataset.item;
    if(!action||busy) return;
    const quantity=((action==='buy'&&patrolCatalog.items[item]?.pack)||['sell','recycle'].includes(action))?clamp(Math.floor(Number($('#market-quantity')?.value)||1),1,20):1;
    if(['sell','recycle'].includes(action)){
      const spec=patrolCatalog.items[item],result=action==='sell'?Math.floor(spec.price*patrolCatalog.economy.sellRate)*quantity+textFor(' coins',' 金币'):spec.tier*quantity+textFor(' parts',' 零件');
      if(!window.confirm(textFor('Consume ','确认消耗 ')+quantity+' × '+label(spec)+' → '+result+'?')) return;
    }
    const signature=action+':'+item+':'+quantity;
    const requestId=retry?.signature===signature?retry.id:crypto.randomUUID();
    try{
      busy=true;notice='';ui.redraw();
      account.inventory=await account.request('/inventory',{method:'POST',data:{requestId,action,item,quantity}});
      Object.assign(account.profile,{coins:account.inventory.coins,diamonds:account.inventory.diamonds,parts:account.inventory.parts});
      notice=textFor('Updated','已更新');retry=null;await account.loadGoals().catch(()=>{});ui.refresh();
    }catch(error){
      notice=textFor(...(reasons[error.message]||['The requested operation is unavailable.','当前无法完成此操作。']));
      retry=error.message==='unreachable'?{signature,id:requestId}:null;
    }finally{busy=false;if(ui.view==='hangar') ui.redraw();}
  }
  document.addEventListener('change',event=>{
    if(event.target.id==='gear-plan'){preset=event.target.value;ui.redraw('#gear-plan');}
    if(event.target.id==='market-tier'){tier=event.target.value;ui.redraw('#market-tier');}
    if(event.target.id==='market-sort'){sort=event.target.value;ui.redraw('#market-sort');}
    if(event.target.id==='skin-picker'){previewSkin=event.target.value;event.target.previousElementSibling.outerHTML=itemArt.icon(previewSkin);drawPreview();}
    if(event.target.id==='market-category'){category=event.target.value;ui.redraw('#market-category');}
    if(event.target.id==='market-search'){search=event.target.value;ui.redraw('#market-search');}
  });
  return {contents,drawPreview,click};
})();
