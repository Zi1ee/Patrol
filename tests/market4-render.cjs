'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const locale=(en,zh)=>zh;
const player={level:7,coins:10000,diamonds:40,parts:6};
const model={coins:10000,diamonds:40,parts:6,resetAt:'2099-01-01T00:00:00Z',offers:[
  {id:'falcon',coins:4200,diamonds:4,purchased:false},{id:'titan',coins:19200,diamonds:18,purchased:true}],
  upgradeCosts:{alloy:{coins:200,parts:2},sparrow:{coins:400,parts:2}},cosmeticPrices:{sand:8},
  hangar:{aircraft:{sparrow:1,titan:3},active:'sparrow',experience:{},items:{alloy:2,firechip:1,cannon:20},
    fitted:['alloy'],locked:[],presets:{},gearLevels:{alloy:3},cosmetics:{},liveries:{sparrow:'default'},skin:'default'}};
const ctx={textFor:locale,window:{},document:{addEventListener(){},querySelector(){return null}},$(){return null;},
  account:{inventory:model,profile:player},itemArt:{icon:id=>'<i data-icon="'+id+'"></i>'},
  flightDeck:{recipe:(id,item,data,esc,description,order)=>order('craft',id,'合成')},survival:{lootName:id=>id},
  loadout:{labels:{hp:['HP','生命'],armor:['Armor','护甲'],speed:['Speed','速度'],turn:['Turn','转向'],gunRate:['Fire','射速'],missiles:['Capacity','导弹容量']},
    snapshot:s=>({fitted:s.fitted,aircraft:s.active,level:s.aircraft[s.active]}),power:()=>100,
    combat:p=>({hp:p.level*100,armor:.03,speed:1,turn:1,gunRate:1,missiles:10,slots:3,skill:'boost',cooldown:22,tags:{}}),
    skins:{sand:[]},skills:{boost:['Boost','推进强化']},synergies:{}}
};
vm.createContext(ctx);
for(const file of ['catalog.js','market4.js','hangar.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),ctx,{filename:file});
ctx.uiContext={word:locale,esc:String,button:()=>'',nav:buttons=>buttons.join(''),finishButton:()=>''};
const get=expr=>vm.runInContext(expr,ctx);
const [title,shop]=get('market4.contents("shop",uiContext)');
assert.equal(title,'商店');assert.match(shop,/猎隼/);assert.match(shop,/4200 金币/);assert.match(shop,/4 钻石/);assert.match(shop,/已购买/);
assert.doesNotMatch(shop,/雀鹰|砂岩涂装/);
const [warehouse,gear]=get('market4.contents("account-warehouse",uiContext)');
assert.equal(warehouse,'仓库');assert.match(gear,/data-gear-side="fitted"/);assert.match(gear,/data-gear-side="spare"/);
assert.match(gear,/aria-sort|<thead/);assert.doesNotMatch(gear,/data-order="(?:sell|recycle|protect|toggle)"/);
const menu=get('market4.gearActions(account.inventory,"alloy","spare")');
assert.match(gear,/data-market4="batch-start"/);assert.match(gear,/data-gear-tip/);assert.match(gear,/data-gear-counts/);assert.equal(menu.length,6);assert.deepEqual(Array.from(menu,action=>action.action),['toggle','protect','sell','recycle','upgrade','compare']);
assert.equal(menu[0].disabled,true);
const [hangar,planes]=get('hangar.contents(uiContext)');
assert.equal(hangar,'机库');assert.match(planes,/data-aircraft="sparrow"/);assert.match(planes,/data-aircraft="titan"/);assert.doesNotMatch(planes,/data-aircraft="falcon"/);
assert.match(planes,/Lv\.1/);assert.doesNotMatch(planes,/Lv\.7/);
assert.ok(planes.indexOf('导弹容量')<planes.indexOf('推进强化'));
assert.match(planes,/400 金币/);assert.match(planes,/炫彩/);
console.log('Pass: separate rendered routes, server offers, six context actions with direct upgrade, individual aircraft levels, and explicit currencies.');
