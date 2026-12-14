'use strict';
// Isolated desktop regression. Usage: node tests/player-aircraft.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const exe=process.env.PATROL_TEST_EXE;
assert(exe&&fs.existsSync(exe),'Set PATROL_TEST_EXE to the isolated integrated Patrol 4 build');
const selectMode=require('./mode-select.cjs');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Patrol4-player-aircraft-test-'));
const password=randomBytes(12).toString('hex')+'-7A';
const errors=[];
let app,page;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,arg){
  await page.waitForFunction(fn,arg,{polling:75,timeout:25000});
}
async function open(){
  app=await _electron.launch({executablePath:exe,cwd:process.env.PATROL_TEST_WD||path.dirname(exe),args:[
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
    '--patrol-hidden-test','--user-data-dir='+profile],timeout:30000});
  page=await app.firstWindow({timeout:30000});
  page.on('pageerror',err=>{errors.push(err.message);console.error('Page error:',err.message);});
  await page.waitForURL('http://127.0.0.1:*/',{timeout:60000});
  await wait(()=>typeof ready!=='undefined'&&ready&&ui.view==='account');
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile);
  await page.evaluate(()=>{replay.manual=true;options.quality='low';});
}
async function close(){
  // Close the real window. app.close() tears down Playwright's network routes before
  // Electron gets the close event and cancels a deliberately delayed test response.
  const ended=app.waitForEvent('close',{timeout:26000});
  await app.evaluate(({BrowserWindow})=>{setTimeout(()=>BrowserWindow.getAllWindows()[0].close(),5);});
  await ended;app=null;await sleep(1400);
}
async function click(selector){
  await page.locator(selector).last().evaluate(el=>{
    if(!el||el.disabled) throw Error('Action unavailable');
    el.click();
  },undefined,{timeout:7000});
}
const cmd=action=>click('[data-cmd="'+action+'"]');
async function sign(name,register=false){
  const type=register?'register':'login';
  if(!await page.locator('[data-account-form="'+type+'"]').count()) await cmd('account-'+type);
  await page.fill('[name=username]',name);
  await page.fill('[name=password]',password);
  if(register) await page.fill('[name=confirmation]',password);
  await click('[data-account-form] button[type=submit]');
  await wait(n=>account.profile?.username===n&&ui.view!=='account',name);
  await page.evaluate(()=>{options.quality='low';});
}
// Grant fixture-only aircraft in the single throwaway account while the app is closed.
// The three daily purchase slots and server charging are covered independently.
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const pilot='airframe_test',shots=path.join(__dirname,'..','test-results');
const hash=s=>createHash('sha256').update(s).digest('hex');
function fixture(stock,ids){
  assert.equal(stock.active,'sparrow');assert.deepEqual(Object.keys(stock.aircraft),['sparrow']);
  stock.aircraft=Object.fromEntries(ids.map(id=>[id,1]));
  const hangar=JSON.stringify(stock).replaceAll("'","''");
  assert(!app&&path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('Patrol4-player-aircraft-test-'));
  const db=path.join(profile,'patrol.mv.db');
  assert(!profile.includes(';')&&fs.realpathSync(db)===db);
  const printed=execFileSync('java',['-cp',process.env.PATROL_H2_JAR,'org.h2.tools.Shell','-url',
    'jdbc:h2:file:'+path.join(profile,'patrol').replaceAll('\\','/')+';IFEXISTS=TRUE','-user','sa','-password','','-sql',
    "UPDATE player_account SET diamonds=1000, hangar='"+hangar+"' WHERE username='airframe_test' AND (SELECT COUNT(*) FROM player_account)=1;"],
    {encoding:'utf8',windowsHide:true});
  assert.match(printed,/Update count: 1/);
}
async function equip(id){
  await click('#brief-nav [data-cmd=hangar]');
  await click('[data-aircraft="'+id+'"]');
  const action=page.locator('[data-hangar4=choose][data-item="'+id+'"]');
  if(await action.isEnabled())await action.click();
  await wait(k=>account.inventory.hangar.active===k&&!account.inventoryPending,id);
  assert(await action.isDisabled(),'active aircraft must be marked active');
  assert.equal(await page.evaluate(async()=>(await account.request('/inventory')).hangar.active),id);
  // Browsing an unselected plane must not override the deployed one.
  await click('[data-aircraft="'+(id==='sparrow'?'titan':'sparrow')+'"]');await cmd('back');
}
async function launch(mode,selected){
  if(mode==='training'){await cmd('lessons');await cmd('course');}
  else{await click('#launch');await selectMode(page,mode);}
  if(mode==='free'){
    const picker=page.locator('[data-cfg=plane]');
    assert.equal(await picker.inputValue(),await page.evaluate(()=>account.inventory.hangar.active));
    if(selected)await picker.selectOption(selected);
  }
  if(mode==='campaign'){await cmd('campaign');await cmd('level-launch');}
  else if(mode==='survival'){
    await cmd('survival-prep');
    const insured=page.locator('[data-prep=insured]');
    if(await insured.isChecked()!==!!selected)await click('[data-prep=insured]');
    await cmd('survival-launch');
  }else if(mode!=='training')await cmd('launch');
  await wait(m=>game.playing&&game.run?.config.mode===m,mode);
}
async function menu(){
  await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');await cmd('menu');await wait(()=>!game.run&&game.phase==='menu');
}
async function frame(id,cameraIndex=1,skin='default',label=''){
  const out=await page.evaluate(index=>{
    selectCamera(index);blendTime=1;camera=cameraAt(0,true);game.present(.11);
    const drawn=[],real=drawMesh;
    try{
      drawMesh=(...args)=>{if(args[1]===ship.p)drawn.push(args[0]);real(...args);};
      drawWorld();
    }finally{drawMesh=real;}
    const plane=drawn.at(-1)||[];
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    const side=index===0?.101:.62,cy=index===0?.5:.605;
    const w=world.height*side,h=w*(index===0?1:.5);
    canvas.width=index===0?164:342;canvas.height=index===0?164:171;ctx.imageSmoothingEnabled=false;
    ctx.drawImage(world,(world.width-w)/2,world.height*cy-h/2,w,h,0,0,canvas.width,canvas.height);
    return {mode:game.run.config.mode,plane:game.run.loadout.aircraft,skin:game.run.loadout.skin,
      mesh:JSON.stringify(plane.map(t=>t.points)),palette:JSON.stringify(plane.map(t=>t.color)),faces:plane.length,
      count:drawn.length,same:drawn[0]===drawn[1],pixels:canvas.toDataURL().split(',')[1]};
  },cameraIndex);
  assert.equal(out.plane,id);assert.equal(out.skin,skin);
  if(cameraIndex===2){assert.equal(out.count,0);return;}
  assert(out.same&&out.count===2&&out.faces>80&&out.faces<600);
  if(label)fs.writeFileSync(path.join(shots,'fleet-'+label+'.png'),Buffer.from(out.pixels,'base64'));
  return {geometry:hash(out.mesh),paint:hash(out.palette),pixels:hash(out.pixels)};
}
async function main(){
 try{
  assert(process.env.PATROL_H2_JAR,'Set PATROL_H2_JAR to the test H2 driver used by server/pom.xml');
  fs.mkdirSync(shots,{recursive:true});
  await open();await sign(pilot,true);
  const {shipyard,ids:fixtureIds}=await page.evaluate(()=>({shipyard:account.inventory.hangar,ids:Object.keys(patrolCatalog.aircraft)}));
  await close();fixture(shipyard,fixtureIds);
  await open();await sign(pilot);
  await page.evaluate(()=>{options.quality='medium';game.adjustQuality(0);});
  const ids=await page.evaluate(()=>Object.keys(patrolCatalog.aircraft));
  const models=[],overview=[];
  for(const id of ids){
    await equip(id);await launch('free');
    models.push(await frame(id,1,'default',id));overview.push(await frame(id,0,'default',id+'-top'));
    await frame(id,2);await menu();
    console.log('PASS selected, launched, verified run and views:',id);
  }
  const unique=field=>new Set(models.map(m=>m[field])).size;
  console.log('Unique 3D shapes, palettes, chase and overhead:',unique('geometry'),unique('paint'),unique('pixels'),new Set(overview.map(m=>m.pixels)).size);
  assert.equal(ids.length,11);
  for(const property of ['geometry','paint','pixels'])assert.equal(unique(property),ids.length);
  assert.equal(new Set(overview.map(m=>m.pixels)).size,ids.length);
  await launch('free','falcon');assert.deepEqual((await frame('falcon')).geometry,models[1].geometry);await menu();
  await equip('phoenix');await launch('free');await frame('phoenix');await menu();
  await launch('dogfight');await frame('phoenix');await menu();
  await launch('training');await frame('sparrow');await menu();
  await click('#brief-nav [data-cmd=hangar]');await click('[data-aircraft=phoenix]');
  const before=await page.evaluate(()=>account.inventory.diamonds);
  await page.locator('#skin-picker').selectOption('forest');
  assert.equal(await page.evaluate(()=>account.inventory.diamonds),before);
  await click('[data-hangar4=unlockskin][data-item=forest]');await click('#pilot-prompt [data-prompt-answer=yes]');
  await wait(()=>account.inventory.hangar.cosmetics.phoenix?.includes('forest')&&!account.inventoryPending);
  assert(!await page.evaluate(()=>account.inventory.hangar.cosmetics.sparrow?.includes('forest')));
  await click('[data-hangar4=skin][data-item=forest]');
  await wait(()=>account.inventory.hangar.skin==='forest'&&!account.inventoryPending);
  await cmd('back');await close();await open();await sign(pilot);
  assert.equal(await page.evaluate(()=>account.inventory.hangar.active),'phoenix');
  await launch('campaign');
  assert(await page.evaluate(()=>!!game.run.config.ticket));
  const painted=await frame('phoenix',1,'forest','forest');
  assert.equal(painted.geometry,models[6].geometry);assert.notEqual(painted.paint,models[6].paint);await menu();
  await launch('survival',true);await frame('sparrow');
  await page.evaluate(()=>void account.abandonSurvival());await click('#pilot-prompt [data-prompt-answer=yes]');
  await wait(()=>!game.run&&!account.expedition.active);
  await page.evaluate(()=>ui.close());
  await launch('survival',false);await frame('phoenix',1,'forest');
  assert.deepEqual(errors,[]);
  console.log('PASS free override reset, hangar vs preview, dogfight, academy, restart, real campaign/survival tickets, skins and insured starter.');
 }finally{if(app)await close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
