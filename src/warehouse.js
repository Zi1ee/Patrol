'use strict';
// View only: selected slot and confirmation are private to this paused session.
const warehouse=(()=>{
  const word=(en,zh)=>textFor(en,zh),name=survival.lootName,icon=itemArt.icon;
  let selected=0,tab='gear',pending=null,feedback='';
  function reset(page='gear'){
    tab=page;pending=null;feedback='';
    const s=game.run.expedition;
    selected=Math.max(0,s.cargo.findIndex((id,i)=>fieldBay.related(s,i).some(x=>x.ready)));
    if(!selected&&s.cargo[0]==='parts')selected=Math.max(0,s.cargo.findIndex(id=>id!=='parts'));
  }
  function prompt(q){
    const s=game.run.expedition;
    if(q.kind==='expand')return word('Expand to ','扩容至 ')+(s.capacity+4)+word(' slots',' 格');
    if(q.kind==='buy')return word(...q.offer.title)+' +'+q.gain;
    if(q.kind==='discard')return word('Discard ','丢弃 ')+name(q.id)+' #'+(q.slot+1);
    if(q.kind==='upgrade')return name(q.id)+' #'+(q.slot+1)+' → +'+(q.rank+1);
    return name(s.cargo[q.slot])+' #'+(q.slot+1)+' + '+name(q.other)+' #'+(q.mate+1)+' → '+name(q.id);
  }
  function content({esc,button,nav}){
    const r=game.run,s=r.expedition;
    const cand=pending===null?null:fieldBay.quote(r,pending);
    const balance=word('Run credits','局内积分');
    const pay=q=>q.cost?' · '+q.cost+' '+word('CR','分'):word(' · Free',' · 免费');
    const order=(code,label,cls='outline',disabled='')=>{
      const q=fieldBay.quote(r,code);
      const short=q?.cost>s.credits&&q.gain!==0&&!disabled&&!(q.kind==='expand'&&s.capacity===survival.rules.maxCargo);
      const why=!q?.ok?(disabled||(short?word('Need ','需 ')+q.cost+word(' CR',' 分'):word('At cap','已达上限'))):'';
      return '<button type="button" class="'+cls+'" data-bay-action="'+code+'"'+(q?.ok?'':' disabled')+'>'+
        esc(why?(short?label+' · '+why:why):label+pay(q))+'</button>';
    };
    const tabButton=(id,label)=>'<button type="button" class="tab-button" data-bay-tab="'+id+'" aria-pressed="'+(id===tab)+'">'+label+'</button>';
    let html='<div id="field-bay"><div class="bay-top">'+
      '<div>'+tabButton('gear',word('Warehouse','局内仓库'))+tabButton('shop',word('Resupply','补给商店'))+'</div>'+
      '<span>'+balance+' <b>'+s.credits+'</b> · '+word('This flight only','仅本局')+'</span></div>';
    if(cand){
      const loss=cand.kind==='discard'?word('The item and its field bonuses will be lost.','这件物品和它的局内加成都将消失。'):
        cand.kind==='craft'?word('Consumes both items and their upgrades. The product starts at +2.','消耗以上两件装备及其强化，成品自带 +2 强化。'):
        word('Only this flight is affected. No account currency is spent.','仅在本局生效，不扣除账号金币或钻石。');
      html+='<section class="bay-confirm" aria-live="polite"><h3>'+esc(prompt(cand))+'</h3><p>'+loss+'</p><p>'+balance+
        ' <strong>'+s.credits+' → '+(s.credits-cand.cost)+'</strong></p><div class="bay-confirm-buttons">'+
        '<button type="button" class="outline" data-bay-cancel>'+word('Cancel','取消')+'</button>'+
        '<button type="button" class="solid" data-bay-confirm>'+word('Confirm','确认')+esc(pay(cand))+'</button></div></section>';
    }else if(tab==='shop'){
      html+='<div class="bay-shop">'+fieldBay.shop.map(offer=>{
        const q=fieldBay.quote(r,offer.id);
        return '<article>'+icon(offer.icon)+'<div><strong>'+word(...offer.title)+'</strong><small>'+word('On board ','已有 ')+q.count+' / '+q.cap+'</small></div>'+
          order(offer.id,word('Buy +','购买 +')+q.gain,'solid')+'</article>';
      }).join('')+'</div><p class="bay-note">'+
        word('A partial refill still costs the listed price. Use ','不足一组按剩余容量补充，价格不变。按 ')+
        esc(formatKey(options.keys.repair))+word(' to use a health kit. Purchased supplies cannot be carried into the hangar.',' 使用血包，购买的补给不带回机库。')+'</p>';
    }else{
      const slot=selected,id=s.cargo[slot],rank=s.ranks[slot]||0;
      html+='<div class="bay-grid"><div><div class="bay-head"><strong>'+word('Cargo ','仓位 ')+s.cargo.length+' / '+s.capacity+'</strong>'+
        order(-5,word('Expand +4','扩容 +4'))+'</div><div class="bay-slots">'+
        Array.from({length:s.capacity},(_,i)=>{
          const key=s.cargo[i],label=String(i+1).padStart(2,'0');
          return !key?'<span class="empty">'+label+'</span>':'<button type="button" aria-pressed="'+(i===slot)+'" data-bay-slot="'+i+'">'+
            '<small>'+label+(s.ranks[i]?' · +'+s.ranks[i]:'')+'</small>'+icon(key)+'<span>'+esc(name(key))+'</span></button>';
        }).join('')+'</div></div><section class="bay-detail">';
      if(id){
        const links=fieldBay.related(s,slot);
        const stats=Object.entries(patrolCatalog.items[id]?.mods||{}).map(([key,value])=>word(...loadout.labels[key])+
          (value>0?' +':' ')+Number((value*fieldBay.rankFactor(rank||1)).toFixed(3))).join(' · ');
        html+='<h3>'+icon(id)+esc(name(id))+(rank?' +'+rank:'')+'</h3><p>'+
          (id==='parts'?word('Extract for crafting in the hangar.','撤离带回，用于机库内的装备合成。'):
            word(rank?'Field bonus: ':'First upgrade: ',rank?'局内加成：':'首次强化：')+esc(stats))+'</p>'+
          '<div class="bay-actions">'+(id==='parts'?'':order(-10-slot,word('Upgrade +1','强化 +1'),'solid',rank>=4?word('Max +4','已满级 +4'):''))+
          order(-30-slot,word('Discard','丢弃'))+'</div>';
        if(links.length)html+='<h4>'+word('Field recipes','局内合成')+'</h4>'+links.map(x=>{
          const count=s.cargo.filter(k=>k===x.other).length;
          return '<article class="bay-recipe">'+icon(x.id)+'<div><strong>'+esc(name(x.id))+'</strong><small>'+
            esc(name(id))+' 1/1 · '+esc(name(x.other))+' '+count+'/1</small></div>'+
            order(x.code,word('Craft','合成'),'outline',word('Missing: ','缺 ')+name(x.other)+' ×1')+'</article>';
        }).join('');
        else if(id!=='parts')html+='<p>'+word('No further recipe for this item.','没有使用此装备的进阶配方。')+'</p>';
      }else html+='<p>'+word('Fly near purple crates to fill a slot.','靠近紫色补给箱自动拾取物品。')+'</p>';
      html+='</section></div><p class="bay-note">'+word('Upgrade up to +4. Crafting consumes two items. Extract to keep base gear; upgrades and slots reset.','可强化至 +4。合成消耗两件材料；撤离只带回基础物品，强化与扩容仅本局有效。')+'</p>';
    }
    const budget=fieldBay.budget(s.stage), next=fieldBay.budget(s.stage+1);
    const stage=(s.stage<4?word(' · Next stage +',' · 下一阶段 +')+next.stage:'');
    html+='<p class="bay-feedback" role="status">'+esc(feedback||
      word('Pickup +','拾取 +')+budget.pickup+word(' / item · Kill +',' 分 / 件 · 击毁 +')+budget.kill+stage+
      word('. No permanent currency.','。仅本局积分。'))+'</p></div>';
    return [word('Flight paused · Cargo','飞行暂停 · 仓库与补给'),html+nav([button('back',word('Back','返回')),button('resume',word('Resume flight','继续飞行'),'solid')])];
  }
  function click(b,draw){
    const r=game.run,s=r.expedition,d=b.dataset;
    if(game.phase!=='paused'||!fieldBay.enabled(r))return false;
    let focus='';
    if(d.bayTab!==undefined){
      tab=d.bayTab;pending=null;feedback='';focus='[data-bay-tab="'+tab+'"]';
    }else if(d.baySlot!==undefined){
      selected=Number(d.baySlot);pending=null;feedback='';focus='[data-bay-slot="'+selected+'"]';
    }else if(d.bayAction!==undefined){
      pending=Number(d.bayAction);feedback='';focus='[data-bay-cancel]';
    }else if(d.bayConfirm!==undefined||d.bayCancel!==undefined){
      const q=fieldBay.quote(r,pending);pending=null;
      if(q&&d.bayConfirm!==undefined){
        const summary=prompt(q);
        if(fieldBay.submit(r,q.code)){
          feedback=word('Done · ','已完成 · ')+summary;
          if(q.kind==='craft')selected=s.cargo.length-1;
          else selected=clamp(selected,0,Math.max(0,s.cargo.length-1));
          game.playCue('select');
        }else feedback=word('Unavailable. No charge.','操作不可用，未扣分。');
      }
      focus=tab==='gear'&&s.cargo.length?'[data-bay-slot="'+selected+'"]':'[data-bay-tab="'+tab+'"]';
    }else return false;
    draw(focus);
    const current=document.querySelector(focus);
    current?.scrollIntoView({block:'nearest'});
    return true;
  }
  return {content,click,reset};
})();
