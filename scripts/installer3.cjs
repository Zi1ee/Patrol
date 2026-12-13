'use strict';
// Bundle a prebuilt Patrol 3 standalone tree without running the installer.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {getMakeNsisPath,getNsisPluginsPath}=require('../desktop/node_modules/app-builder-lib/out/toolsets/windows.js');
const root=path.join(__dirname,'..');
const base=path.join(root,'dist','desktop');
const appId='io.github.zi1ee.patrol3';
function ordinary(p){
  if(fs.lstatSync(p).isSymbolicLink()||fs.realpathSync(p).toLowerCase()!==path.resolve(p).toLowerCase())
    throw Error('Refusing a linked build path: '+p);
}
function walk(dir,rel=''){
  return fs.readdirSync(path.join(dir,rel),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(entry=>{
    if(!/^[a-z0-9._ -]+$/i.test(entry.name)||entry.isSymbolicLink()||(!entry.isDirectory()&&!entry.isFile()))
      throw Error('Unexpected build entry: '+entry.name);
    const file=path.join(rel,entry.name);
    ordinary(path.join(dir,file));
    if(entry.isDirectory()) return walk(dir,file);
    if(/\.(?:log|db|lnk|tmp|trace|pem|key|pfx)$/i.test(file)||/(?:^|\\)(?:test-results|\.git|userData|settings|managed-install\.json)(?:\\|$)/i.test(file))
      throw Error('Unexpected local data in build tree: '+file);
    return [file];
  });
}
function needFile(dir,p){
  if(!fs.statSync(path.join(dir,p)).isFile()) throw Error('Missing bundled file: '+p);
}
function nsisQuote(p){
  if(/["$\r\n!]/.test(p)) throw Error('Unsafe NSIS build path');
  return '"'+p+'"';
}
async function digest(file){
  const h=crypto.createHash('sha512');
  for await(const chunk of fs.createReadStream(file))h.update(chunk);
  return h.digest('hex');
}
async function main(){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Build this installer on Windows x64.');
  const variant=process.argv[2]||'Patrol-3-Update';
  if(!/^Patrol-3(?:-[A-Za-z0-9]+)?$/.test(variant)||process.argv.length>3)throw Error('Use a direct Patrol-3-* build under dist/desktop.');
  const source=path.join(base,variant);
  ordinary(source);
  for(const f of ['Patrol 3.exe','resources\\app\\package.json','resources\\app\\main.cjs','resources\\app\\update3.cjs','resources\\app\\update-preload.cjs','resources\\app\\node_modules\\semver\\package.json','resources\\server.jar','resources\\java\\bin\\java.exe','resources\\dist\\Patrol-3.html'])
    needFile(source,f);
  const pkg=JSON.parse(fs.readFileSync(path.join(source,'resources','app','package.json'),'utf8'));
  if(pkg.name!=='patrol-3'||pkg.productName!=='Patrol 3') throw Error('Unexpected standalone product');
  const version=pkg.version;
  const match=/^(3)\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})(?:-preview\.([1-9][0-9]{0,3}))?$/.exec(version);
  if(!match)throw Error('Expected a Patrol 3 semver release/preview');
  const files=walk(source);
  const group=path.join(root,'dist','installer3',version);
  fs.mkdirSync(group,{recursive:true});
  ordinary(group);
  const out=fs.mkdtempSync(path.join(group,'candidate-')); // Never overwrite an existing release candidate.
  const sources=fs.mkdtempSync(path.join(out,'build-'));
  const marker=path.join(sources,'managed-install.json');
  fs.writeFileSync(marker,JSON.stringify({appId,version})+'\n',{flag:'wx'});
  const dirs=new Set(['resources']);
  for(const f of files) for(let dir=path.dirname(f);dir!=='.';dir=path.dirname(dir)) dirs.add(dir);
  const full=[...files,'resources\\managed-install.json'];
  const checks=([...dirs].map(p=>'!insertmacro CheckEntry "$INSTDIR\\'+p+'" 1')
    .concat(full.map(p=>'!insertmacro CheckEntry "$INSTDIR\\'+p+'" 0'))).join('\r\n');
  const emit=(name,value)=>fs.writeFileSync(path.join(sources,name+'.nsh'),value+'\r\n',{flag:'wx'});
  emit('check',checks);
  let current='';
  emit('install',full.flatMap(file=>{
    const folder=path.dirname(file);
    const actions=[];
    if(current!==folder){current=folder;actions.push('SetOutPath "$INSTDIR'+(folder==='.'?'':'\\'+folder)+'"');}
    const sourceFile=file==='resources\\managed-install.json'?marker:path.join(source,file);
    actions.push('File '+nsisQuote('/oname='+path.basename(file))+' '+nsisQuote(sourceFile));
    return actions;
  }).join('\r\n'));
  emit('uninstall',full.map(file=>'Delete "$INSTDIR\\'+file+'"').concat([...dirs].sort((a,b)=>b.length-a.length).map(dir=>'RMDir "$INSTDIR\\'+dir+'"')).join('\r\n'));
  const name='Patrol-'+version+'-windows-x64-setup.exe';
  const installer=path.join(out,name);
  const makensis=await getMakeNsisPath('0.0.0'),plugins=await getNsisPluginsPath('0.0.0');
  const args=['/NOCD','/V2',...Object.entries({OUTPUT:installer,VERSION:version,VERSION_NUM:match.slice(1,4).join('.')+'.'+(match[4]||'0'),VERSION_ORDER:match.slice(1,4).join('.')+'.'+(match[4]||'65535'),ORIGINAL_FILENAME:name,GENERATED:sources,PLUGINS:path.join(plugins,'x86-unicode'),GAMEDIR:path.join(root,'desktop')}).map(([k,v])=>'/D'+k+'='+v),path.join(root,'scripts','installer3.nsi')];
  execFileSync(makensis.path,args,{stdio:'inherit',env:{...process.env,...makensis.env}});
  // Sign the compiled EXE in release CI before generating production checksum.
  // This local builder never impersonates a publisher or publishes anything.
  const sum=await digest(installer);
  fs.writeFileSync(installer+'.sha512',sum+'  '+name+'\n',{flag:'wx'});
  console.log(JSON.stringify({installer,size:fs.statSync(installer).size,sha512:sum}));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});