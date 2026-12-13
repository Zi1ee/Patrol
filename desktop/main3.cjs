'use strict';
const {app,BrowserWindow,Menu,dialog}=require('electron');
const {join}=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {existsSync,createWriteStream}=require('node:fs');
const root=process.resourcesPath;
const hidden=app.commandLine.hasSwitch('patrol-hidden-test');
app.setName('Patrol 3');
app.setAppUserModelId('io.github.zi1ee.patrol3');
if(hidden&&app.commandLine.getSwitchValue('user-data-dir')) app.setPath('userData',app.commandLine.getSwitchValue('user-data-dir'));
const home=app.getPath('userData');
let server,window,stopping=false;

function stop(){
  if(stopping) return;
  stopping=true;
  server?.stdin?.end();
}
function fail(error){
  if(stopping) return;
  console.error(error);
  if(!hidden) dialog.showErrorBox('Patrol 3',error.message+'\n'+join(home,'patrol.log'));
  stop();
  app.exit(1);
}
async function start(){
  Menu.setApplicationMenu(null);
  const chrome=[process.env.PATROL_CHROME,join(process.env['ProgramFiles(x86)']||'','Microsoft/Edge/Application/msedge.exe'),
    join(process.env.ProgramFiles||'','Google/Chrome/Application/chrome.exe'),join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe')].find(file=>file&&existsSync(file));
  if(!chrome) throw Error('未找到 Edge 或 Chrome。正式飞行结算需要其中一个浏览器引擎。');
  window=new BrowserWindow({title:'Patrol 3',width:1280,height:800,minWidth:780,minHeight:580,show:!hidden,
    icon:join(root,'icon.ico'),backgroundColor:'#211b26',webPreferences:{nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:!hidden}});
  const view=window.webContents;
  view.on('will-navigate',event=>event.preventDefault());
  view.setWindowOpenHandler(()=>({action:'deny'}));
  // Keep the local account server alive until the renderer confirms its last checkpoint.
  let gameUrl='',closing=false,allowClose=false;
  window.on('close',async event=>{
    if(allowClose||stopping||!gameUrl||view.isDestroyed()||view.getURL()!==gameUrl) return;
    event.preventDefault();
    if(closing) return;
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
        const result=await dialog.showMessageBox(window,{type:'warning',title:'Patrol 3.0',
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
  server.stdin.on('error',fail);
  const timer=setTimeout(()=>fail(Error('本机账号服务启动超时。')),60000);
  server.on('exit',()=>{
    clearTimeout(timer);log.end();
    if(!stopping) fail(Error('本机账号服务已退出。'));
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
    window.loadURL(url).catch(fail);
  });
}
if(!app.requestSingleInstanceLock()) app.quit();
else{
  app.on('second-instance',()=>{if(window&&!hidden){window.restore();window.show();window.focus();}});
  app.on('window-all-closed',()=>app.quit());
  app.once('will-quit',stop);
  app.whenReady().then(start).catch(fail);
}
