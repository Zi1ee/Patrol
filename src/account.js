'use strict';
const account=(()=>{
  const online=/^https?:$/.test(location.protocol)&&location.pathname==='/';
  const api={online,goals:null,profile:null,campaign:null,campaignMessage:'',inventory:null,expedition:null,survivalMessage:''};
  Object.defineProperty(api,'locked',{get:()=>online&&!api.profile});
  let session=null,formMode='register',pending=false,errorCode='',timer=0,lastSaved='',updates=Promise.resolve();
  let memory=null,goalTab='all',claiming=false,goalMessage='',saveState='',revision=0;
  const messages={
    build_changed:['The game was updated. Start a new flight.','游戏版本已更新，请重新出击。'],
    invalid_username:['Use 3–24 letters, digits or underscores.','用户名使用 3–24 个字母、数字或下划线。'],
    invalid_password:['Use a password with at least 8 characters and at most 72 UTF-8 bytes.','密码至少 8 个字符，UTF-8 编码最多 72 字节。'],
    password_mismatch:['The passwords differ.','两次输入的密码不一致。'],
    username_taken:['This username is already registered.','该用户名已注册。'],
    invalid_credentials:['Check the username and password.','请检查用户名和密码。'],
    rate_limited:['Too many attempts. Try again in five minutes.','尝试过多，请五分钟后重试。'],
    unreachable:['Could not reach the account server. Try again.','无法连接账号服务器，请重试。'],
    login_required:['Your session ended. Sign in again.','登录已过期，请重新登录。'],
    password_changed:['Password updated. Sign in with your new password.','密码已更新，请用新密码重新登录。'],
    save_failed:['Could not save account preferences.','账号偏好保存失败。'],
    level_locked:['Complete the previous level first.','请先通过前一关。'],
    verification_unavailable:['The flight verifier is unavailable. Retry settlement.','飞行验证服务暂不可用，可以重试结算。'],
    invalid_trace:['The server could not reproduce this flight.','服务器无法复现本次飞行。'],
    invalid_ticket:['This flight ticket is unavailable.','此关卡凭证不可用。'],
    ticket_expired:['This flight ticket expired.','此关卡凭证已过期。'],
    trace_too_fast:['Retry after the flight clock has caught up.','请稍后重试结算。'],
    survival_active:['Resolve the active expedition before starting another.','请先结算或放弃上一次生存任务。'],
    invalid_loadout:['Review the ammunition and repair kit quantities.','请检查弹药与维修组件数量。'],
    insufficient_items:['The warehouse has insufficient supplies.','仓库物资不足。']
  };
  async function request(path,{method='GET',data,form=false,timeout=12000}={}){
    const headers={Accept:'application/json'};
    let body;
    if(method!=='GET'){
      if(!session) session=await request('/session');
      headers[session.header]=session.token;
      if(data){
        headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
        body=form?new URLSearchParams(data):JSON.stringify(data);
      }
    }
    let response;
    try{response=await fetch('/api'+path,{method,headers,body,credentials:'same-origin',cache:'no-store',keepalive:path==='/account/preferences',signal:AbortSignal.timeout(timeout)});}
    catch{throw Error('unreachable');}
    if(!response.ok){
      const message=await response.json().catch(()=>null);
      const error=Error(message?.code||(response.status===401||response.status===403?'login_required':'unreachable'));
      error.ambiguousWrite=response.status>=500||response.status===408;
      if(path==='/inventory/batch-sell'&&message?.code==='batch_stale'&&message.inventory?.hangar)error.inventory=message.inventory;
      throw error;
    }
    if(response.status===204||response.status===201)return null;
    try{return await response.json();}
    catch{const error=Error('unreachable');error.ambiguousWrite=true;throw error;}
  }
  function saveLabel(compact=false){
    if(saveState==='failed') return compact?textFor('Save failed · pause to retry','保存失败 · 暂停后重试'):
      textFor('Progress not saved. ','进度尚未保存。')+'<button type="button" class="outline" data-cmd="save-retry">'+textFor('Retry','重试')+'</button>';
    if(compact||!saveState) return '';
    return saveState==='saving'?textFor('Saving…','保存中…'):textFor('Saved to this account','已保存到当前账号');
  }
  function saveIndicator(){
    return api.profile?'<div role="status" data-save-state="full">'+saveLabel()+'</div>':'';
  }
  function showSave(state){
    saveState=state;
    for(const node of document.querySelectorAll('[data-save-state]')){
      node.innerHTML=saveLabel(node.dataset.saveState==='compact');
    }
  }
  function pushPreferences(){
    clearTimeout(timer);
    if(!memory||!api.profile) return Promise.resolve(true);
    const player=api.profile.id,owner=memory,rev=revision;
    const json=JSON.stringify({options:owner.options||{},tutorial:owner.tutorial3||{}});
    const current=()=>memory===owner&&api.profile?.id===player;
    // Keep snapshots in order; a delayed response must never acknowledge a newer checkpoint.
    if(json!==lastSaved) showSave('saving');
    updates=updates.then(async()=>{
      if(!current()) return false;
      if(json!==lastSaved){
        try{
          await request('/account/preferences',{method:'PUT',data:JSON.parse(json),timeout:5000});
          if(!current()) return false;
          lastSaved=json;
        }catch{
          if(current()&&rev===revision) showSave('failed');
          return false;
        }
      }
      if(rev===revision) showSave('saved');
      return true;
    });
    return updates;
  }
  async function flushPreferences(){
    // Include changes made while an earlier request was in flight.
    const owner=memory;
    let version,ok;
    do{
      const saved=pushPreferences();
      version=revision;ok=await saved;
    }while(ok&&memory===owner&&version!==revision);
    return ok;
  }
  async function requireSave(){
    if(!await flushPreferences()) throw Error('save_failed');
  }
  window.addEventListener('pagehide',()=>{if(memory) pushPreferences();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&memory) pushPreferences();});
  function refreshPlayer(){
    Object.assign(options,readOptions());
    Object.assign(stats,DEFAULT_STATS,{achievements:[]},store.get('stats'));
    ui.refresh();
  }
  async function connect(){
    if(!online) return;
    if(!pending) ui.open('account');
    try{
      session=await request('/session');
      if(session.profile){
        api.profile=session.profile;
        clearTimeout(timer);memory=null;lastSaved='';showSave('saved');
        store.open(api.profile.preferences||{},(key,state)=>{
          if(key!=='options'&&key!=='tutorial3') return;
          memory=state;revision++;
          clearTimeout(timer);
          // Lesson completion is a checkpoint, not a debounced slider adjustment.
          if(key==='tutorial3') pushPreferences();
          else {showSave('saving');timer=setTimeout(pushPreferences,260);}
        });
        // An incompatible older sortie may return the issued gear; fetch stock only after that transaction.
        await loadSurvival();
        await Promise.all([loadCampaign(),loadInventory(),loadGoals()]);refreshPlayer();ui.close();
      }
      errorCode='';
    }catch(error){errorCode=error.message;}
    if(ui.view==='account') ui.redraw();
  }
  function leave(code=''){
    game.menu(); clearTimeout(timer);
    inventoryEpoch++;inventoryVersion++;inventoryWrite=null;inventoryRetries.clear();
    api.profile=null;api.goals=null;goalTab='all';goalMessage='';api.campaign=null;api.inventory=null;api.expedition=null;api.campaignMessage='';api.survivalMessage='';session=null;memory=null;lastSaved='';showSave('');store.close();
    refreshPlayer();formMode='login';errorCode=code;ui.open('account');
  }
  function contents({word,esc,button,nav,finishButton}){
    const password=(name,label,autocomplete)=>'<label>'+esc(label)+'<input type="password" name="'+name+'" autocomplete="'+autocomplete+'" required maxlength="72"></label>';
    const status='<p class="account-status" role="status">'+esc(pending?word('Working…','处理中…'):errorCode?word(...(messages[errorCode]||messages.unreachable)):'')+'</p>';
    const reveal='<label class="account-reveal"><input type="checkbox" data-account-reveal> '+word('Show passwords','显示密码')+'</label>';
    if(api.profile&&formMode!=='password'){
      const p=api.profile,t=api.goals?.totals||{};
      return [word('Pilot profile','飞行员资料'),'<p class="modal-copy">'+esc(p.username)+' · '+word('Pilot level ','飞行员等级 ')+p.level+' · '+new Date(p.createdAt).toLocaleDateString()+'<br>ID '+esc(p.id)+'</p>'+
        '<div class="stats-grid">'+[[word('Coins','金币'),p.coins],[word('Diamonds','钻石'),p.diamonds],[word('Parts','装备零件'),p.parts],[word('Pilot XP','飞行员经验'),p.pilotXp],
          [word('Flight minutes','飞行分钟'),Math.floor((t.ticks||0)/3600)],[word('Air victories','击毁'),t.kills||0],
          [word('Clears','通关次数'),t.wins||0],[word('Extractions / flights','撤离 / 生存出击'),(t.exits||0)+' / '+(t.expeditions||0)]].map(([name,value])=>
          '<div class="stat"><span>'+esc(name)+'</span><strong>'+esc(value)+'</strong></div>').join('')+'</div>'+status+saveIndicator()+
        nav([finishButton(),button('account-password',word('Change password','修改密码')),button('account-logout',word('Sign out','退出登录'))])];
    }
    if(api.profile){
      return [word('Change password','修改密码'),'<form class="account-form" data-account-form="password">'+
        password('currentPassword',word('Current password','当前密码'),'current-password')+password('password',word('New password','新密码'),'new-password')+
        password('confirmation',word('Confirm password','确认密码'),'new-password')+reveal+status+
        nav([button('account-profile',word('Back','返回')),'<button class="solid" type="submit">'+word('Update password','更新密码')+'</button>'])+'</form>'];
    }
    const register=formMode==='register';
    return [register?word('Create a pilot account','注册飞行员账号'):word('Pilot sign-in','飞行员登录'),
      '<form class="account-form" data-account-form="'+formMode+'"><label>'+word('Username','用户名')+
      '<input required name="username" maxlength="24" autocomplete="username"></label>'+
      password('password',word('Password','密码'),register?'new-password':'current-password')+
      (register?password('confirmation',word('Confirm password','确认密码'),'new-password'):'')+reveal+status+nav([
        button(register?'account-login':'account-register',register?word('I have an account','已有账号'):word('Create account','注册账号')),
        '<button class="solid" type="submit">'+(register?word('Register','注册'):word('Sign in','登录'))+'</button>'])+'</form>'];
  }
  function command(action){
    if(action==='save-retry'){
      if(errorCode==='save_failed') errorCode='';
      flushPreferences().then(()=>{if(ui.view==='account'&&!pending) ui.redraw();});
      return true;
    }
    if(action==='account'){formMode=api.profile?'profile':formMode;ui.open('account');return true;}
    if(!['account-register','account-login','account-password','account-profile','account-logout'].includes(action)) return false;
    if(pending) return true;
    if(action==='account-logout'){
      pending=true;
      requireSave().then(()=>request('/logout',{method:'POST'})).then(()=>leave())
        .catch(error=>{errorCode=error.message;}).finally(()=>{pending=false;if(ui.view==='account') ui.redraw();});
    }else{
      formMode=action.slice('account-'.length);errorCode='';ui.redraw();
    }
    return true;
  }
  const pendingGoals=()=>api.goals?.entries.filter(item=>item.unlocked&&!item.claimed)||[];
  async function loadGoals(){
    const previous=api.goals,owner=api.profile?.id;
    const next=await request('/goals');
    if(!owner||api.profile?.id!==owner) return;
    api.goals=next;
    if(previous&&pendingGoals().some(item=>!previous.entries.some(old=>old.id===item.id&&old.unlocked===item.unlocked))){
      game.playCue('victory');
    }
  }
  function awards({word,esc,nav,finishButton}){
    const headings=[['all','Achievements','成就'],['daily','Daily','每日任务'],['weekly','Weekly','每周任务']];
    const tabs=headings.map(([id,en,zh])=>'<button type="button" class="tab-button" aria-selected="'+(goalTab===id)+'" data-goals="'+id+'">'+
      word(en,zh)+' · '+pendingGoals().filter(item=>goalTabKey(item)===id).length+'</button>').join('');
    const rows=api.goals.entries.filter(item=>goalTabKey(item)===goalTab)
      .sort((a,b)=>Number(!!b.unlocked&&!b.claimed)-Number(!!a.unlocked&&!a.claimed)).map(entry=>{
        const rule=patrolCatalog.goals.find(g=>g.id===entry.id);
        const reward=[[rule.coins,word('Coins','金币')],[rule.diamonds,word('Diamonds','钻石')],[rule.parts,word('Parts','零件')]]
          .filter(([v])=>v).map(([v,k])=>k+' +'+v).join(' · ');
        const ready=entry.unlocked&&!entry.claimed;
        const title=entry.id==='secret'&&!entry.unlocked?word('Hidden challenge · Chapter IV','隐藏挑战 · 第四章'):word(rule.en,rule.zh);
        return '<article class="market-entry" data-tier="'+(rule.diamonds>=3?4:rule.diamonds?3:1)+'"><strong>'+
          (entry.unlocked?'★ ':'☆ ')+esc(title)+'</strong><p>'+esc(reward)+'</p>'+
          '<div class="goal-line"><progress value="'+Math.min(entry.value,rule.target)+'" max="'+rule.target+'"></progress>'+
          (ready?'<button type="button" class="solid" data-claim="'+entry.id+'" '+(claiming?'disabled':'')+'>'+word('Claim','领取')+'</button>':
          entry.claimed?word('Claimed','已领取'):Math.min(entry.value,rule.target)+' / '+rule.target)+'</div>'+
          (entry.unlocked?'<small>'+new Date(entry.unlocked).toLocaleString()+'</small>':'')+'</article>';
      }).join('');
    return [word('Pilot rewards','成就与任务'),'<div class="tabs">'+tabs+'</div><p class="route-copy">'+
      esc(goalMessage||(goalTab==='all'?word('Verified flights and hangar activity','根据正式对局与机库操作统计'):word('Daily at 00:00 UTC · Weekly on Monday. Claim before reset.','北京时间每天 08:00 刷新，周任务于周一刷新。请在刷新前领取。')))+'</p><div class="market-list">'+rows+'</div>'+nav([finishButton()])];
  }
  const goalTabKey=entry=>patrolCatalog.goals.find(g=>g.id===entry.id).period;
  async function rewardClick(button){
    if(claiming) return;
    if(button.dataset.goals){goalTab=button.dataset.goals;goalMessage='';ui.redraw();return;}
    const entry=pendingGoals().find(item=>item.id===button.dataset.claim);
    if(!entry) return;
    claiming=true;ui.redraw();
    try{
      api.goals=await request('/goals/'+entry.id+'/'+entry.periodKey,{method:'POST'});
      await loadInventory();api.profile=await request('/profile');ui.refresh();
      goalMessage=textFor('Reward added to your account.','奖励已入账。');game.playCue('select');
    }catch{
      goalMessage=textFor('Check your connection or the reset time.','请检查网络或任务刷新时间。');
      await loadGoals().catch(()=>{});
    }finally{claiming=false;if(ui.view==='achievements') ui.redraw();}
  }
  async function loadCampaign(){api.campaign=await request('/campaign');}
  let inventoryEpoch=0,inventoryVersion=0,inventoryRead=0,inventoryReadApplied=0,inventoryWrite=null;
  const inventoryRetries=new Map();
  Object.defineProperty(api,'inventoryPending',{get:()=>!!inventoryWrite});
  function applyInventory(model){
    api.inventory=model;
    if(api.profile&&model)Object.assign(api.profile,{coins:model.coins,diamonds:model.diamonds,parts:model.parts});
    return model;
  }
  async function loadInventory(){
    const version=inventoryVersion,epoch=inventoryEpoch,read=++inventoryRead;
    const model=await request('/inventory');
    if(epoch===inventoryEpoch&&version===inventoryVersion&&read>inventoryReadApplied&&!inventoryWrite){inventoryReadApplied=read;applyInventory(model);}
    return api.inventory;
  }
  async function mutateInventory({action,item,quantity=1,aircraft,currency}){
    return writeInventory('/inventory',{action,item,quantity,...(aircraft?{aircraft}:{}),...(currency?{currency}:{})});
  }
  async function sellInventoryBatch({items,expectedCoins}){
    const sorted=items.map(({item,quantity,owned})=>({item,quantity,owned})).sort((a,b)=>a.item.localeCompare(b.item));
    return writeInventory('/inventory/batch-sell',{items:sorted,expectedCoins},true);
  }
  async function writeInventory(route,order,batch=false){
    if(!api.profile)throw Error('login_required');
    const signature=route+JSON.stringify(order);
    if(inventoryWrite){
      if(inventoryWrite.signature!==signature)throw Error('order_pending');
      return inventoryWrite.promise;
    }
    const epoch=inventoryEpoch;
    const requestId=inventoryRetries.get(signature)||crypto.randomUUID();
    const token={signature,promise:null};
    inventoryVersion++;
    inventoryWrite=token;
    token.promise=(async()=>{
      try{
        const result=await request(route,{method:'POST',data:{...order,requestId}});
        const model=batch?result.inventory:result;
        if(epoch!==inventoryEpoch||inventoryWrite!==token)throw Error('login_required');
        inventoryVersion++;
        inventoryRetries.delete(signature);
        applyInventory(model);
        return batch?result:model;
      }catch(error){
        if(epoch===inventoryEpoch&&inventoryWrite===token){
          if(error.message==='unreachable'||error.ambiguousWrite)inventoryRetries.set(signature,requestId);
          else inventoryRetries.delete(signature);
          if(batch&&error.inventory){inventoryVersion++;applyInventory(error.inventory);}
        }
        if(error.ambiguousWrite)throw Error('unreachable');
        throw error;
      }finally{if(inventoryWrite===token)inventoryWrite=null;}
    })();
    return token.promise;
  }
  async function loadSurvival(){api.expedition=await request('/survival');}
  let starting=false;
  async function launchCampaign(level,gesture){
    if(starting||!api.profile) return;
    starting=true;api.campaignMessage='';
    try{
      const ticket=await request('/campaign/start',{method:'POST',data:{level}});
      game.startRound({mode:'campaign',level:ticket.level,seed:ticket.seed,ticket:ticket.id,formal:true,loadout:ticket.loadout},gesture);
    }catch(error){
      api.campaignMessage=textFor(...(messages[error.message]||messages.unreachable));
      ui.open('campaign');
    }finally{starting=false;}
  }
  async function settleCampaign(run){
    if(run.settling||run.settlement) return;
    run.settling=true;run.settlementError='';
    if(ui.view==='result') ui.redraw();
    try{
      run.settlement=await request('/campaign/'+run.config.ticket+'/settle',{method:'POST',data:run.trace,timeout:38000});
      if(run.campaign) run.finish.stars=run.settlement.stars;
      await Promise.all([loadCampaign(),loadInventory(),loadSurvival(),loadGoals()]);api.profile=await request('/profile');ui.refresh();
    }catch(error){run.settlementError=textFor(...(messages[error.message]||messages.unreachable));}
    finally{
      run.settling=false;
      if(game.run===run&&ui.view==='result') ui.redraw();
    }
  }
  async function launchSurvival(prep,gesture){
    if(starting||!api.profile) return;
    starting=true;api.survivalMessage='';
    try{
      const ticket=await request('/survival/start',{method:'POST',data:prep});
      api.expedition.active=ticket;await loadInventory();
      game.startRound({mode:'survival',difficulty:'easy',insured:ticket.insured,seed:ticket.seed,ticket:ticket.id,formal:true,loadout:ticket.loadout},gesture);
    }catch(error){
      api.survivalMessage=textFor(...(messages[error.message]||messages.unreachable));await loadSurvival().catch(()=>{});
      if(ui.view==='survival-prep') ui.redraw();
    }finally{starting=false;}
  }
  async function abandonSurvival(){
    const ticket=api.expedition?.active,owner=session;
    if(starting||!ticket||!api.profile) return;
    starting=true;
    try{
      const yes=await pilotDialogs.confirm({
        title:textFor('Abandon this flight?','放弃本局？'),
        body:textFor('The supplies carried into this flight will be lost.','本局带入的物资将丢失。'),
        confirm:textFor('Abandon flight','放弃本局'),cancel:textFor('Continue later','暂不放弃'),destructive:true
      });
      if(!yes||owner!==session||ticket.id!==api.expedition?.active?.id)return;
      await request('/survival/'+ticket.id+'/abandon',{method:'POST'});
      if(owner!==session)return;
      await Promise.all([loadSurvival(),loadInventory()]);
      if(game.run?.expedition) game.menu();
      ui.open('survival-prep');
    }catch(error){api.survivalMessage=textFor(...(messages[error.message]||messages.unreachable));if(ui.view==='survival-prep') ui.redraw();}
    finally{starting=false;}
  }
  document.addEventListener('change',event=>{
    if(!event.target.matches('[data-account-reveal]')) return;
    event.target.form.querySelectorAll('input[autocomplete$="password"]').forEach(input=>{input.type=event.target.checked?'text':'password';});
  });
  document.addEventListener('submit',async event=>{
    const form=event.target,action=form.dataset.accountForm;
    if(!action) return;
    event.preventDefault();
    if(pending) return;
    const data=Object.fromEntries(new FormData(form));
    pending=true;errorCode='';ui.redraw();
    try{
      if(action==='password'){
        await requireSave();await request('/account/password',{method:'PUT',data});leave('password_changed');return;
      }
      const hadAccount=action==='login';
      if(!hadAccount) await request('/accounts',{method:'POST',data});
      await request('/login',{method:'POST',form:true,data:{username:data.username,password:data.password}});
      session=null;await connect();
      if(!hadAccount&&api.profile) ui.open('lessons');
    }catch(error){
      errorCode=error.message;
      if(errorCode==='login_required') session=null;
    }finally{pending=false;if(ui.view==='account') ui.redraw();}
  });
  return Object.assign(api,{connect,contents,command,request,saveIndicator,flushPreferences,pendingGoals,awards,rewardClick,loadGoals,launchCampaign,settleCampaign,loadInventory,mutateInventory,sellInventoryBatch,launchSurvival,abandonSurvival});
})();
