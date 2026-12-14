'use strict';
// Keep account mailbox state out of FlightDeck and away from local/browser
// storage. The authorized local game server owns every read flag.
const pilotHub=(()=>{
  let pilot='',level=0,highestToast=0,model=null, selected='',pending=null,fault='',stamp=0;
  const reads=new Set();
  const pnum=(n,otherwise=0)=>Number.isFinite(Number(n))?Math.max(0,Math.floor(Number(n))):otherwise;
  const t=(e,z)=>textFor(e,z);
  const title=m=>t(m.titleEn||m.title,m.title),body=m=>t(m.bodyEn||m.body,m.body);
  function top(){
    const desk=$('#pilot-tools'),p=account.profile;
    if(!desk)return;
    const shown=!!p&&game.phase==='menu';
    desk.hidden=!shown;
    if(!shown)return;
    const wallet=account.inventory||p;
    for(const [key,en,zh] of [['coins','Coins','金币'],['diamonds','Diamonds','钻石']]){
      const b=$('#pilot-'+key),label=t(en,zh),n=pnum(wallet[key]??p[key]);
      b.innerHTML=itemArt.icon(key)+'<span>'+n.toLocaleString(options.language==='zh'?'zh-CN':'en')+'</span>';
      b.title=label;b.setAttribute('aria-label',label+' '+n);
    }
    const mail=$('#pilot-mail'),unread=pnum(model?.unread),label=t('Mailbox','邮件');
    mail.innerHTML=itemArt.icon('mail')+(unread?'<span class="pilot-unread">'+(unread>99?'99+':unread)+'</span>':'');
    mail.title=label;mail.setAttribute('aria-label',label+(unread?' · '+unread+t(' unread',' 封未读'):''));
    const name=$('#pilot-name'),badge=document.createElement('span'),value=document.createElement('span');
    badge.className='pilot-level';badge.textContent='Lv.'+pnum(p.level,1);
    value.className='pilot-username';value.textContent=p.username;
    name.title=t('Pilot profile','飞行员资料');name.replaceChildren(badge,value);
  }
  function sync(){
    const who=String(account.profile?.username??''),n=pnum(account.profile?.level,1);
    if(who!==pilot){
      ++stamp;pilot=who;level=n;highestToast=n;model=null;selected='';pending=null;fault='';reads.clear();
      if(who)load();
    }else if(who&&n!==level){
      const old=level;level=n;
      if(n>old&&n>highestToast){
        highestToast=n;
        pilotDialogs.notice(t('Pilot promoted to Lv.','飞行员升至 Lv.')+n,{tone:'level',
          detail:t('Your new rank is on your profile. Its explanation is in Mail.','新等级已显示在飞行员资料，升级说明可在邮件查看。')});
      }
      load();
    }
    top();
  }
  async function load(){
    if(!pilot||pending)return;
    const expected=stamp;
    fault='';
    pending=account.request('/mailbox')
      .then(next=>{
        if(expected!==stamp)return;
        model={messages:Array.isArray(next?.messages)?next.messages:[],unread:pnum(next?.unread)};
      }).catch(()=>{
        if(expected===stamp)fault=t('Could not load the mailbox. Try again.','邮件读取失败，请重试。');
      }).finally(()=>{
        if(expected!==stamp)return;
        pending=null;top();
        if(ui.view==='mailbox')ui.redraw(selected?'[data-mail-id="'+CSS.escape(selected)+'"]':undefined);
      });
    return pending;
  }
  function open(){
    sync();load();
  }
  async function message(id){
    if(!pilot||!model)return;
    const msg=model.messages.find(x=>x.id===id);
    if(!msg)return;
    selected=id;ui.redraw('[data-mail-id="'+CSS.escape(id)+'"]');
    if(msg.read||reads.has(id))return;
    const handle=pilot+'\n'+id,expected=stamp;
    reads.add(id);
    try{
      await account.request('/mailbox/'+encodeURIComponent(id)+'/read',{method:'PUT'});
      if(expected!==stamp)return;
      model.messages=model.messages.map(m=>m.id===id?{...m,read:true}:m);
      model.unread=model.messages.filter(m=>!m.read).length;
      top();
      if(ui.view==='mailbox')ui.redraw('[data-mail-id="'+CSS.escape(selected)+'"]');
    }catch(e){
      if(expected===stamp)pilotDialogs.notice(t('Mail was not marked as read.','未能标记邮件为已读。'),{tone:'danger'});
    }finally{if(pilot+'\n'+id===handle&&expected===stamp)reads.delete(id);}
  }
  function currency(which,{esc,nav,button,finishButton}){
    const coins=which==='coins',wallet=account.inventory||account.profile||{};
    const name=coins?t('Coins','金币'):t('Diamonds','钻石'),qty=pnum(wallet[which]);
    const gets=coins?[
      t('First campaign clears, chapter rewards, and first three-star clears.','首次通过关卡、章节通关奖励、首次三星。'),
      t('Verified Survival extraction with new rewards. Repeated starter practice does not pay.','通过正式结算的生存撤离，反复使用新手配置刷首局奖励无效。'),
      t('Claim goals that display coins, or sell unused equipment from your account warehouse.','领取标注金币的成就或任务奖励；也可出售账号仓库未装备的装备。')]:[
      t('Chapter clears and first three-star campaign clears.','首次三星和章节通关奖励。'),
      t('Extract and settle a Survival sortie with at least four opponent defeats.','正式生存对局中击毁至少四架敌机并成功撤离。'),
      t('Claim the achievements and tasks that list diamonds as rewards.','领取奖励中明确标注钻石的成就和任务。')];
    const spend=coins?[
      t('Daily aircraft offers and equipment or supplies in the Shop.','商店中每日上架的战机、装备和补给。'),
      t('Aircraft and gear upgrades, and permanent recipes in the account warehouse.','战机与装备升级，以及账号仓库的永久合成。')]:[
      t('Offered aircraft that have a diamond price.','商店中标有钻石价格的每日战机。'),
      t('Skins and chroma for an owned aircraft in the Hangar. Preview is free.','在机库逐架解锁涂装和炫彩，预览不收费。')];
    const list=items=>'<ul>'+items.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>';
    return [name,'<section class="currency-guide"><div class="currency-balance">'+itemArt.icon(which)+'<strong>'+qty+'</strong>'+
      '<span>'+esc(t('Account balance','账号余额'))+'</span></div><div class="currency-columns"><section><h3>'+
      esc(t('Earn it','获得途径'))+'</h3>'+list(gets)+'</section><section><h3>'+esc(t('Spend it','可以用来'))+'</h3>'+
      list(spend)+'</section></div><p>'+esc(t('Run credits are separate and expire after the flight.','生存局内积分是另一种资源，当局结束后清空。'))+'</p></section>'+
      nav([finishButton(),button('achievements',t('Rewards','成就与任务')),button(coins?'shop':'hangar',coins?t('Shop','商店'):t('Hangar','机库'),'solid')])];
  }
  function mailbox({esc,nav,button,finishButton}){
    let html='<section class="pilot-mailbox">';
    if(!model){
      html+='<p role="status">'+esc(fault||t('Loading your mail…','正在读取邮件…'))+'</p>';
      if(fault)html+=button('mail-retry',t('Retry','重试'));
    }else if(!model.messages.length)html+='<p>'+esc(t('Your inbox is empty.','暂时没有邮件。'))+'</p>';
    else{
      html+='<nav class="mail-list" aria-label="'+t('Messages','邮件列表')+'">'+model.messages.map(m=>{
        const group=m.kind==='level'||m.kind==='level-up'?t('Pilot rank','飞行员晋级'):t('Release notice','版本公告');
        return '<button type="button" data-mail-id="'+esc(m.id)+'" class="mail-row" aria-pressed="'+(selected===m.id)+'" data-unread="'+!m.read+
          '"><small>'+esc(group+(m.read?'':' · '+t('New','未读')))+'</small><strong>'+esc(title(m))+'</strong></button>';
      }).join('')+'</nav>';
      const m=model.messages.find(v=>v.id===selected);
      html+='<article class="mail-reader" aria-live="polite">'+(m?'<h3>'+esc(title(m))+'</h3><p>'+esc(body(m))+'</p>':
        '<p>'+esc(t('Choose a message to read it.','选择一封邮件查看内容。'))+'</p>')+'</article>';
    }
    return [t('Mailbox','邮件'),html+'</section>'+nav([finishButton()])];
  }
  return {sync,open,load,message,contents:(view,context)=>view==='mailbox'?mailbox(context):currency(view,context)};
})();
