'use strict';
// Inspect, extract and hash in a new directory. Never execute the installer.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..');
const sha=async(file)=>{
  const h=crypto.createHash('sha512');
  for await(const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
};
function walk(root,rel=''){
  return fs.readdirSync(path.join(root,rel),{withFileTypes:true}).flatMap(entry=>{
    const file=path.join(rel,entry.name);
    assert(!entry.isSymbolicLink()&&fs.realpathSync(path.join(root,file)).toLowerCase()===path.resolve(root,file).toLowerCase(),'Unexpected linked file: '+file);
    if(entry.isDirectory())return walk(root,file);
    assert(entry.isFile(),'Expected regular file: '+file);
    return [file];
  });
}
async function main(){
  const [supplied,variant='Patrol-3-Update']=process.argv.slice(2);
  assert(supplied&&/^Patrol-3(?:-[A-Za-z0-9]+)?$/.test(variant),'Usage: node scripts/verify-installer3.cjs <setup.exe> [Patrol-3-Update]');
  const installer=path.resolve(supplied);
  const source=path.join(root,'dist','desktop',variant);
  const packageId=JSON.parse(fs.readFileSync(path.join(source,'resources','app','package.json'),'utf8'));
  const version=packageId.version;
  const name='Patrol-'+version+'-windows-x64-setup.exe';
  assert.equal(path.basename(installer),name);
  assert.equal(fs.realpathSync(installer).toLowerCase(),installer.toLowerCase());
  const digest=await sha(installer);
  assert.equal(fs.readFileSync(installer+'.sha512','utf8'),digest+'  '+name+'\n','SHA-512 mismatch');
  const winpath=process.env.SystemRoot;
  const ps=path.join(winpath,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const actual=JSON.parse(execFileSync(ps,['-NoProfile','-NonInteractive','-Command',
    '$x=(Get-Item -LiteralPath $env:PATROL_VERIFY_SETUP).VersionInfo; '+
    '$x | Select-Object ProductName,ProductVersion,OriginalFilename | ConvertTo-Json -Compress'],
    {encoding:'utf8',env:{...process.env,PATROL_VERIFY_SETUP:installer}}).trim());
  assert.deepEqual(actual,{ProductName:'Patrol 3',ProductVersion:version,OriginalFilename:name});
  // The official full 7-Zip CLI is required: bundled 7za does not read NSIS.
  const seven=process.env.PATROL_FULL_7ZIP_EXE||path.join(process.env.ProgramFiles,'7-Zip','7z.exe');
  assert(path.isAbsolute(seven)&&path.basename(seven).toLowerCase()==='7z.exe'&&fs.existsSync(seven),'Set PATROL_FULL_7ZIP_EXE to the official full 7-Zip CLI');
  const out=fs.mkdtempSync(path.join(path.dirname(installer),'inspect-'));
  execFileSync(seven,['x','-y','-bb0','-o'+out,installer],{stdio:'inherit'});
  let extracted=out;
  if(fs.existsSync(path.join(out,'$INSTDIR','Patrol 3.exe')))extracted=path.join(out,'$INSTDIR');
  let files=walk(extracted);
  function nsisFiles(f){
    return /^(?:\$PLUGINSDIR|\$TEMP)(?:\\|$)/.test(f)||f==='[NSIS].nsi'||f==='Uninstall Patrol 3.exe';
  }
  files=files.filter(f=>!nsisFiles(f));
  const marker='resources\\managed-install.json';
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(extracted,marker),'utf8')),{appId:'io.github.zi1ee.patrol3',version});
  const originals=walk(source);
  assert.deepEqual(files.sort(),[...originals,marker].sort(),'Package contains omitted or extra program entries');
  for(const file of originals)assert.equal(await sha(path.join(extracted,file)),await sha(path.join(source,file)),'Mismatched file '+file);
  console.log(JSON.stringify({verifiedSourceFiles:originals.length,sha512:digest,productVersion:version,extracted}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});