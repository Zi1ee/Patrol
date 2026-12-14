const {chromium}=require('playwright-core');
const {existsSync,readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

async function main(){
  const input=JSON.parse(readFileSync(0,'utf8'));
  const file=resolve(__dirname,'../dist/Patrol-3.html');
  if(createHash('sha256').update(readFileSync(file)).digest('hex')!==input.build) throw Error('Replay build mismatch');
  const executablePath=process.env.PATROL_CHROME||[
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'
  ].find(existsSync);
  const browser=await chromium.launch({executablePath,headless:true,timeout:9000,args:['--enable-unsafe-swiftshader']});
  try{
    const context=await browser.newContext({offline:true,viewport:{width:960,height:600}});
    const page=await context.newPage();
    await page.goto(pathToFileURL(file).href,{timeout:9000});
    await page.waitForFunction(()=>ready,null,{timeout:9000});
    await page.evaluate(({seed,level,loadout,insured})=>{
      replay.manual=true;
      options.quality='low';options.muted=true;
      game.startRound({mode:level?'campaign':'survival',formal:true,difficulty:'easy',level,seed,loadout,insured});
    },input);
    await page.waitForFunction(()=>game.playing,null,{timeout:4000});
    const result=await page.evaluate(trace=>{
      let frames=0;
      for(const [frame,count] of trace){
        // Requote each zero-time order against the trusted simulation. The
        // request cannot specify a balance, cost or inventory outcome.
        if(count===0){
          if(!fieldBay.replayCommand(game.run,frame))return {valid:false};
          continue;
        }
        if(!replay.valid(frame)||!Number.isInteger(count)||count<1)return {valid:false};
        for(let n=0;n<count;n++){
          if(!game.playing) return {valid:false};
          flightTick(frame);frames++;
        }
      }
      const run=game.run;
      return {valid:game.phase==='end',stars:run.finish?.stars??0,kills:run.kills,frames,
        metrics:{meters:Math.floor(run.distance*1000),boost:+!!run.fullBoost,doubleRoll:+!!run.doubleRoll,chain:run.bestChain||0,
          missileKills:run.weaponKills.missile||0,elite:run.eliteKills||0,survivalBoss:run.bossKills||0},
        damage:Math.round(run.damage),taken:Math.round(run.taken),shots:run.shots,survival:run.expedition?survival.result(run):null};
    },input.trace);
    process.stdout.write(JSON.stringify(result));
  }finally{await browser.close();}
}
main().catch(error=>{process.stderr.write(String(error.message));process.exitCode=1;});
