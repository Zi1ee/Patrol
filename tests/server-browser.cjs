const {chromium}=require('playwright-core');
const {existsSync}=require('node:fs');
const {randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');
const chooseMode=require('./mode-select.cjs');

const url=process.env.PATROL_TEST_URL||'http://127.0.0.1:18765/';
const executablePath=process.env.PATROL_CHROME||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'
].find(existsSync);

async function main(){
  const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:780}});
    const errors=[];
    page.on('response',async response=>{
      if(response.status()>=500) console.warn(response.url(),response.status(),await response.text());
    });
    const shot=async name=>{if(process.argv.includes('--screens'))await page.screenshot({path:'docs/screenshots/3.0/'+name+'.png'});};
    page.on('pageerror',error=>errors.push(error.message));
    async function waitFor(condition,timeout=15000){
      const end=Date.now()+timeout;
      while(Date.now()<end){
        if(await page.evaluate(condition)) return;
        await page.waitForTimeout(70);
      }
      throw Error('Timed out: '+condition.toString()+' '+JSON.stringify(await page.evaluate(()=>[ready,ui.view,account.profile?.username,game.phase,game.run?.time,game.run?.settlementError]))+' '+JSON.stringify(errors)+' '+await page.locator('.account-status').allTextContents());
    }
    const username='pilot_'+randomBytes(5).toString('hex');
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/session')),page.goto(url)]);
    await waitFor(()=>ready&&ui.view==='account');
    await page.locator('[name=username]').fill(username);
    await page.locator('[name=password]').fill('Flight-81-valley');
    await page.locator('[name=confirmation]').fill('Flight-81-valley');
    await page.locator('[data-account-form] button[type=submit]').click();
    await waitFor(()=>ready&&account.profile&&ui.view==='lessons');
    assert.equal(await page.evaluate(()=>account.profile.coins),3000);
    await page.locator('[data-cmd=back]').last().click();
    await page.locator('#launch').click();
    await chooseMode(page,'campaign');
    await page.locator('[data-cmd=campaign]').click();
    await page.locator('[data-level="2"]').click();
    assert.equal(await page.locator('[data-cmd=level-launch]').count(),0);
    await page.locator('[data-level="1"]').click();
    await shot('campaign');
    await page.locator('[data-cmd=level-launch]').click();
    await waitFor(()=>game.playing&&game.run.config.formal);
    await waitFor(()=>game.phase==='end'&&!!game.run.settlement,45000);
    const settlement=await page.evaluate(()=>game.run.settlement);
    assert.equal(settlement.level,1);
    assert.equal(settlement.stars,3);
    assert.equal(settlement.coins,375);
    const fraud=await page.evaluate(async()=>{
      const path='/campaign/'+game.run.config.ticket+'/settle';
      const duplicate=await account.request(path,{method:'POST',data:[]});
      const profile=await account.request('/profile');
      const second=await account.request('/campaign/start',{method:'POST',data:{level:2}});
      const rejected=await account.request('/campaign/'+second.id+'/settle',{method:'POST',data:{stars:3,coins:999999}})
        .then(()=>false,()=>true);
      return {duplicate,profile,rejected};
    });
    assert.deepEqual(fraud.duplicate,settlement);
    assert.equal(fraud.profile.coins,3375);
    assert.ok(fraud.rejected);
    await page.reload();
    await waitFor(()=>account.profile?.coins===3375&&account.campaign?.stars[1]===3);
    await waitFor(()=>ready&&!!account.goals);
    await page.locator('#brief-nav [data-cmd=achievements]').click();
    await page.locator('[data-claim=first]').click();
    await waitFor(()=>account.profile.coins===3475);
    const reward=await page.evaluate(async()=>{
      await account.request('/goals/first/all',{method:'POST'});
      const denied=await account.request('/goals/final/all',{method:'POST'}).then(()=>false,()=>true);
      const profile=await account.request('/profile');
      return {denied,coins:profile.coins,diamonds:profile.diamonds};
    });
    assert.deepEqual(reward,{denied:true,coins:3475,diamonds:31});
    await shot('goals');
    await page.locator('[data-cmd=back]').last().click();
    await shot('lobby');
    await page.locator('#brief-nav [data-cmd=hangar]').click();
    await shot('hangar');
    await page.locator('#patrol-dialog [data-cmd=back]').last().click();
    await page.locator('#brief-nav [data-cmd=shop]').click();
    await page.locator('[data-market4=tab][data-item=equipment]').click();
    await page.locator('[data-market4=buy][data-item=plate]').click();
    await page.locator('#pilot-prompt [data-prompt-answer=yes]').click();
    await waitFor(()=>account.inventory.hangar.items.plate===1);
    await page.locator('#patrol-dialog [data-cmd=back]').last().click();
    await page.locator('#brief-nav [data-cmd=account-warehouse]').click();
    await page.locator('[data-gear-row=plate] .market4-more').focus();
    await page.keyboard.press('Shift+F10');
    await page.locator('[role=menuitem][data-market4=toggle]').click();
    await waitFor(()=>account.inventory.hangar.fitted.includes('plate'));
    const armor=await page.evaluate(()=>loadout.combat(loadout.snapshot(account.inventory.hangar)).armor);
    assert.ok(armor>.1);
    const named=await page.evaluate(async()=>{
      const order=(action,item)=>account.request('/inventory',{method:'POST',data:{requestId:crypto.randomUUID(),action,item,quantity:1}});
      await order('save','armor');await order('toggle','plate');
      await order('protect','plate');
      const locked=await order('sell','plate').then(()=>false,()=>true);
      await order('protect','plate');
      return {locked,inventory:await order('apply','armor')};
    });
    assert.ok(named.locked);
    assert.deepEqual(named.inventory.hangar.fitted,['plate']);
    assert.equal(named.inventory.hangar.experience.sparrow,151);
    const twice=await page.evaluate(async()=>{
      const order={requestId:crypto.randomUUID(),action:'buy',item:'cannon',quantity:1};
      const first=await account.request('/inventory',{method:'POST',data:order});
      const second=await account.request('/inventory',{method:'POST',data:order});
      return {first,second};
    });
    assert.deepEqual(twice.first,twice.second);
    assert.equal(twice.first.hangar.items.cannon,520);

    await page.evaluate(()=>game.menu());
    await page.locator('#launch').click();
    await chooseMode(page,'survival');
    await page.locator('[data-cmd=survival-prep]').click();
    await page.locator('[data-cmd=survival-launch]').click();
    await waitFor(()=>game.playing&&game.run.expedition);
    await page.keyboard.down('q');
    await waitFor(()=>game.phase==='end'&&!!game.run.settlement,65000);
    await waitFor(()=>!game.run.settling);
    await page.keyboard.up('q');
    await shot('extraction');
    const expedition=await page.evaluate(()=>game.run.settlement);
    assert.equal(expedition.level,0);
    assert.equal(expedition.stars,1);
    assert.ok(expedition.cargo.parts>=1);
    const gear=await page.evaluate(async()=>{
      const order=(action,item)=>account.request('/inventory',{method:'POST',data:{requestId:crypto.randomUUID(),action,item,quantity:1}});
      const duplicate=await account.request('/campaign/'+game.run.config.ticket+'/settle',{method:'POST',data:[]});
      const failure=await order('buy','titan').then(()=>false,()=>true);
      const crafted=await order('craft','bastion').then(()=>false,()=>true);
      await order('toggle','plate');
      const stock=await order('craft','bastion');
      await order('buy','plate');
      await order('toggle','plate');
      return {failure,crafted,stock,duplicate};
    });
    assert.deepEqual(gear.duplicate,expedition);
    assert.ok(gear.failure&&gear.crafted);
    assert.equal(gear.stock.hangar.items.bastion,1);
    assert.equal(gear.stock.hangar.items.plate,undefined);
    assert.equal(gear.stock.hangar.items.alloy,undefined);
    assert.equal(gear.stock.parts,0);
    const loss=await page.evaluate(async()=>{
      const a=await account.request('/inventory');
      const risk={insured:false,ammo:100,missiles:3,repairs:1};
      const ticket=await account.request('/survival/start',{method:'POST',data:risk});
      const denied=await account.request('/survival/start',{method:'POST',data:risk}).then(()=>false,()=>true);
      await account.request('/survival/'+ticket.id+'/abandon',{method:'POST'});
      await account.request('/survival/'+ticket.id+'/abandon',{method:'POST'});
      const b=await account.request('/inventory');
      return {before:a.hangar.items,after:b.hangar.items,denied};
    });
    assert.ok(loss.denied);
    assert.equal(loss.after.cannon,loss.before.cannon-100);
    assert.equal(loss.after.missile,loss.before.missile-3);
    assert.equal(loss.after.plate,undefined);
    // Real registered pilot, real local API and real warehouse controls. The older
    // replay tests above still run unchanged before this transaction.
    const saleLines=['alloy','firechip'];
    const batch=await page.evaluate(async ids=>{
      for(const item of ids)await account.mutateInventory({action:'buy',item,quantity:1});
      const current=account.inventory;
      return {coins:current.coins,parts:current.parts,owned:Object.fromEntries(ids.map(id=>[id,current.hangar.items[id]])),
        proceeds:ids.reduce((sum,id)=>sum+Math.floor(patrolCatalog.items[id].price*patrolCatalog.economy.sellRate),0)};
    },saleLines);
    assert.ok(batch.proceeds>0&&saleLines.every(id=>batch.owned[id]>0));
    await page.evaluate(()=>game.menu());
    await page.locator('#brief-nav [data-cmd=account-warehouse]').click();
    await page.locator('[data-market4=batch-start]').click();
    for(const id of saleLines)await page.locator('[data-batch-check='+id+']').check();
    await page.locator('[data-market4=batch-review]').click();
    await page.locator('#pilot-prompt [data-prompt-answer=no]').click();
    assert.equal(await page.evaluate(() => account.request('/inventory').then(s=>s.coins)),batch.coins);
    await page.locator('[data-market4=batch-review]').click();
    const [receiptResponse]=await Promise.all([
      page.waitForResponse(response=>response.url().endsWith('/api/inventory/batch-sell')&&response.request().method()==='POST'),
      page.locator('#pilot-prompt [data-prompt-answer=yes]').click()
    ]);
    assert.equal(receiptResponse.status(),200);
    const receipt=await receiptResponse.json();
    assert.equal(receipt.soldCount,2);
    assert.equal(receipt.coinsAwarded,batch.proceeds);
    assert.equal(receipt.inventory.parts,batch.parts);
    assert.equal(receipt.inventory.coins,batch.coins+batch.proceeds);
    for(const id of saleLines)assert.equal(receipt.inventory.hangar.items[id]||0,batch.owned[id]-1);
    await page.reload();
    await waitFor(()=>ready&&!!account.profile&&!!account.inventory);
    const persisted=await page.evaluate(()=>account.request('/inventory'));
    assert.equal(persisted.coins,receipt.inventory.coins);
    for(const id of saleLines)assert.equal(persisted.hangar.items[id]||0,batch.owned[id]-1);
    require('node:fs').mkdirSync('test-results',{recursive:true});
    require('node:fs').writeFileSync('test-results/latest-pilot.json',JSON.stringify({username,coins:await page.evaluate(async()=>(await account.request('/profile')).coins)}));
    assert.deepEqual(errors,[]);
    console.log('Account, verified campaign, forged and repeated settlement, purchases, gear, verified survival extraction, risk loss, and a persisted UI bulk sale passed.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
