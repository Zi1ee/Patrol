const {request}=require("playwright-core");
const {strict:assert}=require("node:assert");
const {username,coins}=require('../test-results/latest-pilot.json');
(async()=>{
 const api=await request.newContext({baseURL:process.env.PATROL_TEST_URL||'http://127.0.0.1:18767/'});
 try{
   const session=await (await api.get('api/session')).json();
   const result=await api.post('api/login',{form:{username,password:'Flight-81-valley'},headers:{[session.header]:session.token}});
   assert.equal(result.status(),204);
   const restored=await (await api.get('api/profile')).json();
   assert.equal(restored.coins,coins);
   assert.equal((await (await api.get('api/campaign')).json()).stars[1],3);
   assert.ok((await (await api.get('api/goals')).json()).entries.find(x=>x.id==='first').claimed);
   assert.equal((await (await api.get('api/inventory')).json()).hangar.items.bastion,1);
   console.log('Profile, purchases, campaign, claim and crafting persisted after server restart.');
 }finally{await api.dispose();}
})().catch(error=>{console.error(error);process.exitCode=1;});
