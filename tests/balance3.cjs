const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const data=['catalog','loadout','campaign'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n');
const {catalog,loadout,campaign}=vm.runInNewContext(data+'\n;({catalog:patrolCatalog,loadout,campaign})',{clamp:(x,a,b)=>Math.max(a,Math.min(b,x))});
const {aircraft,items,campaign:r,economy:e}=catalog;
const table=(headers,rows)=>[headers,headers.map(()=>':---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n';
const gear=Object.entries(items).filter(([,item])=>item.mods);
const base=gear.filter(([,item])=>!item.recipe);
const recipes=gear.filter(([,item])=>item.recipe);
assert.equal(Object.keys(aircraft).length,8);assert.equal(recipes.length,10);assert.equal(base.length,16);
assert.equal(campaign.scenarios.length,30);
assert.equal(new Set(catalog.goals.map(g=>g.id)).size,catalog.goals.length);
const names=mods=>Object.entries(mods).map(([k,v])=>loadout.labels[k][1]+(v>0?' +':' ')+v).join('、');
const report=[
  '# 关卡、战机与装备数值',
  '由 node tests/balance3.cjs --docs 按当前配置生成。速度、转向、射速、伤害以基础倍率为 1。冷却单位为秒。战力仅用来对比搭配，不作为起飞门槛。',
  '## 成长与经济',
  '新账号获得 '+e.coins+' 金币、'+e.diamonds+' 钻石、雀鹰、合金、火力芯片、420 发机炮弹、12 枚导弹和 2 个维修组件。飞行员每 500 经验一级，最高 50 级。每次战机升级消耗当前等级 × 2 零件、当前等级 × '+e.upgradeBase+' 金币，战机每 5 点经验抵扣 1 金币，最多抵扣本次费用的四分之一。最高 5 级。每级生命 +5，机炮伤害倍率 +0.024，护甲 +0.009，速度倍率 +0.012。',
  '### 经济模拟',
  '以下按全程一星和全程三星两条路线统计余额，含初始资金与章节奖励。不计算消费、成就、任务和生存收益。关卡奖励只计首次。'
];
function simulate(perfect){
  let coins=e.coins,gems=e.diamonds,parts=0;
  return campaign.scenarios.map(({id})=>{
    const gold=(id<=5?r.cadetBase+id*r.cadetStep:Math.min(r.cap,r.base+id*r.step));
    if(id<=5) assert.ok(gold>=200&&gold<=500);
    coins+=gold;
    parts+=id%5===0?r.chapterParts:r.parts;
    if(id%5===0){coins+=r.chapterBase+id*r.chapterStep;gems+=r.chapterGems+id/5;}
    if(perfect){coins+=r.threeStars;gems++;}
    return {coins,gems,parts,gold};
  });
}
const low=simulate(false),high=simulate(true);
assert.ok(low[4].coins>=aircraft.falcon.price);
assert.ok(high[29].coins>=aircraft.titan.price);
report.push(table(['通关','一星金币','三星金币','一星钻石','三星钻石','零件'],[5,10,15,20,25,30].map(stage=>{
  const a=low[stage-1],b=high[stage-1];return [stage,a.coins,b.coins,a.gems,b.gems,b.parts];
})));
report.push('## 六章任务','每关一星解锁下一关。限时内完成主目标得一星，速度和剩余机体分别加一星。表中首通金币另加首次三星 '+r.threeStars+' 金币和 1 钻石。每章末关另加 '+r.chapterBase+' + 关卡编号 × '+r.chapterStep+' 金币和 '+r.chapterGems+' + 章序号钻石。',
  table(['关','章节','任务','目标','时限 / 秒','速度星 / 秒','机体星','首通金币'],campaign.scenarios.map((s,i)=>[s.id,campaign.chapters[Math.floor(i/5)][1],s.title[1],s.brief,s.limit,s.par,s.hull+'%',low[i].gold])));
report.push('## 机库','未装备、一级的基础属性。其余属性与上限见 src/loadout.js。雀鹰和猎隼的短时加速、蝰蛇速射、幻影机动、风暴追踪持续 5 秒。护盾和修复即时生效。',
  table(['名称','售价','槽','生命','护甲','速度','转向','射速','机炮伤害','导弹量','技能','冷却','战力'],Object.entries(aircraft).map(([id,p])=>{
    const b=loadout.combat({...loadout.starter,aircraft:id});
    return [p.zh+' '+p.name,p.price,b.slots,b.hp,b.armor,b.speed,b.turn,b.gunRate,b.gunDamage,b.missiles,loadout.skills[b.skill][1],b.cooldown,loadout.power(b)];
  })));
const initial=loadout.combat();
for(const [id,item] of gear){
  const next=loadout.combat({...loadout.starter,fitted:[id]});
  for(const k of Object.keys(item.mods)) assert.notEqual(initial[k],next[k],id+' '+k);
  assert.deepEqual(next,loadout.combat({...loadout.starter,fitted:[id,id,id]}));
  if(item.recipe){
    const price=item.recipe.reduce((sum,k)=>sum+items[k].price,e.craftFee);
    assert.ok(Math.floor(item.price*e.sellRate)<price,'craft resale arbitrage '+id);
  }
}
assert.equal(loadout.combat({...loadout.starter,fitted:['plate','alloy']}).hp,132);
assert.deepEqual(initial,loadout.combat({...loadout.starter,fitted:[]}));
assert.equal(loadout.combat(loadout.starter,{gunRate:99}).gunRate,1.68);
report.push('## 模块及配方','仓库合成每次额外消耗 '+e.craftFee+' 金币和 '+e.craftParts+' 零件。出售可回收标价的 '+e.sellRate*100+'%，向下取整。拆解返还等于品阶的零件。局内合成不收取账号资源，组合效果按一半加入本局，需撤离才能保留成品。护甲和各倍率使用小数增量。护盾为有限吸收值，碰撞防护与防御为次数。',
  table(['装备','标价','系列','材料','属性增量'],gear.map(([,p])=>[p.zh,p.price,p.tag,p.recipe?.map(k=>items[k].zh).join(' + ')||'基础',names(p.mods)])),
  '同系列两件启动额外效果，四件时羁绊数值乘 1.65。装备去重，基础值、等级、模块、羁绊和局内强化合并后限制上限。主动技能按时效另算。',
  table(['系列','两件增益'],Object.entries(loadout.synergies).map(([id,mods])=>[id,names(mods)])),
  '## 成就与任务', table(['代号','周期','目标','金币','钻石','零件'],catalog.goals.map(g=>[g.id,g.period,g.zh,g.coins,g.diamonds,g.parts])));
if(process.argv.includes('--docs'))fs.writeFileSync('docs/数值与图鉴-3.md',report.join('\n\n').trimEnd()+'\n');
console.log({items:gear.length,recipes:recipes.length,goals:catalog.goals.length,low:low.at(-1),high:high.at(-1)});
