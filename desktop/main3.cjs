'use strict';
const {app,BrowserWindow,Menu,dialog,ipcMain,shell}=require('electron');
const {join}=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {existsSync,createWriteStream,promises:fs}=require('node:fs');
const root=process.resourcesPath;
const hidden=app.commandLine.hasSwitch('patrol-hidden-test');
app.setName('Patrol 3');
app.setAppUserModelId('io.github.zi1ee.patrol3');
if(hidden&&app.commandLine.getSwitchValue('user-data-dir')) app.setPath('userData',app.commandLine.getSwitchValue('user-data-dir'));
const home=app.getPath('userData');
let server,window,stopping=false;

const updates=require('./update3.cjs');
const current=app.getVersion(),managed=updates.isManaged(root,current);
const live=app.isPackaged&&process.platform==='win32'&&!hidden&&!app.commandLine.hasSwitch('user-data-dir');
let updater,gameUrl='',closing=false,allowClose=false,changing=false;
const deadline=async(promise,ms,fallback=false)=>{
  let timeout;
  try{return await Promise.race([promise,new Promise(resolve=>{timeout=setTimeout(()=>resolve(fallback),ms);})]);}
  finally{clearTimeout(timeout);}
};
const installed=join(home,'PatrolBackups','last-started.txt');
async function prepareData(){
  if(!managed&&!current.startsWith('4.'))return;
  try{
    const optionalStat=p=>fs.lstat(p).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
    const folder=await optionalStat(join(home,'PatrolBackups'));
    if(folder&&!folder.isDirectory())throw Error('backup path');
    const marker=folder?await optionalStat(installed):null;
    if(marker&&(!marker.isFile()||marker.size>64))throw Error('backup marker');
    const prior=marker?await fs.readFile(installed,'utf8'):'';
    if(prior!==current)await updates.verifyBackup(home,current);
  }catch{throw Error('无法安全备份本机存档，请检查可用空间和文件权限。没有改写原存档。');}
}
async function markStarted(){
  if(!managed&&!current.startsWith('4.'))return;
  const folder=join(home,'PatrolBackups');
  await fs.mkdir(folder,{recursive:true});
  if(!(await fs.lstat(folder)).isDirectory())return;
  // Never follow a link when updating the bookkeeping marker.
  const temp=join(folder,'started-'+process.pid+'-'+Date.now()+'.tmp');
  await fs.writeFile(temp,current,{flag:'wx'});
  await fs.rename(temp,installed);
}
async function connectUpdates(view,publisher){
  const trustedView=()=>gameUrl&&window&&!view.isDestroyed()&&view.getURL()===gameUrl;
  const atHome=()=>trustedView()&&view.executeJavaScript("game.phase==='menu'&&ui.view==='settings'&&!!document.getElementById('desktop-updates')");
  const verify=(pkg,version,launch=false)=>publisher&&
    updates.readPublisher(pkg.file,publisher,version,pkg.sha512,launch).then(id=>id===publisher);
  updater=updates.createUpdater({
    managed,current,publisher,
    notify:state=>{if(trustedView())view.send('patrol3:state',state);},
    list:signal=>live?updates.list(signal):Promise.reject(Error('offline')),
    get:(target,signal,progress)=>updates.download(home,target,signal,progress),
    discard:updates.discard,verify,
    async confirm(version){
      if(!live||closing||!await atHome())return false;
      const answer=await dialog.showMessageBox(window,{type:'question',title:'Patrol '+current,
        message:'保存进度并安装 v'+version+'？',detail:'游戏会先关闭本机服务并备份存档，再打开安装程序。你也可以稍后继续。',
        buttons:['稍后','保存并安装'],defaultId:0,cancelId:0,noLink:true});
      return answer.response===1;
    },
    async checkpoint(){
      try{
        if(closing||!await atHome())return false;
        const flushed=await deadline(view.executeJavaScript("account.profile ? account.flushPreferences() : true"),12000);
        if(!flushed||!await atHome())return false;
        await view.session.cookies.flushStore();
        view.session.flushStorageData();
        return Boolean(!closing&&await atHome());
      }catch{return false;}
    },
    async shutdown(version){
      changing=true;
      const ended=new Promise(resolve=>server.once('exit',code=>resolve(code===0)));
      server.stdin.end(); // PatrolServer's stdin loop closes Spring and H2 on EOF.
      if(!await deadline(ended,30000))throw Error('save');
      try{await updates.verifyBackup(home,version);}catch{throw Error('save');}
    },
    async start(pkg,version){
      if(!await verify(pkg,version,true))throw Error('signature');
      stopping=true;app.exit(0);
    },
    async recover(){
      await dialog.showMessageBox(window,{type:'warning',title:'Patrol 3',message:'更新未能安全完成。已保留存档，请重新打开当前版本。',
        buttons:['关闭游戏'],defaultId:0,noLink:true});
      stopping=true;app.exit(1);
    }
  });
  ipcMain.handle('patrol3:updates',async(event,action,...extra)=>{
    if(!trustedView()||event.sender!==view||event.senderFrame!==view.mainFrame||event.senderFrame.url!==gameUrl||
       extra.length||!['state','check','cancel','download','install','releases'].includes(action))throw Error('Invalid request');
    if(action==='state'||closing||changing||stopping)return updater.state();
    if(!await atHome())return updater.state();
    if(action==='releases'){
      if(live&&updater.state().phase!=='installing'){
        const url=updates.releasePage(updater.state().latest);
        const answer=await dialog.showMessageBox(window,{type:'question',title:'Patrol 3',
          message:'在浏览器中打开 Patrol 官方发布页？',detail:url,buttons:['取消','打开'],defaultId:0,cancelId:0,noLink:true});
        if(answer.response===1)await shell.openExternal(url);
      }
      return updater.state();
    }
    return updater[action]();
  });
}


function stop(){
  if(stopping) return;
  stopping=true;
  updater?.dispose().catch(()=>{});
  server?.stdin?.end();
}
function fail(error){
  if(stopping) return;
  console.error(error);
  if(!hidden) dialog.showErrorBox('Patrol 4',error.message+'\n'+join(home,'patrol.log'));
  stop();
  app.exit(1);
}
async function start(){
  Menu.setApplicationMenu(null);
  await prepareData();
  const publisher=live&&managed?await updates.readPublisher(process.execPath):'';
  const chrome=[process.env.PATROL_CHROME,join(process.env['ProgramFiles(x86)']||'','Microsoft/Edge/Application/msedge.exe'),
    join(process.env.ProgramFiles||'','Google/Chrome/Application/chrome.exe'),join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe')].find(file=>file&&existsSync(file));
  if(!chrome) throw Error('未找到 Edge 或 Chrome。正式飞行结算需要其中一个浏览器引擎。');
  window=new BrowserWindow({title:'Patrol 3',width:1280,height:800,minWidth:780,minHeight:580,show:!hidden,
    icon:join(root,'icon.ico'),backgroundColor:'#211b26',webPreferences:{preload:join(__dirname,'update-preload.cjs'),nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:!hidden}});
  const view=window.webContents;
  view.on('will-navigate',event=>event.preventDefault());
  view.setWindowOpenHandler(()=>({action:'deny'}));
  // Keep the local account server alive until the renderer confirms its last checkpoint.
  await connectUpdates(view,publisher);
  window.on('close',async event=>{
    if(allowClose||stopping||!gameUrl||view.isDestroyed()||view.getURL()!==gameUrl) return;
    event.preventDefault();
    if(closing||changing||updater.state().phase==='installing') return;
    closing=true;
    try{
      let saved=false,timeout;
      try{
        saved=await Promise.race([
          view.executeJavaScript("typeof account==='undefined'||!account.profile ? true : account.flushPreferences()"),
          new Promise(resolve=>{timeout=setTimeout(()=>resolve(false),12000);})
        ]);
      }catch(error){console.error('Unable to confirm progress save',error.message);}
      finally{clearTimeout(timeout);}
      if(!saved&&!hidden){
        const result=await dialog.showMessageBox(window,{type:'warning',title:'Patrol '+current,
          message:'最新进度尚未保存。返回游戏重试，还是放弃这次未保存的更改？',
          buttons:['返回游戏','仍然退出'],defaultId:0,cancelId:0,noLink:true});
        if(result.response!==1) return;
      }
      allowClose=true;
      window?.close();
    }finally{closing=false;}
  });
  window.on('closed',()=>{window=null;stop();});
  if(!hidden) await window.loadFile(join(__dirname,'loading.html'));
  if(stopping) return;
  const log=createWriteStream(join(home,'patrol.log'),{flags:'w'});
  server=spawn(join(root,'java/bin/java.exe'),['-Xmx384m','-jar',join(root,'server.jar'),
    '--server.port=0','--server.address=127.0.0.1','--patrol.replay.root='+root,'--spring.datasource.url=jdbc:h2:file:./patrol;WRITE_DELAY=0',
    '--spring.datasource.username=sa','--spring.datasource.password=','--spring.profiles.active=desktop','--spring.config.location=classpath:/'],
    {cwd:home,windowsHide:true,env:{...process.env,PATROL_DESKTOP:'1',PATROL_NODE:process.execPath,ELECTRON_RUN_AS_NODE:'1',PATROL_CHROME:chrome}});
  server.stderr.pipe(log,{end:false});
  server.on('error',fail);
  server.stdin.on('error',error=>{if(!changing)fail(error);});
  const timer=setTimeout(()=>fail(Error('本机账号服务启动超时。')),60000);
  server.on('exit',()=>{
    clearTimeout(timer);log.end();
    if(!stopping&&!changing) fail(Error('本机账号服务已退出。'));
  });
  createInterface({input:server.stdout}).on('line',line=>{
    log.write(line+'\n');
    if(!/^PATROL_READY [0-9]+$/.test(line)||stopping) return;
    clearTimeout(timer);
    const url='http://127.0.0.1:'+Number(line.split(' ')[1])+'/';
    gameUrl=url;
    const allow=(contents,permission)=>contents===view&&permission==='pointerLock'&&view.getURL()===url;
    view.session.setPermissionCheckHandler(allow);
    view.session.setPermissionRequestHandler((contents,permission,answer)=>answer(allow(contents,permission)));
    markStarted().catch(()=>console.warn('Backup version marker unavailable.'));
    window.loadURL(url).then(()=>{if(live&&!stopping)updater.check().catch(()=>{});}).catch(fail);
  });
}
if(!app.requestSingleInstanceLock()) app.quit();
else{
  app.on('second-instance',()=>{if(window&&!hidden){window.restore();window.show();window.focus();}});
  app.on('window-all-closed',()=>app.quit());
  app.once('will-quit',stop);
  app.whenReady().then(start).catch(fail);
}
