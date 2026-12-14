'use strict';
const market4=(()=>{
  const word=(en,zh)=>textFor(en,zh);
  const groups={fire:['Firepower','火力'],armor:['Armor','重装'],missile:['Avionics','导弹与航电'],
    agility:['Agility','机动'],repair:['Recovery','恢复'],energy:['Energy','能量']};
  const codes={insufficient_coins:['Not enough coins.','金币不足。'],insufficient_diamonds:['Not enough diamonds.','钻石不足。'],
    insufficient_items:['Not enough available items.','可用物品不足。'],insufficient_parts:['Not enough parts.','装备零件不足。'],
    item_equipped:['Unequip this item first.','请先卸下这件装备。'],item_locked:['Unlock this item first.','请先解锁这件装备。'],
    upgrade_unavailable:['This item cannot be upgraded.','该物品无法继续升级。'],storage_full:['This entry is at its storage limit.','该物品已达到库存上限。'],
    already_owned:['Already purchased or unlocked.','已购买或解锁。'],no_slots:['No free equipment slot.','没有空余装备槽。'],
    offer_expired:['The daily offer changed. Reopen the shop for today’s list.','限时商品已刷新。请重新打开商店查看今日列表。'],
    offer_unavailable:['This aircraft is not in today’s offers.','此战机不在今日供货名单中。'],
    unreachable:['Connection interrupted. Retry the same action to reuse its order ID.','连接中断。重试同一操作会沿用原订单号。'],
    login_required:['Please sign in again.','请重新登录。'],order_pending:['An order is still pending.','订单仍在处理中。']};
  const navState={warehouseTab:'gear',shopTab:'aircraft',category:'all',sort:'tier',direction:-1,search:'',preset:'fire',compare:null,compareSide:null};
  const snapshots=new Map();
  let userKey=null,lock=false,lastOfferRefresh=0,menu=null;
  const isBusy=()=>lock||!!account.inventoryPending;
  const root=view=>document.querySelector('[data-market-screen="'+view+'"]');
  const label=entry=>word(entry.name,entry.zh);
  const gearLevel=(stock,id)=>stock.gearLevels?.[id]||1;
  const coins=amount=>amount+' '+word('coins','金币');
  const diamonds=amount=>amount+' '+word('diamonds','钻石');
  const upgradeLabel=fee=>word('Upgrade','升级')+' · '+coins(fee.coins)+' / '+fee.parts+' '+word('parts','零件');
  const details=mods=>Object.entries(mods||{}).map(([key,value])=>word(...(loadout.labels[key]||[key,key]))+' '+
    (value>0?'+':'')+(Number.isInteger(value)?value:Math.round(value*100)+'%')).join(' · ');
  const screenRoles={'account-warehouse':['Account warehouse','仓库'],shop:['Shop','商店']};
  function resetLocal(){
    const key=account.profile?.id??account.profile?.username??null;
    if(userKey===key)return;
    userKey=key;snapshots.clear();lastOfferRefresh=0;
    Object.assign(navState,{warehouseTab:'gear',shopTab:'aircraft',category:'all',sort:'tier',direction:-1,search:'',preset:'fire',compare:null,compareSide:null});
  }
  function wallet(model){
    return '<div class="market-wallet market4-wallet" aria-label="'+word('Account balances','账户余额')+'">'+
      [['coins','Coins','金币'],['diamonds','Diamonds','钻石'],['parts','Parts','零件']].map(([id,en,zh])=>
        '<strong>'+itemArt.icon(id)+'<span>'+word(en,zh)+'</span> '+(model[id]??0)+'</strong>').join('')+'</div>';
  }
  const option=(value,name,current,esc)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(name)+'</option>';
  function btn(action,id,title,esc,{disabled=false,currency='',side='',cls='outline'}={}){
    return '<button type="button" class="'+cls+'" data-market4="'+action+'" data-item="'+esc(id)+'"'+
      (currency?' data-currency="'+currency+'"':'')+(side?' data-gear-side-option="'+side+'"':'')+
      ' data-market-focus="'+action+':'+esc(id)+':'+currency+':'+side+'"'+(disabled?' disabled':'')+'>'+esc(title)+'</button>';
  }
  function tabs(name,choices,current,esc){
    return '<div class="market4-tabs" aria-label="'+esc(name)+'">'+choices.map(([id,label])=>
      '<button type="button" class="tab-button" aria-pressed="'+(current===id)+'" data-market4="tab" data-item="'+id+
      '" data-market-focus="tab:'+id+'">'+esc(label)+'</button>').join('')+'</div>';
  }
  function gearActions(model,id,side){
    const stock=model.hangar,already=stock.fitted.includes(id),locked=stock.locked.includes(id);
    const spare=Math.max(0,(stock.items[id]||0)-Number(already)),fitted=side==='fitted';
    const noSlots=stock.fitted.length>=patrolCatalog.aircraft[stock.active].slots;
    return [
      {action:'toggle',title:fitted?word('Unequip','卸下'):word('Equip','装备'),disabled:fitted?!already:already||noSlots||!spare},
      {action:'protect',title:locked?word('Unlock','解锁'):word('Protect','锁定'),disabled:false},
      {action:'sell',title:word('Sell','出售'),disabled:fitted||locked||!spare},
      {action:'recycle',title:word('Recycle','拆解'),disabled:fitted||locked||!spare},
      {action:'compare',title:word('Compare','对比'),disabled:false}
    ];
  }
  function comparePanel(model,esc){
    const id=navState.compare,item=patrolCatalog.items[id],stock=model.hangar;
    if(!item||!stock.items[id])return '';
    const snapshot=loadout.snapshot(stock),base=loadout.combat(snapshot);
    const fitted=base.slots>0&&(snapshot.fitted||[]).includes(id);
    const other=(snapshot.fitted||[]).filter(key=>key!==id);
    if(!fitted){
      if(other.length===base.slots)other.pop();
      other.push(id);
    }
    const after=loadout.combat({...snapshot,fitted:other});
    const changes=Object.keys(loadout.labels).filter(key=>typeof base[key]==='number'&&typeof after[key]==='number'&&base[key]!==after[key]);
    const fee=model.upgradeCosts?.[id];
    return '<section class="market4-comparison" aria-labelledby="gear-comparison" data-market-scroll="compare"><div><b id="gear-comparison">'+
      esc(label(item))+' · '+word('Loadout comparison','对比装备')+'</b><p>'+
      esc(fitted?word('Without this module','卸下后的预览'):word('With this module; if full, replaces the last slot in the preview only.','装上后的预览；槽位满时仅在预览中替换末位。'))+
      '</p><dl class="market4-statline">'+[['Power','战力',loadout.power(base),loadout.power(after)],...changes.map(key=>[...loadout.labels[key],
        Number(base[key].toFixed(3)),Number(after[key].toFixed(3))])].map(([en,zh,a,b])=>'<div><dt>'+esc(word(en,zh))+'</dt><dd>'+a+' → '+b+'</dd></div>').join('')+
      '</dl></div><div class="market4-comparison-actions">'+
      (fee?btn('upgrade',id,upgradeLabel(fee),esc,{disabled:model.coins<fee.coins||model.parts<fee.parts}):'')+
      btn('close-compare',id,word('Close comparison','关闭对比'),esc)+'</div></section>';
  }
  function gearTrigger(id,item,side,esc){
    return '<button type="button" class="market4-more" data-market4="context" data-item="'+esc(id)+'" data-gear-side-option="'+side+
      '" data-market-focus="context:'+esc(id)+':'+side+'" aria-label="'+esc(word('Actions for ','操作：')+label(item))+
      '" aria-haspopup="menu" aria-expanded="false">⋯</button>';
  }
  function renderGear(model,esc){
    const stock=model.hangar;
    const fitted=stock.fitted.filter(id=>patrolCatalog.items[id]?.mods);
    const plane=patrolCatalog.aircraft[stock.active];
    const term=navState.search.trim().toLocaleLowerCase();
    const spares=Object.entries(stock.items).flatMap(([id,count])=>{
      const item=patrolCatalog.items[id],remaining=count-Number(fitted.includes(id));
      return remaining>0&&item?.mods&&(!term||(label(item)+' '+id).toLocaleLowerCase().includes(term))?[[id,item,remaining]]:[];
    });
    spares.sort(([a,A,ac],[b,B,bc])=>{
      const mode=navState.sort;
      const cmp=mode==='name'?label(A).localeCompare(label(B)):mode==='tier'?A.tier-B.tier:mode==='level'?gearLevel(stock,a)-gearLevel(stock,b):ac-bc;
      return navState.direction*cmp||a.localeCompare(b);
    });
    const sort=(id,title)=>'<th scope="col" aria-sort="'+(navState.sort===id?(navState.direction===1?'ascending':'descending'):'none')+'">'+
      btn('sort',id,title,esc)+'</th>';
    const qty='<label>'+word('Quantity for a sale or recycle','出售／拆解数量')+
      '<input id="market4-quantity" data-market-focus="gear-quantity" data-market-preserve="quantity" min="1" max="20" type="number" value="1"></label>';
    const activePreset=stock.presets?.[navState.preset];
    const fittedRows=fitted.map((id,index)=>{
      const item=patrolCatalog.items[id];
      return '<li data-gear-row="'+esc(id)+'" data-gear-side="fitted"><span class="market4-slot">0'+(index+1)+'</span>'+
        itemArt.icon(id)+'<div><strong>'+esc(label(item))+'</strong><small>Lv.'+gearLevel(stock,id)+' · T'+item.tier+
        (stock.locked.includes(id)?' · '+word('Locked','已锁定'):'')+'</small></div>'+gearTrigger(id,item,'fitted',esc)+'</li>';
    }).join('');
    const itemRows=spares.map(([id,item,count])=>
      '<tr data-gear-row="'+esc(id)+'" data-gear-side="spare"><th scope="row"><div class="market4-item">'+itemArt.icon(id)+
      '<span><strong>'+esc(label(item))+'</strong><small>'+esc(details(item.mods))+'</small></span></div></th><td>T'+item.tier+
      '</td><td>Lv.'+gearLevel(stock,id)+'</td><td>'+count+'</td><td>'+
      (stock.locked.includes(id)?'<span class="market4-lock">'+word('Locked','已锁定')+'</span>':'')+gearTrigger(id,item,'spare',esc)+'</td></tr>').join('');
    return '<p class="market4-hint" id="market4-gear-hint">'+word('Right-click gear to open actions. Keyboard: use the menu key or Shift+F10. Touch: tap ⋯.',
      '右键装备查看操作。键盘按菜单键或 Shift+F10，触屏点 ⋯。')+'</p>'+
      '<div class="market4-warehouse" aria-describedby="market4-gear-hint">'+
      '<section class="market4-pane"><header><div><small>'+word('BAY / ACTIVE','机库 / 当前挂载')+'</small><h3>'+word('Equipped','已装备')+
      '</h3></div><b>'+fitted.length+' / '+plane.slots+'</b></header><p class="market4-active">'+esc(label(plane))+'</p>'+
      '<ul class="market4-equipped" data-market-scroll="equipped" tabindex="0">'+(fittedRows||'<li class="market4-empty">'+word('No equipment attached.','当前没有挂载装备。')+'</li>')+'</ul>'+
      '<div class="market4-preset"><label>'+word('Preset','搭配方案')+'<select id="market4-preset" data-market-focus="preset">'+
      ['fire','armor','agility','missile','budget'].map(id=>option(id,word(...(groups[id]||['Budget','低成本'])),navState.preset,esc)).join('')+
      '</select></label>'+btn('save',navState.preset,word('Save','保存'),esc)+btn('apply',navState.preset,word('Apply','套用'),esc,{disabled:!activePreset})+'</div></section>'+
      '<section class="market4-pane"><header><div><small>'+word('BAY / RESERVE','仓库 / 备件清单')+'</small><h3>'+word('Unequipped','未装备')+'</h3></div>'+
      '<b>'+spares.length+'</b></header><div class="market4-filters"><label>'+word('Find equipment','搜索装备')+
      '<input id="market4-search" data-market-focus="gear-search" type="search" value="'+esc(navState.search)+'"></label>'+qty+'</div>'+
      '<div class="market4-table" data-market-scroll="spares" tabindex="0"><table aria-label="'+word('Unequipped equipment','未装备清单')+'"><thead><tr>'+
      sort('name',word('Equipment','装备'))+sort('tier',word('Tier','品阶'))+sort('level',word('Level','等级'))+sort('count',word('Qty','数量'))+
      '<th scope="col"><span class="market4-sr">'+word('Actions','操作')+'</span></th></tr></thead><tbody>'+(itemRows||
      '<tr><td colspan="5" class="market4-empty">'+word('No unequipped equipment matches.','没有符合条件的未装备备件。')+'</td></tr>')+
      '</tbody></table></div></section></div>'+comparePanel(model,esc);
  }
  function renderWorkshop(model,esc){
    return '<p class="market4-hint">'+word('Recipes use unequipped and unlocked parts from your account. Open each ingredient for its sources.',
      '合成消耗仓库里未装备、未锁定的材料。展开每项材料可查看缺口与获取方式。')+'</p>'+
      '<div class="market-list recipes market4-recipes" data-market-scroll="recipes">'+Object.entries(patrolCatalog.items)
      .filter(([,item])=>item.recipe).map(([id,item])=>flightDeck.recipe(id,item,model,esc,details(item.mods),
        (a,b,c,d=false)=>btn(a,b,c,esc,{disabled:d}))).join('')+'</div>';
  }
  function renderShop(model,esc){
    const today=navState.shopTab==='aircraft';
    const header=tabs(word('Shop departments','商店分类'),[
      ['aircraft',word('Daily aircraft','每日战机')],['equipment',word('Equipment','装备')],['supplies',word('Supplies','补给')]
    ],navState.shopTab,esc);
    if(today){
      const offers=model.offers;
      const formatter=new Intl.DateTimeFormat(optionsLanguage()==='zh'?'zh-CN':'en',{hour:'2-digit',minute:'2-digit'});
      const reset=model.resetAt&&Number.isFinite(Date.parse(model.resetAt))?formatter.format(new Date(model.resetAt)):null;
      const text=reset?word('Resets daily at ','每天 ').concat(reset,word(' local time','（本地时间）刷新')):'';
      return header+'<div class="market4-section-head"><div><small>'+word('SUPPLY / DAILY ROSTER','补给处 / 每日轮换')+'</small>'+
        '<h3>'+word('Today’s aircraft','今日供货')+'</h3></div><span>'+esc(text)+'</span></div>'+
        '<p class="market4-hint">'+word('Each slot stays on the board after purchase until the next reset. New aircraft start at Lv.1.',
          '购入后该架战机会在今日列表显示「已购买」，下次刷新才会换位。新入库战机从 Lv.1 起步。')+'</p>'+
        '<div class="market4-offers" data-market-scroll="daily">'+(offers?.length?offers.map((offer,index)=>{
          const plane=patrolCatalog.aircraft[offer.id];if(!plane)return '';
          const id=esc(offer.id),bought=offer.purchased;
          const prices=[['coins',offer.coins,'金币',coins],['diamonds',offer.diamonds,'钻石',diamonds]];
          return '<article class="market4-offer" tabindex="-1" data-market-fallback="offer:'+id+'" data-daily-offer="'+id+'" data-sold="'+bought+'">'+
            '<header><small>'+word('SLOT','货位')+' / 0'+(index+1)+'</small><span>Lv.1</span></header>'+
            '<figure>'+itemArt.icon(offer.id)+'</figure><h4>'+esc(label(plane))+'</h4>'+
            '<p>'+esc(word(...(loadout.skills[plane.skill]||[plane.skill,plane.skill])))+'</p>'+
            (bought?'<strong class="market4-sold">'+word('Purchased','已购买')+'</strong>':
            '<div class="market4-prices">'+prices.filter(([,price])=>Number.isFinite(price)).map(([currency,price,,format])=>
              btn('buy',offer.id,format(price),esc,{currency,disabled:model[currency]<price,cls:currency==='coins'?'outline':'outline market4-diamond'})).join('')+'</div>')+'</article>';
        }).join(''):'<p class="market4-empty">'+(Array.isArray(offers)?
          word('No aircraft available today.','今日没有可购买的战机。'):
          word('Daily offers are unavailable. Reopen the shop to retry.','暂时无法加载今日供货，请重新打开商店。'))+'</p>')+'</div>';
    }
    const supplies=navState.shopTab==='supplies';
    const items=Object.entries(patrolCatalog.items).filter(([,item])=>supplies?item.pack:
      item.mods&&(navState.category==='all'||item.tag===navState.category));
    return header+'<div class="market4-section-head"><div><small>'+word('SUPPLY / INVENTORY','补给处 / 物资清单')+'</small><h3>'+
      (supplies?word('Flight supplies','飞行补给'):word('Equipment','装备'))+'</h3></div>'+
      (supplies?'<label>'+word('Packs','份数')+'<input id="market4-packs" data-market-focus="packs" data-market-preserve="packs" type="number" min="1" max="20" value="1"></label>':
        '<label>'+word('Effect','效果分类')+'<select id="market4-category" data-market-focus="effect">'+
        option('all',word('All effects','全部效果'),navState.category,esc)+Object.entries(groups).map(([id,entry])=>option(id,word(...entry),navState.category,esc)).join('')+'</select></label>')+'</div>'+
      '<div class="market4-stock" data-market-scroll="goods">'+(items.length?items.sort(([a,A],[b,B])=>A.tier-B.tier||label(A).localeCompare(label(B))).map(([id,item])=>
        '<article tabindex="-1" data-market-fallback="stock:'+esc(id)+'"><div class="market4-item">'+itemArt.icon(id)+'<span><strong>'+esc(label(item))+'</strong><small>'+
        esc(supplies?word('Per pack ×','每份 ×')+item.pack:details(item.mods))+'</small></span></div>'+
        '<small>'+word('Owned ','已持有 ')+(model.hangar.items[id]||0)+'</small>'+
        btn('buy',id,coins(item.price),esc,{disabled:model.coins<item.price})+'</article>').join(''):
        '<p class="market4-empty">'+word('No items in this category.','这一分类暂无物品。')+'</p>')+'</div>';
  }
  function optionsLanguage(){return typeof options!=='undefined'?options.language:'zh';}
  function contents(view,{word,esc,nav,finishButton}){
    resetLocal();
    const [en,zh]=screenRoles[view],model=account.inventory;
    if(!model)return [word(en,zh),'<p class="market4-empty">'+word('Sign in to use your account inventory.','登录后可使用账号仓库。')+'</p>'+nav([finishButton()])];
    const workshop=navState.warehouseTab==='recipes';
    const body=view==='shop'?renderShop(model,esc):tabs(word('Warehouse departments','仓库分类'),[
      ['gear',word('Equipment','装备清单')],['recipes',word('Recipes','合成图鉴')]
    ],navState.warehouseTab,esc)+(workshop?renderWorkshop(model,esc):renderGear(model,esc));
    return [word(en,zh),'<div class="market4-shell" data-market-screen="'+view+'">'+wallet(model)+body+
      '<div id="market4-menu" class="market4-context" role="menu" hidden></div></div>'+nav([finishButton()])];
  }
  function beforeDraw(view){
    const el=root(view);
    if(!el)return;
    const dialog=el.closest('dialog');
    const focused=menu?.anchor||document.activeElement;
    const controls=Array.from(el.querySelectorAll('[data-market-preserve]'),e=>[e.dataset.marketPreserve,e.value]);
    const panes=Array.from(el.querySelectorAll('[data-market-scroll]'),e=>[e.dataset.marketScroll,e.scrollTop,e.scrollLeft]);
    const opened=Array.from(el.querySelectorAll('[data-recipe] details[open]'),e=>[e.closest('[data-recipe]').dataset.recipe,e.dataset.material]);
    const row=focused?.closest?.('[data-gear-row]');
    const index=row?Array.from(el.querySelectorAll('[data-gear-side="'+row.dataset.gearSide+'"]')).indexOf(row):-1;
    snapshots.set(view,{panes,controls,opened,focus:el.contains(focused)?focused.dataset.marketFocus:null,
      rowSide:row?.dataset.gearSide,rowId:row?.dataset.gearRow,index,card:focused?.closest?.('[data-market-fallback]')?.dataset.marketFallback,
      recipe:focused?.closest?.('[data-recipe]')?.dataset.recipe,page:dialog?.scrollTop??0});
    if(menu)closeMenu(false);
  }
  function afterDraw(view){
    const el=root(view);
    if(!el)return;
    const memo=snapshots.get(view);
    if(memo){
      const dialog=el.closest('dialog');
      for(const [id,v] of memo.controls){
        const field=el.querySelector('[data-market-preserve="'+id+'"]');
        if(field)field.value=v;
      }
      for(const [recipe,material] of memo.opened){
        const item=el.querySelector('[data-recipe="'+recipe+'"] [data-material="'+material+'"]');
        if(item)item.open=true;
      }
      for(const [id,top,left] of memo.panes){
        const pane=el.querySelector('[data-market-scroll="'+id+'"]');
        if(pane){pane.scrollTop=top;pane.scrollLeft=left;}
      }
      if(dialog)dialog.scrollTop=memo.page;
      if(memo.focus){
        let focus=Array.from(el.querySelectorAll('[data-market-focus]')).find(e=>e.dataset.marketFocus===memo.focus&&!e.disabled);
        if(!focus&&memo.rowSide){
          const choices=el.querySelectorAll('[data-gear-side="'+memo.rowSide+'"] [data-market4="context"]');
          focus=Array.from(el.querySelectorAll('[data-market4="context"]')).find(e=>e.dataset.item===memo.rowId)||
            choices[Math.max(0,Math.min(memo.index,choices.length-1))]||el.querySelector('[data-market-scroll="spares"]');
        }
        if(!focus&&memo.card)focus=Array.from(el.querySelectorAll('[data-market-fallback]')).find(e=>e.dataset.marketFallback===memo.card);
        if(!focus&&memo.recipe)focus=Array.from(el.querySelectorAll('[data-recipe]')).find(e=>e.dataset.recipe===memo.recipe)?.querySelector('summary');
        focus?.focus({preventScroll:true});
      }
    }
    if(view==='shop'&&account.inventory&&!isBusy()&&Date.now()-lastOfferRefresh>30000&&
      (!Array.isArray(account.inventory.offers)||Date.parse(account.inventory.resetAt)<=Date.now())){
      lastOfferRefresh=Date.now();
      account.loadInventory().then(()=>{if(ui.view==='shop')ui.redraw();}).catch(()=>{});
    }
  }
  async function submit({action,item,quantity=1,aircraft,currency},confirmation){
    if(isBusy())return false;
    const view=ui.view;
    lock=true;
    let committed=false;
    try{
      if(confirmation&&!(await pilotDialogs.confirm(confirmation)))return false;
      if(ui.view!==view||!account.profile)return false;
      await account.mutateInventory({action,item,quantity,aircraft,currency});
      committed=true;
      pilotDialogs.notice(word('Inventory updated.','库存已更新。'),{tone:'good'});
      account.loadGoals().catch(()=>{});
      return true;
    }catch(error){
      pilotDialogs.notice(word(...(codes[error.message]||['That operation is unavailable.','当前无法完成此操作。'])),{tone:'danger'});
      if(action==='buy'&&currency&&['offer_expired','offer_unavailable','already_owned'].includes(error.message)){
        await account.loadInventory().catch(()=>{});
        if(ui.view===view)ui.redraw();
      }
      return false;
    }finally{
      lock=false;
      if(committed){
        ui.refresh();
        if(ui.view===view)ui.redraw();
      }
    }
  }
  function confirmation(title,body,destructive=false){
    return {title,body,confirm:word('Confirm','确认'),cancel:word('Cancel','取消'),destructive};
  }
  function closeMenu(refocus=true){
    if(!menu)return;
    const {popup,anchor}=menu;menu=null;
    popup.hidden=true;anchor.setAttribute('aria-expanded','false');
    if(refocus&&anchor.isConnected)anchor.focus({preventScroll:true});
  }
  function positionMenu(popup,anchor,x,y){
    const ref=anchor.getBoundingClientRect(),bounds=popup.getBoundingClientRect();
    popup.style.left=Math.max(8,Math.min(x??ref.left,innerWidth-bounds.width-8))+'px';
    popup.style.top=Math.max(8,Math.min(y??ref.bottom,innerHeight-bounds.height-8))+'px';
  }
  function context(anchor,x,y){
    if(!anchor||isBusy()||!account.inventory)return;
    const popup=root('account-warehouse')?.querySelector('#market4-menu');
    const {item:id,gearSideOption:side}=anchor.dataset;
    if(!popup||!patrolCatalog.items[id]?.mods)return;
    closeMenu(false);
    popup.replaceChildren(...gearActions(account.inventory,id,side).map(entry=>{
      const e=document.createElement('button');
      e.type='button';e.setAttribute('role','menuitem');e.dataset.market4=entry.action;
      e.dataset.item=id;e.dataset.gearSideOption=side;e.textContent=entry.title;e.disabled=entry.disabled;e.tabIndex=-1;
      return e;
    }));
    popup.setAttribute('aria-label',word('Actions for ','操作：')+label(patrolCatalog.items[id]));
    popup.hidden=false;anchor.setAttribute('aria-expanded','true');
    positionMenu(popup,anchor,x,y);
    menu={popup,anchor};
    popup.querySelector('button:not([disabled])')?.focus({preventScroll:true});
  }
  function desiredQuantity(action,model,id,side){
    if(action==='buy'&&patrolCatalog.items[id]?.pack)return Math.max(1,Math.min(20,Math.trunc(Number($('#market4-packs')?.value)||1)));
    if(side==='spare'&&['sell','recycle'].includes(action)){
      const n=(model.hangar.items[id]||0)-Number(model.hangar.fitted.includes(id));
      return Math.max(1,Math.min(n,20,Math.trunc(Number($('#market4-quantity')?.value)||1)));
    }
    return 1;
  }
  async function click(button){
    const {market4:action,item:id,currency,gearSideOption:side}=button.dataset;
    const view=ui.view,model=account.inventory;
    if(!model||!screenRoles[view]||button.disabled)return;
    if(action==='context'){context(button);return;}
    if(menu)closeMenu();
    if(action==='tab'){
      if(view==='shop')navState.shopTab=id;
      else navState.warehouseTab=id;
      ui.redraw('[data-market-focus="tab:'+id+'"]');return;
    }
    if(action==='sort'){
      if(navState.sort===id)navState.direction*=-1;
      else{navState.sort=id;navState.direction=id==='name'?1:-1;}
      ui.redraw();return;
    }
    if(action==='compare'){
      navState.compare=id;navState.compareSide=side;ui.redraw();
      document.querySelector('.market4-comparison')?.scrollIntoView({block:'nearest'});
      return;
    }
    if(action==='close-compare'){
      const side=navState.compareSide;navState.compare=null;navState.compareSide=null;
      ui.redraw(side?'[data-market-focus="context:'+id+':'+side+'"]':null);return;
    }
    if(isBusy()||!['toggle','protect','sell','recycle','buy','upgrade','craft','save','apply'].includes(action))return;
    const item=patrolCatalog.items[id]||patrolCatalog.aircraft[id];
    const quantity=desiredQuantity(action,model,id,side);
    let confirm;
    if(['sell','recycle'].includes(action)){
      const outcome=action==='sell'?coins(Math.floor(item.price*patrolCatalog.economy.sellRate)*quantity):
        item.tier*quantity+' '+word('parts','零件');
      confirm=confirmation(action==='sell'?word('Sell spare equipment?','出售闲置装备？'):word('Recycle spare equipment?','拆解闲置装备？'),
        quantity+' × '+label(item)+' → '+outcome,true);
    }
    if(action==='buy'){
      const daily=model.offers?.find(offer=>offer.id===id);
      const price=daily?daily[currency]:item.price*quantity;
      if(!Number.isFinite(price)||daily?.purchased)return;
      confirm=confirmation(word('Confirm purchase','确认购买'),label(item)+(quantity>1?' × '+quantity:'')+' · '+(currency==='diamonds'?diamonds(price):coins(price)));
    }
    if(action==='upgrade'){
      const fee=model.upgradeCosts?.[id];if(!fee)return;
      confirm=confirmation(word('Upgrade equipment?','升级装备？'),label(item)+' · '+upgradeLabel(fee));
    }
    await submit({action,item:id,currency,quantity},confirm);
  }
  document.addEventListener('contextmenu',event=>{
    const row=event.target.closest?.('[data-gear-row]');
    if(!row?.closest('[data-market-screen="account-warehouse"]'))return;
    event.preventDefault();context(row.querySelector('[data-market4="context"]'),event.clientX,event.clientY);
  });
  document.addEventListener('pointerdown',event=>{
    if(menu&&!menu.anchor.isConnected)closeMenu(false);
    if(menu&&!menu.popup.contains(event.target)&&!menu.anchor.contains(event.target))closeMenu(false);
  });
  document.addEventListener('keydown',event=>{
    if(menu&&!menu.anchor.isConnected)closeMenu(false);
    if(menu){
      const keys=['Escape','ArrowDown','ArrowUp','Home','End','Tab'];
      if(!keys.includes(event.key))return;
      if(event.key==='Tab'){closeMenu();return;}
      event.preventDefault();event.stopImmediatePropagation();
      if(event.key==='Escape'){closeMenu();return;}
      const items=Array.from(menu.popup.querySelectorAll('button:not([disabled])'));
      const now=items.indexOf(document.activeElement);
      const next=event.key==='Home'?0:event.key==='End'?items.length-1:
        (now+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
      items[next]?.focus({preventScroll:true});return;
    }
    if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
      const row=event.target.closest?.('[data-gear-row]');
      if(!row?.closest('[data-market-screen="account-warehouse"]'))return;
      event.preventDefault();event.stopImmediatePropagation();
      context(row.querySelector('[data-market4="context"]'));
    }
  },true);
  document.addEventListener('scroll',event=>{
    if(!menu||!(event.target===document||event.target.contains?.(menu.anchor)))return;
    const {anchor,popup}=menu,ref=anchor.getBoundingClientRect();
    const containers=[anchor.closest('[data-market-scroll]'),anchor.closest('dialog')].filter(Boolean);
    if(!anchor.isConnected||ref.bottom<=0||ref.top>=innerHeight||containers.some(el=>{
      const b=el.getBoundingClientRect();return ref.bottom<=b.top||ref.top>=b.bottom;
    })){closeMenu(false);return;}
    positionMenu(popup,anchor);
  },true);
  document.addEventListener('change',event=>{
    if(!event.target.closest?.('.market4-shell'))return;
    const field=event.target;
    if(field.id==='market4-category')navState.category=field.value;
    else if(field.id==='market4-preset')navState.preset=field.value;
    else if(field.id==='market4-search')navState.search=field.value;
    else return;
    ui.redraw();
  });
  return {contents,beforeDraw,afterDraw,click,wallet,submit,confirmation,gearActions,details,coins,diamonds,upgradeLabel,isBusy};
})();
