'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const config=fs.readFileSync('src/config.js','utf8'),replay=fs.readFileSync('src/replay.js','utf8');
const select=(saved={})=>vm.runInNewContext(config+'\n'+replay+'\nJSON.stringify({keys:options.keys,brake:replay.bit("brake"),frame:replay.capture({trace:[],config:{mode:"free"}}),idle:replay.idle})',{game:{},input:{keys:new Set(['KeyE'])},localStorage:{getItem:()=>JSON.stringify({options:saved})},clamp:(x,a,b)=>Math.min(Math.max(x,a),b)});
const baseline=JSON.parse(select());
assert.equal(baseline.keys.cannon,'KeyJ');assert.equal(baseline.keys.launch,'KeyU');assert.equal(baseline.keys.brake,'KeyE');assert.equal(baseline.keys.skill,'KeyI');assert.equal(baseline.keys.upgrade3,'Digit3');assert.equal(baseline.keys.discard,'KeyK');assert.equal(baseline.frame,baseline.idle|baseline.brake);
assert(!('powerUp' in baseline.keys));assert(!('powerDown' in baseline.keys));
const migrated=JSON.parse(select({keyLayout:2,keys:{cannon:'Mouse0',launch:'Mouse2',roll:'KeyY',skill:'KeyX',discard:'KeyJ',upgrade1:'KeyZ',upgrade2:'KeyC',upgrade3:'KeyV'}})).keys;
assert.equal(migrated.cannon,'KeyJ');assert.equal(migrated.launch,'KeyU');assert.equal(migrated.roll,'KeyY');assert.equal(migrated.skill,'KeyI');assert.equal(migrated.discard,'KeyK');
assert.equal(new Set(Object.values(migrated)).size,Object.keys(migrated).length);
console.log('PASS keyboard defaults, custom legacy binding migration and centered deterministic held brake.');

const stats=vm.runInNewContext(['catalog','loadout','survival'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+
  '\nJSON.stringify({low:loadout.combat({aircraft:"sparrow",level:1,fitted:["alloy"]}),next:loadout.combat({aircraft:"sparrow",level:2,fitted:["alloy"]}),cap:loadout.combat({aircraft:"sparrow",level:80,fitted:["alloy"],gearLevels:{alloy:80}}),max:loadout.combat({aircraft:"sparrow",level:8,fitted:["alloy"],gearLevels:{alloy:10}}),earliest:survival.enemyLevel(0),middle:survival.enemyLevel(148),last:survival.enemyLevel(359),campaign:survival.enemyLevel(0,30)})',
  {clamp:(x,a,b)=>Math.min(Math.max(x,a),b)});
const levels=JSON.parse(stats);
assert(levels.next.hp>levels.low.hp && levels.next.hp-levels.low.hp<5);
assert.deepEqual(levels.cap,levels.max);
assert.equal(levels.earliest,1);
assert(levels.earliest<levels.middle && levels.middle<levels.last && levels.campaign>levels.middle);
console.log('PASS gentler rank gains, capped levels and gradual fictional enemy tiers.');
