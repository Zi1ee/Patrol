'use strict';
// Modal messages live in the game, not in the browser or OS. Destructive
// confirmations focus the safer answer; the keyboard never leaks into play.
const pilotDialogs=(()=>{
  const queue=[];
  let showing=null,box,alerts,last='';
  const copy=(e,z)=>textFor(e,z);
  const str=x=>String(x??'');
  function bind(){
    if(box)return;
    box=document.createElement('dialog');box.id='pilot-prompt';
    box.setAttribute('aria-labelledby','pilot-prompt-title');box.setAttribute('aria-describedby','pilot-prompt-body');
    box.addEventListener('cancel',e=>{e.preventDefault();answer(false);});
    document.body.append(box);
    alerts=document.createElement('div');alerts.id='pilot-notices';alerts.setAttribute('aria-live','polite');
    alerts.setAttribute('aria-atomic','false');
    if(typeof alerts.showPopover==='function')alerts.popover='manual';
    document.body.append(alerts);
  }
  function prompt(kind,opts){
    bind();
    return new Promise(resolve=>{queue.push({kind,opts:opts||{},resolve});next();});
  }
  function next(){
    if(showing||!queue.length)return;
    showing={...queue.shift(),from:document.activeElement};
    const {kind,opts}=showing;
    const band=document.createElement('p');band.className='pilot-prompt-tag';band.textContent='PATROL 4.1';
    const title=document.createElement('h2');title.id='pilot-prompt-title';
    title.textContent=str(opts.title||copy(kind==='confirm'?'Confirm':'Message',kind==='confirm'?'确认操作':'提示'));
    const desc=document.createElement('p');desc.id='pilot-prompt-body';desc.textContent=str(opts.body);
    const nav=document.createElement('footer');
    const make=(yes,label)=>{
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.className=yes?(opts.destructive?'prompt-danger':'solid'):'outline';
      b.dataset.promptAnswer=yes?'yes':'no';b.addEventListener('click',()=>answer(yes));
      nav.append(b);return b;
    };
    box.replaceChildren(band,title,desc,nav);
    const no=kind==='confirm'?make(false,str(opts.cancel||copy('Cancel','取消'))):null;
    const yes=make(true,str(opts.confirm||copy(kind==='confirm'?'Confirm':'OK',kind==='confirm'?'确认':'知道了')));
    box.showModal();(no||yes).focus();
  }
  function answer(accepted){
    if(!showing)return;
    const {resolve,from}=showing;showing=null;box.close();
    if(from?.isConnected)from.focus({preventScroll:true});
    resolve(accepted);queueMicrotask(next);
  }
  function notice(text,{tone='info',detail=''}={}){
    bind();const s=str(text);if(!s)return;
    const stamp=[tone,s,detail].join('~');
    if(last===stamp&&alerts.lastElementChild?.dataset.stamp===stamp)return;
    last=stamp;
    const item=document.createElement('section');item.className='pilot-toast';
    item.dataset.tone=['good','danger','level'].includes(tone)?tone:'info';
    item.dataset.stamp=stamp;
    const stampEl=document.createElement('small');
    stampEl.textContent=tone==='level'?copy('PROMOTION','飞行员晋级'):tone==='danger'?copy('NOTICE','注意'):copy('FLIGHT DESK','飞行台');
    const strong=document.createElement('strong');strong.textContent=s;item.append(stampEl,strong);
    if(detail){const body=document.createElement('p');body.textContent=str(detail);item.append(body);}
    alerts.append(item);
    if(typeof alerts.showPopover==='function'&&!alerts.matches(':popover-open'))alerts.showPopover();
    while(alerts.children.length>3)alerts.firstElementChild.remove();
    setTimeout(()=>{
      item.remove();
      if(!alerts.children.length&&typeof alerts.hidePopover==='function')alerts.hidePopover();
    },tone==='level'?8000:5000);
  }
  return {bind,active:()=>Boolean(showing),confirm:o=>prompt('confirm',o),alert:o=>prompt('alert',o),notice};
})();
