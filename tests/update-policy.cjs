'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {choose,releasePage,assetTarget,canRedirect,createUpdater,checkFile,verifyBackup,readPublisher}=require('../desktop/update3.cjs');
const current='3.0.0-preview.4',latest='3.0.0-preview.10';
const file='Patrol-'+latest+'-windows-x64-setup.exe',repo='https://github.com/Zi1ee/Patrol/releases';
const hash=(alg,data)=>createHash(alg).update(data).digest('hex');
const executable=Buffer.from('not executable'),sum=Buffer.from(hash('sha512',executable)+'  '+file+'\n');
function release(version=latest){
  const name='Patrol-'+version+'-windows-x64-setup.exe',tag='v'+version;
  return {tag_name:tag,draft:false,prerelease:version.includes('-'),published_at:'2026-12-10T00:00:00Z',
    assets:[executable,sum].map((bytes,i)=>{
      const asset=name+(i?'.sha512':'');
      return {name:asset,state:'uploaded',digest:'sha256:'+hash('sha256',bytes),size:bytes.length,
        browser_download_url:repo+'/download/'+tag+'/'+asset};
    })};
}
test('strict canonical versions, release flags, same 3.x channel, no downgrade or draft',()=>{
  assert.equal(choose([release('3.0.0-preview.9'),release(),release('3.0.0-preview.2')],current).version,latest);
  for(const value of ['3.0.0-preview.04','3.0.0-preview.5+build','3.0.0-beta.11','3.0.0-preview','3.0.0-preview.0','3.0.0-preview.3',current,'3.2.5','3.0.0-preview.9007199254740992','4.0.0-preview.5','3.0.0-preview.17/evil','3.0.0-preview.8\n']){
    assert.equal(choose([release(value)],current),null,value);
  }
  for(const wrong of [{draft:true},{draft:undefined},{prerelease:false},{published_at:null},{tag_name:'vv'+latest}])
    assert.equal(choose([{...release(),...wrong}],current),null);
  assert.equal(choose([release(),release('3.0.2')],'3.0.1').version,'3.0.2');
  assert.throws(()=>choose({message:'rate limited'},current));
  assert.throws(()=>choose([],'3.0.0-unknown.1'));
  assert.equal(releasePage(latest),repo+'/tag/v'+latest);
  assert.equal(releasePage('https://unsafe.example'),repo);
});
test('no arbitrary feeds, duplicate/missing assets, unverified digest or unsafe redirects',()=>{
  const data=release();assert.equal(assetTarget(data,latest).name,file);
  for(const change of [{browser_download_url:'https://example.com/'+file},{digest:''},{state:'new'},{size:0},{size:2**33}]){
    const r=release();Object.assign(r.assets[0],change);assert.equal(assetTarget(r,latest),null);
  }
  const duplicate=release();duplicate.assets.push(duplicate.assets[0]);assert.equal(assetTarget(duplicate,latest),null);
  const missing=release();missing.assets.pop();assert.equal(assetTarget(missing,latest),null);
  assert(canRedirect('https://release-assets.githubusercontent.com/github-production-release-asset/1/a?x=1'));
  for(const href of ['http://release-assets.githubusercontent.com/github-production-release-asset/1/a','https://evil.example','https://evil@release-assets.githubusercontent.com/github-production-release-asset/1/a','https://release-assets.githubusercontent.com.localhost/','https://release-assets.githubusercontent.com:8443/','file:///C:/test','https://api.github.com/','/tmp'])assert(!canRedirect(href),href);
});
function fixture(options={}){
  const events=[],changes=[];
  const api=createUpdater({current,managed:true,publisher:'1'.repeat(64),notify:s=>changes.push(s),
    list:async()=>[release()],get:async(target,signal,progress)=>{events.push('download');progress(32);return {file,sha512:hash('sha512',executable)};},
    verify:async()=>{events.push('verify');return true;},discard:async()=>events.push('discard'),
    confirm:async()=>{events.push('confirm');return true;},
    checkpoint:async()=>{events.push('save');return true;},shutdown:async()=>events.push('shutdown'),
    start:async()=>events.push('install'),recover:async()=>events.push('recover'),
    ...options});
  return {api,events,changes};
}
test('unsigned and portable cannot download/execute, including direct calls',async()=>{
  for(const opt of [{publisher:''},{managed:false},{publisher:null},{publisher:'x'}, {list:async()=>[{...release(),assets:[]}]}]){
    const {api,events}=fixture(opt);assert.equal((await api.check()).phase,'manual');
    await api.download();await api.install();assert.deepEqual(events,[]);
  }
});
test('available -> explicit download -> explicit confirm -> save -> stop -> revalidate -> handoff',async()=>{
  const {api,events,changes}=fixture();
  assert.equal((await api.check()).phase,'available');assert.deepEqual(events,[]);
  await api.install();assert.deepEqual(events,[]);
  assert.equal((await api.download()).phase,'ready');assert.deepEqual(events,['download','verify']);
  assert(changes.some(s=>s.phase==='downloading'&&s.progress===32));
  await Promise.all([api.install(),api.install()]);
  assert.deepEqual(events,['download','verify','confirm','verify','save','shutdown','install']);
});
test('fail closed for mismatched publisher, cancellation, unsaved game and stopped backend',async()=>{
  for(const opt of [{verify:async()=>false},{confirm:async()=>false},{checkpoint:async()=>false},{shutdown:async()=>{throw Error('shutdown');}},{start:async()=>{throw Error('signature');}}]){
    const {api,events}=fixture(opt);await api.check();await api.download();const status=await api.install();
    assert(!events.includes('install'));assert(status.phase==='error'||status.phase==='ready');
    if(opt.verify||opt.confirm||opt.checkpoint)assert(!events.includes('shutdown'));
    else assert(events.includes('recover'));
    if(opt.verify)assert.equal(status.reason,'signature');
    if(opt.checkpoint)assert.equal(status.reason,'save');
  }
});
test('offline and cancelled checks/downloads never hand off or retry automatically',async()=>{
  const offline=fixture({list:async()=>{throw Error('offline');}});
  assert.equal((await offline.api.check()).reason,'offline');
  const stop=signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true}));
  const checking=fixture({list:stop});const task=checking.api.check();await checking.api.cancel();
  assert.equal((await task).reason,'cancelled');
  const loading=fixture({get:(target,signal)=>stop(signal)});await loading.api.check();const task2=loading.api.download();
  await loading.api.cancel();assert.equal((await task2).reason,'cancelled');
  assert(!loading.events.includes('install'));
});
test('real bytes: SHA256, SHA512, no overwrite, independent H2 backup, unsigned Windows rejection',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'patrol-update-policy-'));
  t.after(async()=>{await fs.rm(dir,{recursive:true,force:true});});
  const target=assetTarget(release(),latest),exe=path.join(dir,file);
  await fs.writeFile(exe,executable);
  assert.equal(await checkFile(exe,target,sum),hash('sha512',executable));
  await assert.rejects(()=>checkFile(exe,target,Buffer.from('corrupt')));
  await fs.writeFile(exe,Buffer.from('not executablE'));
  await assert.rejects(()=>checkFile(exe,target,sum));
  if(process.platform==='win32')assert.equal(await readPublisher(exe),'');
  await verifyBackup(dir,current);
  const save=path.join(dir,'patrol.mv.db');await fs.writeFile(save,'isolated data');
  const copy=await verifyBackup(dir,current);
  assert.equal(await fs.readFile(copy,'utf8'),'isolated data');
  assert.equal(await verifyBackup(dir,current),copy);
  await fs.writeFile(save,'newer progress');
  assert.notEqual(await verifyBackup(dir,current),copy);
  assert.equal(await fs.readFile(copy,'utf8'),'isolated data');
  assert.equal(await fs.readFile(save,'utf8'),'newer progress');
});

test('Windows transfer uses only bound assets, verifies bytes, marks Internet zone and cleans its own cache',{skip:process.platform!=='win32'},async t=>{
  const {Readable}=require('node:stream'),{EventEmitter}=require('node:events');
  const https=require('node:https'),{download,discard}=require('../desktop/update3.cjs');
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'patrol-download-test-'));
  t.after(()=>fs.rm(home,{recursive:true,force:true}));
  const target=assetTarget(release(),latest);
  const urls=[];
  const cdn='https://release-assets.githubusercontent.com/github-production-release-asset/55/abc?test';
  t.mock.method(https,'get',(url,options,callback)=>{
    urls.push(url);assert.equal(options.rejectUnauthorized,true);
    assert.equal(options.headers.Authorization,undefined);
    const response=Readable.from(url===cdn?[executable]:url===target.checksum.url?[sum]:[]);
    response.statusCode=url===target.url?302:200;
    response.headers=url===target.url?{location:cdn}:{};
    setImmediate(()=>callback(response));return new EventEmitter();
  });
  const cached=await download(home,target,new AbortController().signal,()=>{});
  assert.deepEqual(urls,[target.checksum.url,target.url,cdn]);
  assert.equal(cached.sha512,hash('sha512',executable));
  assert((await fs.readFile(cached.file+':Zone.Identifier','utf8')).includes('ZoneId=3'));
  assert.equal(await readPublisher(cached.file),'');
  await discard(cached);assert.deepEqual(await fs.readdir(home),[]);
  const wrong={...target,sha256:'f'.repeat(64)};
  await assert.rejects(()=>download(home,wrong,new AbortController().signal,()=>{}),/checksum/);
  assert.deepEqual(await fs.readdir(home),[]);
});
test('Patrol 4 stable is a separate channel and manual installers never qualify',async()=>{
 const windows='Patrol-4.0.1-windows-x64-choose-folder-setup.exe';
 const next={...release('4.0.1'),assets:[{name:windows,state:'uploaded',size:256,digest:'sha256:'+'a'.repeat(64),browser_download_url:repo+'/download/v4.0.1/'+windows}]};
 assert.equal(choose([release('3.0.0-preview.8'),release('4.0.2-preview.1'),next],'4.0.0').version,'4.0.1');
 assert.equal(choose([next],'4.0.0').target,null);
 assert.equal(choose([next],'3.0.0-preview.5'),null);
 assert.equal(releasePage('4.0.1'),repo+'/tag/v4.0.1');
 const {api,events}=fixture({current:'4.0.0',list:async()=>[next]});
 assert.equal((await api.check()).phase,'manual');
 await api.download();await api.install();assert.deepEqual(events,[]);
});
