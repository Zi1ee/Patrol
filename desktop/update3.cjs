'use strict';
// Patrol's narrow GitHub protocol: no configurable feed, external metadata URLs,
// auto-install-on-quit, differential executables, fallback elevation or renderer paths.
const semver=require('semver');
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),https=require('node:https');
const {createHash}=require('node:crypto'),{execFile}=require('node:child_process');
const {promisify}=require('node:util'),{Readable}=require('node:stream'),{pipeline}=require('node:stream/promises');
const repo='https://github.com/Zi1ee/Patrol/releases';
const feed='https://api.github.com/repos/Zi1ee/Patrol/releases?per_page=100';
const buildId='io.github.zi1ee.patrol3';
const versionPattern=/^[34]\.\d+\.\d+(?:-preview\.[1-9]\d*)?$/;
const valid=v=>typeof v==='string'&&versionPattern.test(v)&&semver.valid(v)===v&&
  semver.parse(v).prerelease.every(x=>x==='preview'||Number.isSafeInteger(x));
const releasePage=v=>valid(v)?repo+'/tag/v'+v:repo;
const bytesHash=(bytes)=>createHash('sha256').update(bytes).digest('hex');
async function hashFile(file,algorithm='sha256'){
  const hash=createHash(algorithm);
  for await(const bytes of fs.createReadStream(file))hash.update(bytes);
  return hash.digest('hex');
}
const nameOf=v=>'Patrol-'+v+'-windows-x64-setup.exe';
function assetTarget(release,version){
  if(!valid(version)||!Array.isArray(release?.assets)||release.tag_name!=='v'+version)return null;
  function asset(name,max){
    const matches=release.assets.filter(a=>a?.name===name);
    const a=matches[0],url=repo+'/download/v'+version+'/'+name;
    if(matches.length!==1||a.browser_download_url!==url||a.state!=='uploaded'||!Number.isSafeInteger(a.size)||
        a.size<=0||a.size>max||typeof a.digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(a.digest))return null;
    return {name,url,size:a.size,sha256:a.digest.slice(7)};
  }
  const name=nameOf(version),exe=asset(name,1024**3),checksum=asset(name+'.sha512',512);
  return exe&&checksum?{...exe,checksum,version}:null;
}
function choose(releases,current){
  if(!Array.isArray(releases)||!valid(current))throw Error('invalid');
  const preview=current.includes('-');
  let best=null;
  for(const r of releases){
    if(r?.draft!==false||r.prerelease!==preview||!r.published_at||typeof r.tag_name!=='string'||!r.tag_name.startsWith('v'))continue;
    const v=r.tag_name.substring(1);
    if(!valid(v)||semver.major(v)!==semver.major(current)||preview!==v.includes('-')||!semver.gt(v,best?.version||current))continue;
    best={version:v,target:assetTarget(r,v)};
  }
  return best;
}
function canRedirect(href){
  try{
    const u=new URL(href);
    return u.origin==='https://release-assets.githubusercontent.com'&&!u.username&&!u.password&&
      u.pathname.startsWith('/github-production-release-asset/')&&!u.hash;
  }catch{return false;}
}
async function* stream(url,max,signal){
  // Only internally constructed URLs, public anonymous requests; permit a single CDN redirect.
  if(url!==feed&&!url.startsWith(repo+'/download/v'))throw Error('invalid');
  const request=url=>new Promise((resolve,reject)=>{
    const req=https.get(url,{headers:{'User-Agent':'Patrol-3-desktop',Accept:url===feed?'application/vnd.github+json':'application/octet-stream'},
      signal,rejectUnauthorized:true,timeout:20000},resolve);
    req.on('timeout',()=>req.destroy(Error('offline'))).on('error',reject);
  });
  let response=await request(url);
  if(url!==feed&&[301,302,303,307,308].includes(response.statusCode)){
    const to=response.headers.location;response.destroy();
    if(!canRedirect(to))throw Error('invalid');
    response=await request(to);
  }
  if(response.statusCode!==200||Number(response.headers['content-length'])>max){
    response.destroy();throw Error('offline');
  }
  let total=0;
  for await(const chunk of response){
    total+=chunk.length;if(total>max)throw Error('invalid');
    yield chunk;
  }
}
async function list(signal){
  const data=[];
  try{
    for await(const b of stream(feed,4*1024**2,AbortSignal.any([signal,AbortSignal.timeout(14000)])))data.push(b);
  }catch(e){throw Error(e.message==='invalid'?'invalid':'offline');}
  try{return JSON.parse(Buffer.concat(data).toString('utf8'));}catch{throw Error('invalid');}
}
async function checkFile(file,target,sum){
  const stat=await fsp.lstat(file);
  if(!stat.isFile()||stat.size!==target.size||sum.length!==target.checksum.size||
     bytesHash(sum)!==target.checksum.sha256||await hashFile(file)!==target.sha256)throw Error('checksum');
  const sha512=await hashFile(file,'sha512');
  if(sum.toString('utf8').trimEnd()!==sha512+'  '+target.name)throw Error('checksum');
  return sha512;
}
async function discard(cached){
  if(!cached)return;
  // Only the known file in a newly created, private update directory. Never recurse.
  await fsp.unlink(cached.file).catch(()=>{});
  await fsp.rmdir(path.dirname(cached.file)).catch(()=>{});
}
async function download(home,target,controllerSignal,progress){
  const signal=AbortSignal.any([controllerSignal,AbortSignal.timeout(30*60000)]);
  const checks=[];
  for await(const b of stream(target.checksum.url,target.checksum.size,signal))checks.push(b);
  const sum=Buffer.concat(checks);
  if(bytesHash(sum)!==target.checksum.sha256)throw Error('checksum');
  const dir=await fsp.mkdtemp(path.join(home,'PatrolUpdate-'));
  const file=path.join(dir,target.name);
  try{
    let size=0,percent=-1;
    async function* bytes(){
      for await(const b of stream(target.url,target.size,signal)){
        size+=b.length;
        const n=Math.min(99,Math.floor(size*100/target.size));
        if(n!==percent){percent=n;progress(n);}
        yield b;
      }
    }
    await pipeline(Readable.from(bytes()),fs.createWriteStream(file,{flags:'wx'}),{signal});
    // Keep the Internet zone marker. Lack of ADS support never justifies a bypass.
    await fsp.writeFile(file+':Zone.Identifier','[ZoneTransfer]\r\nZoneId=3\r\n',{flag:'wx'});
    return {file,sha512:await checkFile(file,target,sum)};
  }catch(e){await discard({file});throw e;}
}

// Fail closed if Windows trust, the running publisher, signed file metadata, or
// the release checksum cannot be verified. No URL/filename/script comes from IPC.
// At handoff the same file is locked against writes/deletes through ShellExecute.
const signatureScript=String.raw`
$ErrorActionPreference='Stop'
$p=$env:PATROL_CANDIDATE
$f=[IO.File]::Open($p,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
try {
  $s=Get-AuthenticodeSignature -LiteralPath $p
  if ($s.Status -ne 'Valid' -or $s.SignatureType -ne 'Authenticode' -or !$s.SignerCertificate) {throw 'signature'}
  $id=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($s.SignerCertificate.RawData)).Replace('-','').ToLowerInvariant()
  if ($env:PATROL_EXPECTED) {
    $v=[Diagnostics.FileVersionInfo]::GetVersionInfo($p)
    if ($id -cne $env:PATROL_EXPECTED -or $v.ProductName -cne 'Patrol 3' -or $v.ProductVersion -cne $env:PATROL_VERSION -or $v.OriginalFilename -cne [IO.Path]::GetFileName($p)) {throw 'signature'}
    $hash=[BitConverter]::ToString([Security.Cryptography.SHA512]::Create().ComputeHash($f)).Replace('-','').ToLowerInvariant()
    if ($hash -cne $env:PATROL_CHECKSUM) {throw 'checksum'}
    if ($env:PATROL_EXECUTE -eq 'yes') {
      if ((Get-Content -LiteralPath $p -Stream Zone.Identifier) -notcontains 'ZoneId=3') {throw 'zone'}
      Start-Process -FilePath $p -ArgumentList '--updated' -WorkingDirectory $env:SystemRoot -PassThru | Out-Null
    }
  }
  [Console]::Write($id)
} finally {$f.Dispose()}
`;
async function readPublisher(file,expected='',version='',sha512='',execute=false){
  if(process.platform!=='win32'||!path.isAbsolute(file)||!process.env.SystemRoot)return '';
  if(execute&&!expected)return '';
  if(expected&&(!/^[0-9a-f]{64}$/.test(expected)||!valid(version)||!(/^[0-9a-f]{128}$/).test(sha512)||
      path.basename(file)!==nameOf(version)))return '';
  try{
    const ps=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
    const {stdout}=await promisify(execFile)(ps,['-NoProfile','-NonInteractive','-Command',signatureScript],{
      windowsHide:true,timeout:execute?120000:40000,cwd:process.env.SystemRoot,
      env:{...process.env,PATROL_CANDIDATE:file,PATROL_EXPECTED:expected,PATROL_VERSION:version,
        PATROL_CHECKSUM:sha512,PATROL_EXECUTE:execute?'yes':'no',PSModulePath:path.join(path.dirname(ps),'Modules')}});
    return /^[0-9a-f]{64}$/.test(stdout)?stdout:'';
  }catch{return '';}
}
function isManaged(resources,version){
  try{
    const m=JSON.parse(fs.readFileSync(path.join(resources,'managed-install.json'),'utf8'));
    return valid(version)&&m.appId===buildId&&m.version===version;
  }catch{return false;}
}
// Called only before starting the local Java process on a newly installed version,
// or after that process has exited successfully for an update. No migration editing.
async function verifyBackup(home,version){
  if(!valid(version))throw Error('invalid');
  const db=path.join(home,'patrol.mv.db'),dir=path.join(home,'PatrolBackups');
  const stat=await fsp.lstat(db).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!stat)return null;
  if(!stat.isFile())throw Error('save');
  await fsp.mkdir(dir,{recursive:true});
  if(!(await fsp.lstat(dir)).isDirectory())throw Error('save');
  const hash=await hashFile(db),file=path.join(dir,'before-'+version+'-'+hash+'.mv.db');
  try{await fsp.copyFile(db,file,fs.constants.COPYFILE_EXCL);}
  catch(e){if(e.code!=='EEXIST')throw e;}
  if(!(await fsp.lstat(file)).isFile()||await hashFile(file)!==hash||await hashFile(db)!==hash)throw Error('save');
  return file;
}

function createUpdater(io){
  const {managed,current,publisher}=io,trusted=Boolean(managed&&typeof publisher==='string'&&/^[a-f0-9]{64}$/.test(publisher));
  let state={phase:'idle',current,latest:'',progress:0,managed,trusted,reason:''};
  let active=null,offer=null,cached=null,disposed=false;
  const get=()=>({...state});
  const update=(phase,reason='',progress=0)=>{
    state={...state,phase,reason,progress,latest:offer?.version||''};
    if(!disposed)io.notify(get());
    return get();
  };
  const reason=e=>['invalid','offline','signature','checksum','save','busy'].includes(e?.message)?e.message:'failed';
  const forget=async()=>{const prev=cached;cached=null;if(prev)await io.discard(prev);};
  const idle=()=>!active&&!disposed&&state.phase!=='installing';
  async function check(){
    if(!idle()||cached)return get();
    active=new AbortController();offer=null;update('checking');
    try{
      const releases=await io.list(active.signal);
      active.signal.throwIfAborted();
      offer=choose(releases,current);
      if(!offer)return update('current');
      if(!trusted||!offer.target)return update('manual',!managed?'portable':!trusted?'unsigned':'invalid');
      return update('available');
    }catch(e){return active.signal.aborted?update('idle','cancelled'):update('error',reason(e));}
    finally{active=null;}
  }
  async function fetchUpdate(){
    if(!idle()||!trusted||!offer?.target||state.phase!=='available')return get();
    active=new AbortController();update('downloading');
    try{
      cached=await io.get(offer.target,active.signal,n=>update('downloading','',n));
      active.signal.throwIfAborted();
      if(!await io.verify(cached,offer.version))throw Error('signature');
      active.signal.throwIfAborted();
      return update('ready','',100);
    }catch(e){
      await forget();
      return active.signal.aborted?update('available','cancelled'):update('error',reason(e));
    }finally{active=null;}
  }
  async function install(){
    if(!idle()||!trusted||!offer?.target||!cached||state.phase!=='ready')return get();
    update('installing','',100);
    let stopped=false;
    try{
      if(!await io.confirm(offer.version))return update('ready','cancelled',100);
      if(!await io.verify(cached,offer.version))throw Error('signature');
      if(!await io.checkpoint())throw Error('save');
      if(disposed)throw Error('busy');
      stopped=true;
      await io.shutdown(offer.version);
      await io.start(cached,offer.version);
      return get();
    }catch(e){
      if(stopped)await io.recover();
      if(e.message==='save'&&!stopped)return update('ready','save',100);
      await forget();return update('error',reason(e));
    }
  }
  async function cancel(){
    if(active)active.abort();
    else if(idle()&&cached){const removed=forget();update('available','cancelled');await removed;}
    return get();
  }
  async function dispose(){
    disposed=true;active?.abort();
    if(state.phase!=='installing')await forget();
  }
  return {state:get,check,download:fetchUpdate,install,cancel,dispose};
}
module.exports={choose,releasePage,assetTarget,canRedirect,createUpdater,checkFile,verifyBackup,readPublisher,
  list,download,discard,isManaged};
