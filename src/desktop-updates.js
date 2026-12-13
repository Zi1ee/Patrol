'use strict';
const desktopUpdates=(()=>{
  const bridge=window.patrolUpdates;
  const enabled=()=>Boolean(bridge)&&game.phase==='menu';
  const lexicalVersion=/^\d{1,9}\.\d{1,9}\.\d{1,9}(?:-[0-9a-zA-Z.-]{1,48})?(?:\+[0-9a-zA-Z.-]{1,48})?$/;
  const phases=new Set(['idle','checking','current','available','manual','downloading','ready','installing','error']);
  const labels={
    idle:['Check for a newer Windows version.','检查是否有更新的 Windows 版本。'],
    checking:['Checking the official release channel…','正在检查官方发布频道…'],
    current:['You have the latest version on this channel.','当前已是此频道的最新版本。'],
    available:['An update is available. Download it when you’re ready.','有新版本。你可以选择何时下载。'],
    manual:['A newer version is available on GitHub.','GitHub 上有新版本可供下载。'],
    downloading:['Downloading the update…','正在下载更新…'],
    ready:['The download is verified. Restart to install when you’re ready.','已验证下载包。你可以选择何时安装并重启。'],
    installing:['Saving progress and preparing to restart…','正在保存进度并准备重启…'],
    error:['The update couldn’t continue.','更新未能继续。']
  };
  const reasons={
    offline:['Couldn’t reach GitHub. Check your connection and try again.','无法连接 GitHub。请检查网络后重试。'],
    invalid:['The release information didn’t pass validation.','发布信息未通过验证。'],
    signature:['The installer’s publisher signature couldn’t be verified. Nothing was installed.','无法验证安装包的发布者签名，未安装更新。'],
    checksum:['The download failed its integrity check. Nothing was installed.','下载包未通过完整性校验，未安装更新。'],
    save:['Progress couldn’t be saved. Restart was cancelled.','未能保存进度，已取消重启。'],
    busy:['Return to the main menu and try again.','请返回主菜单后重试。'],
    cancelled:['The update was cancelled.','已取消更新。'],
    failed:['The update couldn’t continue. You can try again.','更新未能继续，你可以重试。'],
    portable:['This ZIP copy can’t install updates. Open Releases to download the next version manually.','ZIP 版不能自动安装更新，可打开发布页手动下载新版。'],
    unsigned:['Automatic installation requires a verified publisher signature.','自动安装需要可验证的发布者签名。']
  };
  const commands={
    check:['Check for updates','检查更新'],
    download:['Download update','下载更新'],
    cancel:['Cancel download','取消下载'],
    install:['Install and restart','安装并重启'],
    releases:['Open GitHub Releases','打开 GitHub 发布页']
  };
  const localize=([en,zh])=>textFor(en,zh);
  const version=value=>typeof value==='string'&&lexicalVersion.test(value)?value:'';
  let state={phase:'idle',current:'',latest:'',progress:0,managed:false,trusted:false,reason:''};
  let revision=0,bound=false,pending=false,installClick=false;
  const busy=()=>installClick||state.phase==='installing';
  function receive(value){
    if(!value||!phases.has(value.phase)) return;
    state={
      phase:value.phase,current:version(value.current),latest:version(value.latest),
      progress:Number.isFinite(value.progress)?Math.max(0,Math.min(100,Math.round(value.progress))):0,
      managed:value.managed===true,trusted:value.trusted===true,
      reason:Object.hasOwn(reasons,value.reason)?value.reason:''
    };
    if((!state.managed||!state.trusted)&&['available','downloading','ready','installing'].includes(state.phase)){
      state.phase=state.latest?'manual':'error';
      state.reason=state.managed?'unsigned':'portable';
    }
    revision++;
    paint();
  }
  function actions(){
    if(busy())return [];
    const {phase,managed,trusted}=state;
    if(phase==='downloading')return ['cancel'];
    if(phase==='checking')return [];
    if(phase==='available'&&managed&&trusted)return ['download','releases'];
    if(phase==='ready'&&managed&&trusted)return ['install','releases'];
    if(phase==='manual'||phase==='error')return ['check','releases'];
    return managed&&trusted?['check']:['check','releases'];
  }
  const markup=()=>'<section id="desktop-updates" class="options-well" tabindex="-1" aria-labelledby="desktop-updates-heading">'+
    '<h3 id="desktop-updates-heading"></h3><p class="update-version"></p><p class="update-status" role="status"></p>'+
    '<p class="update-note"></p><div class="update-meter" hidden><progress max="100" value="0"></progress><span></span></div>'+
    '<div class="dialog-actions update-actions"></div></section>';
  function paintBadge(){
    const badge=$('#home-update-badge');
    if(!badge) return;
    const available=enabled()&&state.latest&&['available','manual','downloading','ready'].includes(state.phase);
    const text=available?textFor('Update v'+state.latest+' · Settings → Updates','新版 v'+state.latest+' · 设置 → 更新'):'';
    if(badge.textContent!==text) badge.textContent=text;
    badge.hidden=!available;
  }
  function paint(){
    paintBadge();
    const panel=$('#desktop-updates');
    if(!enabled()||ui.view!=='settings'||!panel)return;
    const active=document.activeElement;
    const restoreFocus=active===panel||Boolean(active?.dataset.updateAction);
    const modal=panel.closest('dialog');
    const locked=busy();
    for(const el of modal.querySelectorAll('button:not([data-update-action])'))el.disabled=locked;
    const phase=locked?'installing':state.phase;
    panel.dataset.phase=phase;
    panel.setAttribute('aria-busy',String(locked));
    panel.querySelector('h3').textContent=textFor('Windows updates','Windows 更新');
    const current=state.current?'v'+state.current:textFor('Unknown','未知');
    panel.querySelector('.update-version').textContent=textFor('Installed: ','当前版本：')+current+
      (state.latest?textFor('  ·  Available: v','  ·  可用版本：v')+state.latest:'');
    const status=panel.querySelector('.update-status');
    const message=localize(state.reason&&!locked?reasons[state.reason]:labels[phase]);
    if(status.textContent!==message)status.textContent=message;
    panel.querySelector('.update-note').textContent=textFor(
      'Updates won’t install or restart the game without your confirmation.','未经你确认，游戏不会安装更新或自动重启。');
    const meter=panel.querySelector('.update-meter');
    meter.hidden=phase!=='downloading';
    const progress=meter.querySelector('progress');
    progress.setAttribute('aria-label',textFor('Download progress','下载进度'));
    progress.value=state.progress;
    meter.lastElementChild.textContent=state.progress+'%';
    const buttons=panel.querySelector('.update-actions');
    const ids=actions();
    if(ids.join(',')!==[...buttons.children].map(node=>node.dataset.updateAction).join(',')){
      buttons.replaceChildren(...ids.map((id,index)=>{
        const button=document.createElement('button');
        button.type='button';button.dataset.updateAction=id;
        button.className=index===0?'solid':'outline';
        return button;
      }));
      if(restoreFocus)(pending?panel:(buttons.firstElementChild||panel)).focus({preventScroll:true});
    }
    for(const button of buttons.children){
      button.textContent=localize(commands[button.dataset.updateAction]);
      const disabled=pending&&button.dataset.updateAction!=='cancel';
      if(disabled&&document.activeElement===button)panel.focus({preventScroll:true});
      button.disabled=disabled;
    }
  }
  function noteFailure(before){
    if(revision===before)receive({...state,phase:'error',reason:'failed'});
  }
  function bind(){
    if(!bridge||bound) return;
    bound=true;
    const before=revision;
    try{
      bridge.subscribe(receive);
      Promise.resolve(bridge.state()).then(value=>{if(revision===before)receive(value);},
        ()=>noteFailure(before));
    }catch{noteFailure(before);}
  }
  async function click(name){
    if(!enabled()||ui.view!=='settings'||!actions().includes(name)||(pending&&name!=='cancel'))return;
    const cancellation=name==='cancel';
    if(!cancellation)pending=true;
    if(name==='install')installClick=true;
    const before=revision;
    paint();
    try{
      const next=await bridge[name]();
      if(revision===before)receive(next);
    }catch{noteFailure(before);}
    finally{
      if(!cancellation)pending=false;
      if(name==='install')installClick=false;
      paint();
    }
  }
  return {enabled,busy,bind,markup,paint,paintBadge,click};
})();
