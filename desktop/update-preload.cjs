'use strict';
const {contextBridge,ipcRenderer}=require('electron');
// No renderer-selected paths, URLs, update objects or generic IPC bridge.
if(process.isMainFrame&&/^http:\/\/127\.0\.0\.1:\d+\/$/.test(location.href)){
  const request=name=>()=>ipcRenderer.invoke('patrol3:updates',name);
  contextBridge.exposeInMainWorld('patrolUpdates',{
    state:request('state'),check:request('check'),download:request('download'),
    cancel:request('cancel'),install:request('install'),releases:request('releases'),
    subscribe(callback){
      if(typeof callback!=='function')throw TypeError('Expected callback');
      const listener=(_event,snapshot)=>callback(snapshot);
      ipcRenderer.on('patrol3:state',listener);
      return ()=>ipcRenderer.removeListener('patrol3:state',listener);
    }
  });
}
