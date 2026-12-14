'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const ctx=vm.createContext({loadout:{starter:{aircraft:'sparrow'},skins:{}},account:{},
  game:{run:null,random(){throw Error('art cannot consume simulation RNG')}},
  palette:{dark:[.1,.1,.1],iron:[.4,.4,.4]},
  V:(...p)=>p,add:(a,b)=>a.map((x,i)=>x+b[i]),mul:(a,s)=>a.map(x=>x*s),
  mixV:(a,b,s)=>a.map((x,i)=>x+(b[i]-x)*s),
  face:(mesh,color,...points)=>mesh.push({color,points}),
  meshTube:(mesh,rings,colors)=>mesh.push({rings,colors})
});
const read=p=>fs.readFileSync(__dirname+'/../src/'+p+'.js','utf8');
for(const f of ['catalog','item-art','airframes'])vm.runInContext(read(f),ctx);
const evalIn=s=>vm.runInContext(s,ctx),hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const aircraft=evalIn('Object.keys(patrolCatalog.aircraft)');
assert.deepEqual(['aurora','kestrel','manta'].filter(id=>aircraft.includes(id)),['aurora','kestrel','manta']);
const signatures=new Set();
for(const id of aircraft){
  assert(evalIn('itemArt.icon('+JSON.stringify(id)+')').includes('viewBox'));
  assert(id==='sparrow'||evalIn('patrolCatalog.aircraft.'+id+'.diamondPrice')>0);
  const model=evalIn('game.run={loadout:{aircraft:'+JSON.stringify(id)+',skin:"default"}};playerAirframes.current()');
  signatures.add(hash(model.mesh.map(x=>x.points||x.rings)));
}
assert.equal(signatures.size,aircraft.length);
for(const id of evalIn('Object.keys(patrolCatalog.items)'))assert(evalIn('itemArt.icon('+JSON.stringify(id)+')'));
const enemies=evalIn('Array.from({length:72},(_,id)=>playerAirframes.enemy(id,18125))');
assert.equal(hash(enemies),hash(evalIn('Array.from({length:72},(_,id)=>playerAirframes.enemy(id,18125))')));
assert(new Set(enemies.map(m=>hash(m.mesh.map(x=>x.points||x.rings)))).size>=4);
assert(new Set(enemies.map(m=>hash(m.mesh.map(x=>x.color||x.colors)))).size>=10);
const backgrounds=[];
vm.runInContext(read('mode-art'),ctx);
for(const mode of ['free','dogfight','campaign','survival']){
 const css=evalIn('patrolModeArt.background("'+mode+'")');
 assert(css.startsWith('url("data:image/svg+xml,'));
 const svg=decodeURIComponent(css.slice('url("data:image/svg+xml,'.length,-2));
 assert(svg.startsWith('<svg'));assert(svg.includes('feGaussianBlur'));assert(!/<(?:script|image)\b/i.test(svg));
 backgrounds.push(hash(svg));
}
assert.equal(new Set(backgrounds).size,4);
console.log('Verified',aircraft.length,'distinct flight silhouettes, catalog icon coverage, isolated deterministic enemy cosmetics, four inline landscape plates.');