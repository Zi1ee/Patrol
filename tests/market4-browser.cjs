'use strict';
// Isolated renderer test: loopback HTTP fixture, no game process, live DB, or external network.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const browsers=[process.env.PATROL_CHROMIUM,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].filter(Boolean);
const executablePath=browsers.find(p=>fs.existsSync(p));
assert(executablePath,'Set PATROL_CHROMIUM to a Chromium executable');
const html=fs.readFileSync(path.resolve(__dirname,'../dist/Patrol-3.html'));
const state={coins:40000,diamonds:60,parts:20,resetAt:'2099-01-01T00:00:00Z',
  offers:[{id:'falcon',coins:4200,diamonds:4,purchased:false},{id:'guardian',coins:5300,diamonds:5,purchased:true},{id:'viper',coins:6300,diamonds:6,purchased:false}],
  upgradeCosts:{alloy:{coins:200,parts:2},sparrow:{coins:400,parts:2}},cosmeticPrices:{sand:8,forest:11,prism:30,sunrise:12,bluehour:20},
  hangar:{aircraft:{sparrow:1,guardian:2},active:'sparrow',experience:{},items:{
    alloy:2,firechip:1,plate:1,feeder:1,rounds:1,thruster:1,steering:1,radarchip:1,tracker:1,rack:1,cell:1,repair:1,bumper:1,shield:1,ward:1,tank:1,
    overclock:1,heavyfire:1,bastion:1,barrier:1,precision:1,salvo:1,vector:1,renewal:1,impact:1,sustain:1,cannon:20,sand:1},
    fitted:['alloy','firechip'],locked:[],presets:{},gearLevels:{alloy:3},cosmetics:{},liveries:{sparrow:'default'},skin:'default'}
};
const commands=[],receipts=new Set();
let failFirstProtect=true,failFirstBatch=true,staleNextBatch=false;
function response(res,data){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
const server=http.createServer(async(req,res)=>{
  if(req.url==='/ui'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);return;}
  if(req.url==='/api/session'){response(res,{header:'x-csrf-token',token:'fixture'});return;}
  if(!['/api/inventory','/api/inventory/batch-sell'].includes(req.url)){response(res,[]);return;}
  if(req.method==='GET'){response(res,state);return;}
  const list=[];for await(const chunk of req)list.push(chunk);
  const order=JSON.parse(Buffer.concat(list));commands.push(order);
  if(req.url.endsWith('batch-sell')){
    if(staleNextBatch){
      staleNextBatch=false;state.hangar.locked.push('tracker');
      res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({code:'batch_stale',inventory:state}));return;
    }
    if(!receipts.has(order.requestId)){
      assert.equal(order.items.length,2);
      assert(order.expectedCoins>0);
      for(const {item,quantity,owned} of order.items){
        assert.equal(state.hangar.items[item],owned);
        assert.equal(quantity,1);
        delete state.hangar.items[item];
      }
      state.coins+=order.expectedCoins;receipts.add(order.requestId);
    }
    if(failFirstBatch){failFirstBatch=false;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({code:'upstream_retry'}));return;}
    response(res,{inventory:state,coinsAwarded:order.expectedCoins,soldCount:2});return;
  }
  if(!receipts.has(order.requestId)){
    receipts.add(order.requestId);
    const bay=state.hangar;
    if(order.action==='protect')bay.locked=bay.locked.includes(order.item)?bay.locked.filter(x=>x!==order.item):[...bay.locked,order.item];
    if(order.action==='toggle')bay.fitted=bay.fitted.includes(order.item)?bay.fitted.filter(x=>x!==order.item):[...bay.fitted,order.item];
    if(order.action==='buy'&&order.currency){
      const offer=state.offers.find(item=>item.id===order.item);
      assert(offer&&!offer.purchased);
      bay.aircraft[order.item]=1;state[order.currency]-=offer[order.currency];offer.purchased=true;
    }
    if(order.action==='unlockskin'){
      bay.cosmetics[order.aircraft]??=[];bay.cosmetics[order.aircraft].push(order.item);state.diamonds-=state.cosmeticPrices[order.item];
    }
  }
  // Simulate a committed action followed by an ambiguous upstream result. An abrupt
  // socket close alone can be retried by Chromium before the application sees it.
  if(order.action==='protect'&&failFirstProtect){failFirstProtect=false;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({code:'upstream_retry'}));return;}
  await new Promise(resolve=>setTimeout(resolve,100));
  response(res,state);
});
async function main(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-first-run','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1100,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/ui');
    await page.waitForFunction(()=>typeof ready!=='undefined'&&ready,null,{timeout:45000});
    await page.evaluate(data=>{
      options.language='zh';
      account.profile={id:'market-render-test',username:'markettest',level:7,coins:data.coins,diamonds:data.diamonds,parts:data.parts,pilotXp:1000};
      account.inventory=data;account.loadGoals=async()=>{};ui.refresh();ui.open('account-warehouse');
    },state);
    const snap=async(name)=>{
      if(!process.env.PATROL_TEST_SHOTS)return;
      fs.mkdirSync(process.env.PATROL_TEST_SHOTS,{recursive:true});
      await page.screenshot({path:path.join(process.env.PATROL_TEST_SHOTS,name+'.png')});
    };
    assert.equal(await page.locator('[data-gear-side=fitted]').count(),2);
    assert(await page.locator('[data-gear-side=spare]').count()>20);
    assert.equal(await page.locator('#market4-menu:visible').count(),0);
    assert.equal(await page.locator('[data-market4=protect]:visible').count(),0);
    const spares=page.locator('[data-market-scroll=spares]');
    const target=page.locator('[data-gear-row=repair][data-gear-side=spare] [data-market4=context]');
    await target.scrollIntoViewIfNeeded();
    await target.click({button:'right'});
    const menu=page.locator('#market4-menu');
    assert.equal(await menu.locator('[role=menuitem]').count(),6);
    await page.keyboard.press('End');assert(await page.evaluate(()=>document.activeElement.dataset.market4==='compare'));
    await page.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);
    assert(await target.evaluate(node=>node===document.activeElement));
    await page.keyboard.press('Shift+F10');assert.equal(await menu.isVisible(),true);
    let pos=await spares.evaluate(el=>el.scrollTop);
    assert(pos>0);
    await menu.locator('[data-market4=protect]').click();
    await page.locator('#pilot-notices').getByText(/连接中断/).waitFor({timeout:8000}).catch(async error=>{console.error({commands,errors,state:await page.evaluate(()=>({pending:account.inventoryPending,notice:document.querySelector('#pilot-notices')?.textContent,view:ui.view,active:document.activeElement.outerHTML.slice(0,140)}))});throw error;});
    assert(!await page.evaluate(()=>account.inventory.hangar.locked.includes('repair')));
    await target.focus();await page.keyboard.press('Shift+F10');
    await menu.locator('[data-market4=protect]').click();
    await page.waitForFunction(()=>account.inventory.hangar.locked.includes('repair'));
    assert.equal(commands.length,2);assert.equal(commands[0].requestId,commands[1].requestId);
    assert.equal(await spares.evaluate(el=>el.scrollTop),pos);
    assert.equal(await target.evaluate(node=>node===document.activeElement),true);
    await page.mouse.move(0,0);
    await target.hover();const tip=page.locator('[data-gear-tip]');
    await tip.waitFor();assert((await tip.innerText()).length>0);
    await page.mouse.move(0,0);await tip.waitFor({state:'hidden'});
    await target.press('Shift+F10');await menu.locator('[data-market4=compare]').click();
    assert.equal(await page.locator('[data-gear-row=repair] [data-market4=compare-pick]').count(),0);
    await page.locator('[data-gear-row=plate] [data-market4=compare-pick]').click();
    await page.locator('.market4-compare41 table').waitFor();
    await page.keyboard.press('Escape');assert.equal(await page.locator('.market4-compare41').count(),0);
    const alloy=page.locator('[data-gear-side=fitted][data-gear-row=alloy] button[data-market4=context]');
    await alloy.press('Shift+F10');
    assert.match(await menu.locator('[data-market4=upgrade]').innerText(),/200 金币/);
    await page.keyboard.press('Escape');
    assert.match(await page.locator('[data-gear-counts]').innerText(),/装备总数/);
    await page.locator('[data-market4=batch-start]').click();
    assert.equal(await page.locator('[data-batch-check=repair],[data-batch-check=alloy]').count(),0);
    for(const id of ['plate','feeder'])await page.locator('[data-batch-check='+id+']').check();
    const before=commands.length;
    const expected=await page.evaluate(()=>['plate','feeder'].reduce((n,id)=>n+Math.floor(patrolCatalog.items[id].price*patrolCatalog.economy.sellRate),0));
    await page.locator('[data-market4=batch-review]').click();
    assert.match(await page.locator('#pilot-prompt').innerText(),new RegExp(expected+' 金币'));
    await page.locator('#pilot-prompt [data-prompt-answer=no]').click();
    assert.equal(commands.length,before);
    for(let attempt=0;attempt<2;attempt++){
      await page.locator('[data-market4=batch-review]').click();
      await page.locator('#pilot-prompt [data-prompt-answer=yes]').click();
      await page.waitForFunction(()=>!account.inventoryPending);
    }
    await page.locator('[data-market4=batch-start]').waitFor();
    assert.equal(commands.at(-1).requestId,commands.at(-2).requestId);
    assert.equal(commands.at(-1).expectedCoins,expected);
    assert.equal(await page.locator('[data-gear-row=plate]').count(),0);
    await page.locator('[data-market4=batch-start]').click();
    for(const id of ['tracker','rounds'])await page.locator('[data-batch-check='+id+']').check();
    staleNextBatch=true;
    const staleAt=commands.length;
    await page.locator('[data-market4=batch-review]').click();
    await page.locator('#pilot-prompt [data-prompt-answer=yes]').click();
    await page.waitForFunction(()=>account.inventory.hangar.locked.includes('tracker'));
    await page.locator('[data-batch-check=tracker]').waitFor({state:'detached'});
    assert(await page.locator('[data-batch-check=rounds]').isChecked());
    assert.equal(commands.length,staleAt+1,'new stock is not submitted without consent');
    await page.locator('[data-market4=batch-cancel]').click();
    await snap('patrol4-warehouse');
    const moved=page.locator('[data-gear-row=tank][data-gear-side=spare] [data-market4=context]');
    await moved.focus();await page.keyboard.press('Shift+F10');await menu.locator('[data-market4=toggle]').click();
    await page.locator('[data-gear-row=tank][data-gear-side=fitted]').waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.marketFocus),'context:tank:fitted');
    await page.locator('[data-market4=tab][data-item=recipes]').click();
    assert(await page.locator('article[data-recipe]').count()>0);

    await page.evaluate(()=>ui.open('shop'));
    assert.equal(await page.locator('[data-daily-offer]').count(),3);
    assert.equal(await page.locator('[data-daily-offer=guardian][data-sold=true]').count(),1);
    assert.equal(await page.locator('[data-daily-offer=sparrow]').count(),0);
    const buy=page.locator('[data-daily-offer=falcon] [data-currency=diamonds]');
    await buy.click();
    await page.locator('#pilot-prompt [data-prompt-answer=yes]').click();
    await page.locator('[data-daily-offer=falcon][data-sold=true]').waitFor();
    assert.equal(await page.locator('[data-daily-offer]').count(),3);
    assert.equal(commands.at(-1).currency,'diamonds');
    assert.equal(await page.evaluate(()=>account.inventory.hangar.aircraft.falcon),1);
    assert.equal(await page.evaluate(()=>account.profile.level),7);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.marketFallback),'offer:falcon');
    await snap('patrol4-shop');
    await page.locator('[data-market4=tab][data-item=supplies]').click();
    assert.equal(await page.locator('[data-market4=buy]').count(),3);
    await page.locator('[data-market4=tab][data-item=equipment]').click();
    await page.locator('#market4-category').selectOption('armor');
    assert(await page.locator('[data-market4=buy]').count()>0);
    assert.equal(await page.locator('.market4-stock').getByText('砂岩涂装').count(),0);

    await page.evaluate(()=>ui.open('hangar'));
    assert.equal(await page.locator('[data-aircraft]').count(),3);
    await page.locator('[data-aircraft=falcon]').click();
    assert.equal(await page.locator('#aircraft-preview').getAttribute('data-aircraft-id'),'falcon');
    assert((await page.locator('.hangar4-detail>header b').innerText()).includes('Lv.1'));
    const count=commands.length;
    const canvas=page.locator('#aircraft-preview');
    const old=await canvas.evaluate(c=>c.toDataURL());
    await page.locator('#skin-picker').selectOption('prism');
    assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),old);
    assert.equal(commands.length,count);
    assert.equal(await page.evaluate(()=>account.inventory.hangar.liveries.falcon),undefined);
    const unlock=page.locator('[data-hangar4=unlockskin]');
    assert((await unlock.innerText()).includes('30 钻石'));
    await unlock.click();await page.locator('#pilot-prompt [data-prompt-answer=no]').click();
    assert.equal(commands.length,count);
    await unlock.click();await page.locator('#pilot-prompt [data-prompt-answer=yes]').click();
    await page.locator('[data-hangar4=skin]').waitFor();
    assert.equal(commands.length,count+1);
    assert.equal(commands.at(-1).aircraft,'falcon');
    assert.equal(await page.evaluate(()=>account.inventory.hangar.liveries.falcon),undefined);
    assert.equal(await page.evaluate(()=>account.profile.diamonds),26);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'skin-picker');
    await snap('patrol4-hangar');
    await page.setViewportSize({width:390,height:730});
    for(const view of ['account-warehouse','shop','hangar']){
      await page.evaluate(id=>ui.open(id),view);
      await page.locator('[data-market-screen="'+view+'"]').waitFor();
      assert(await page.locator('#patrol-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),view+' overflows dialog');
      await snap('patrol4-'+view+'-narrow');
    }
    const tracked=commands.length;
    await page.evaluate(()=>Promise.all([account.mutateInventory({action:'protect',item:'alloy'}),account.mutateInventory({action:'protect',item:'alloy'})]));
    assert.equal(commands.length,tracked+1,'identical pending edits coalesce into one POST');
    assert.deepEqual(errors,[]);
    console.log('Pass: transient properties, keyboard/right-click upgrade, A/B comparison, bulk cancellation, idempotent retry and stale quote review, retained scroll/focus, daily offers, cosmetic preview/unlock and narrow layouts.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
