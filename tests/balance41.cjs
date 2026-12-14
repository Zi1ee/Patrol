'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const names=['catalog','loadout','survival','field-bay'];
const model=JSON.parse(vm.runInNewContext(names.map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+ '\n'+String.raw`
const plane=(level,gearLevels,fitted=[])=>loadout.combat({aircraft:'sparrow',level,gearLevels,fitted});
JSON.stringify({ranks:Array.from({length:8},(_,i)=>plane(i+1).hp),
  legacy:plane(5,{alloy:4},['alloy']), cap:plane(999,{alloy:999},['alloy']), max:plane(8,{alloy:10},['alloy']),
  hull:Array.from({length:14},(_,i)=>survival.enemyDurability(i+1)),
  pressure:Array.from({length:14},(_,i)=>survival.enemyPressure(i+1)),
  budgets:Array.from({length:5},(_,i)=>fieldBay.budget(i)),
  ranksField:Array.from({length:5},(_,i)=>fieldBay.rankFactor(i)),
  survivalRanks:[0,26,27,120,359].map(t=>survival.enemyLevel(t))});
`,{textFor:(a)=>a,clamp:(x,a,b)=>Math.max(a,Math.min(b,x))}));
const delta=(a,i)=>a[i]-a[i-1];
assert.deepEqual(model.ranks.slice(0,3),[100,103,106]); // keep initial steps
assert(model.legacy.hp>130 && model.legacy.hp<131.35);
assert.deepEqual(model.cap,model.max);
assert(delta(model.ranks,7)<delta(model.ranks,1));
assert.equal(model.hull[0],1);assert.equal(model.pressure[0],1);
assert(delta(model.hull,13)<delta(model.hull,1)&&delta(model.pressure,13)<delta(model.pressure,1));
assert(model.hull.at(-1)>model.hull[6] && model.hull.at(-1)<1.52);
assert(model.pressure.at(-1)>model.pressure[6] && model.pressure.at(-1)<1.26);
assert.deepEqual(model.survivalRanks,[1,1,2,5,14]);
assert.deepEqual(model.budgets.slice(0,2).map(b=>[b.pickup,b.kill,b.stage]),[[8,30,0],[8,30,30]]);
const later=model.budgets.slice(2);
assert(later.every(b=>b.pickup>=5&&b.pickup<8&&b.kill>=18&&b.kill<30&&b.stage>=18&&b.stage<30));
assert.equal(model.ranksField[1],.25);
assert(model.ranksField.at(-1)<1 && delta(model.ranksField,4)<.25);
console.log('PASS preserved starter gains, saved levels evaluated without mutation, gentler upper ranks, finite late budgets.');