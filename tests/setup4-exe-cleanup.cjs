'use strict';
// Isolated Windows regression: only explicitly selected verified old EXE may be recycled.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const {createHash}=require('node:crypto');
const root=process.env.PATROL_SETUP_TEST_ROOT;
const known=process.env.PATROL_LEGACY_PORTABLE;
const legacySha='48bd7191590013ebb1019e6df6d54dcfb9b26e5f0487d3b184c0be6ac7d28a72';
if(!root||!known||!path.isAbsolute(root)||!path.isAbsolute(known))throw Error('Provide verified fixture and legacy artifact paths.');
assert.ok(/^e:\\(?:P4REL-bd8bc23|P4EXE-CLR(?:-[A-Za-z0-9-]+)?)$/i.test(root),'Dedicated Windows test workspace only');
assert.ok(fs.statSync(root).isDirectory()&&!fs.lstatSync(root).isSymbolicLink());
const test=path.join(root,'build','test-preview41.exe');
const hash=p=>{
  const fd=fs.openSync(p,'r'),h=createHash('sha256'),chunk=Buffer.alloc(1024*1024);
  try { let n=0;while((n=fs.readSync(fd,chunk,0,chunk.length,null)))h.update(chunk.subarray(0,n)); }
  finally { fs.closeSync(fd); }
  return h.digest('hex');
};
assert.equal(hash(known),legacySha,"Use the verified publicly shipped old portable EXE.");
const show=(result,msg)=>result.error||result.cleanupError||msg||JSON.stringify(result);
function haveBin(original,expected,result){
  if(result.recycleDestination){
    const entry=result.recycleDestination;
    assert.match(entry,/^E:\\\$RECYCLE\.BIN\\S-[^\\]+\\\$R[^\\]+\.exe$/i);
    assert.equal(hash(entry),expected,'Native Shell result in Recycle Bin must be the identical file.');
    return;
  }
  const cmd=[
    "$ErrorActionPreference='Stop'",
    "$original=$env:PATROL_TEST_RECYCLED",
    "$caller=New-Object -ComObject Shell.Application",
    "$bin=$caller.Namespace(10); if(-not $bin){throw 'Shell Recycle Bin inaccessible'}",
    "$folder=[IO.Path]::GetDirectoryName($original);$base=[IO.Path]::GetFileName($original);$stem=[IO.Path]::GetFileNameWithoutExtension($original)",
    "$items=$bin.Items(); $items.Filter(64,$base+';'+$stem)",
    "$hit=@($items|Where-Object { ($_.Name -ieq $base -or $_.Name -ieq $stem) -and $_.ExtendedProperty('System.Recycle.DeletedFrom') -ieq $folder })",
    "if($hit.Count -ne 1){throw 'Exact fixture item missing from the Windows Recycle Bin'}",
    "$p=$hit[0].Path; if($p -notmatch '^E:\\\\[$]RECYCLE[.]BIN\\\\S-[^\\\\]+\\\\[$]R[^\\\\]+[.]exe$'){throw 'Unexpected fixture item path'}",
    "(Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant()"
  ].join('\n');
  const bin=cp.execFileSync('pwsh',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(cmd,'utf16le').toString('base64')],{
    env:{...process.env,PATROL_TEST_RECYCLED:original},windowsHide:true,timeout:12000,encoding:'utf8'
  });
  assert.equal(bin.trim(),expected,'Only accept a real Windows Recycle Bin item with identical bytes.');
}
function make(label){
  const fixture=fs.mkdtempSync(path.join(root,'Fixture-'));
  for(const child of ['Desktop','Games','Legacy','SyntheticSave'])fs.mkdirSync(path.join(fixture,child));
  const target=path.join(fixture,'Games','Patrol');
  const portable=path.join(fixture,'Legacy','Patrol-3.0.0-preview.5-windows-x64-portable.exe');
  const oldOther=path.join(fixture,'Legacy','leave-this-file.txt');
  const save=path.join(fixture,'SyntheticSave','example.mv.db');
  fs.writeFileSync(oldOther,'Synthetic unrelated file: '+label,{flag:'wx'});
  fs.writeFileSync(save,'Synthetic account marker: '+label,{flag:'wx'});
  const saveHash=hash(save),otherHash=hash(oldOther);
  const env={...process.env,PATROL_SETUP_FIXTURE:fixture};
  function run(...flags){
    const out=cp.spawnSync(test,['install',target,...flags],{env,encoding:'utf8',timeout:210000,maxBuffer:1024*1024,windowsHide:true});
    assert.equal(out.error,undefined);
    assert.equal(out.status,0,out.stderr);
    const result=JSON.parse(out.stdout.replace(/^\uFEFF/,'').trim());
    assert.equal(hash(save),saveHash,'Setup must not change unrelated synthetic data.');
    assert.equal(hash(oldOther),otherHash,'Setup must preserve every other old folder file.');
    if(result.ok){
      assert.ok(fs.existsSync(path.join(target,'Patrol 3.exe')));
      assert.ok(fs.existsSync(result.shortcut));
      assert.ok(path.resolve(result.shortcut).startsWith(path.join(fixture,'Desktop')+path.sep));
    }
    return result;
  }
  return {fixture,target,portable,run,copy:()=>fs.copyFileSync(known,portable,fs.constants.COPYFILE_EXCL)};
}
function selected(file){return '--legacy-exe='+file;}
function kept(c,result,exe,content){
  assert.notEqual(result.recycled,true,show(result,'No item may be recycled for a refused or canceled selection.'));
  assert.ok(fs.existsSync(exe),'The old EXE must remain in place.');
  assert.equal(hash(exe),content||legacySha);
}
const suites=[];
{
 const c=make('explicit standalone');c.copy();
 const result=c.run(selected(c.portable));
 assert.equal(result.ok,true,show(result));
 assert.equal(result.recycled,true,'Explicit supported standalone selection must recycle that EXE');
 assert.equal(fs.existsSync(c.portable),false);
 haveBin(c.portable,legacySha,result);
 suites.push('verified standalone to real Recycle Bin');
}
if(process.env.PATROL_PREVIOUS_STABLE_PORTABLE){
  const stable=process.env.PATROL_PREVIOUS_STABLE_PORTABLE;
  const stableSha='d772efd50ed4f92256b9b8d761f4f4e3382ee2aa50698dbc822668c4bebeea3a';
  assert.equal(hash(stable),stableSha,'Exact shipped 4.0 portable is required.');
  const c=make('explicit standalone stable 4.0');
  const old=path.join(path.dirname(c.portable),'Patrol-4.0.0-windows-x64-portable.exe');
  fs.copyFileSync(stable,old,fs.constants.COPYFILE_EXCL);
  const result=c.run(selected(old));
  assert.equal(result.ok,true,show(result));
  assert.equal(result.recycled,true,show(result,'Explicit exact official 4.0 portable must recycle during 4.1 setup.'));
  assert.equal(fs.existsSync(old),false);
  haveBin(old,stableSha,result);
  suites.push('verified shipped stable 4.0 standalone to real Recycle Bin');
}
if(!process.env.PATROL_SETUP_FOCUS){
 {
  const c=make('default keep');c.copy();
  const result=c.run();
  assert.equal(result.ok,true,show(result));
  kept(c,result,c.portable);
  suites.push('default keep');
 }
 {
  const c=make('cancel selection');c.copy();
  const result=c.run(selected(c.portable),'cleanup-cancel');
  kept(c,result,c.portable);
  suites.push('cleanup cancellation leaves original');
 }
 {
  const c=make('cancel complete installation');c.copy();
  const result=c.run(selected(c.portable),'cancel');
  assert.equal(result.ok,false,'Cancel installation must not publish a new program.');
  assert.equal(fs.existsSync(path.join(c.target,'Patrol 3.exe')),false);
  kept(c,result,c.portable);
  suites.push('installation cancellation leaves original and no new executable');
 }
 {
  const c=make('native unavailable');c.copy();
  const result=c.run(selected(c.portable),'fail-recycle');
  assert.equal(result.ok,true,show(result,'A successful new installation survives refused cleanup.'));
  assert.ok(result.cleanupError,'A refused recycle must explain why it left the old file.');
  kept(c,result,c.portable);
  suites.push('unavailable Recycle Bin has no permanent-delete fallback');
 }
 {
  const c=make('wrong binary');
  fs.writeFileSync(c.portable,'Different file intentionally named like Patrol.',{flag:'wx'});
  const before=hash(c.portable);
  const result=c.run(selected(c.portable));
  kept(c,result,c.portable,before);
  suites.push('unverified content left alone');
 }
 {
  const c=make('hardlink aliases');c.copy();
  const alias=path.join(path.dirname(c.portable),'Alias to original.exe');
  fs.linkSync(c.portable,alias);
  const result=c.run(selected(c.portable));
  kept(c,result,c.portable);assert.equal(hash(alias),legacySha);
  suites.push('hardlinked candidates rejected');
 }
 {
  const c=make('ancestor junction');c.copy();
  const aliasDir=path.join(c.fixture,'Alias directory');
  fs.symlinkSync(path.dirname(c.portable),aliasDir,'junction');
  const alias=path.join(aliasDir,path.basename(c.portable));
  const result=c.run(selected(alias));
  kept(c,result,c.portable);
  suites.push('junction alias rejected');
 }
 {
  const c=make('current packaged release');
  const active=process.env.PATROL_CURRENT_ZIP_TREE;
  const activeExe=path.join(active||'','Patrol 3.exe');
  assert.ok(active&&path.isAbsolute(active)&&fs.statSync(activeExe).isFile());
  fs.copyFileSync(activeExe,path.join(path.dirname(c.portable),'Patrol 3.exe'),fs.constants.COPYFILE_EXCL);
  const here=path.dirname(c.portable);
  fs.mkdirSync(path.join(here,'resources'));
  fs.mkdirSync(path.join(here,'resources','app'));
  for(const f of ['resources/server.jar','resources/app/package.json'])fs.copyFileSync(path.join(active,f),path.join(here,f),fs.constants.COPYFILE_EXCL);
  const actual=path.join(here,'Patrol 3.exe'),before=hash(actual);
  const result=c.run(selected(actual));
  kept(c,result,actual,before);
  suites.push('current packaged executable with same Electron binary stays');
 }
 {
  const c=make('old extracted archive');
  const legacy=process.env.PATROL_LEGACY_ZIP_TREE;
  const oldExe=path.join(legacy||'','Patrol 3.exe');
  assert.ok(legacy&&path.isAbsolute(legacy)&&fs.statSync(oldExe).isFile());
  const folder=path.dirname(c.portable);
  const actual=path.join(folder,'Patrol 3.exe');
  fs.copyFileSync(oldExe,actual,fs.constants.COPYFILE_EXCL);
  const expected=hash(actual);
  fs.mkdirSync(path.join(folder,'resources'));
  fs.mkdirSync(path.join(folder,'resources','app'));
  const still=new Map();
  for(const f of ['resources/server.jar','resources/app/package.json']){
    const to=path.join(folder,f);
    fs.copyFileSync(path.join(legacy,f),to,fs.constants.COPYFILE_EXCL);
    still.set(to,hash(to));
  }
  const result=c.run(selected(actual));
  assert.equal(result.ok,true,show(result));
  assert.equal(result.recycled,true,show(result,'An exact supported extracted old build may be selected.'));
  assert.equal(fs.existsSync(actual),false);
  for(const [p,digest] of still)assert.equal(hash(p),digest);
  haveBin(actual,expected,result);
  suites.push('verified ZIP old EXE only; original package+JAR preserved');
 }
}
console.log(JSON.stringify({ok:true,suites}));
