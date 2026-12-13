const {chromium}=require('playwright-core');
const {existsSync,writeFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const executablePath=process.env.PATROL_CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe',
'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
async function capture(){
 const browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:700}});
  page.setDefaultTimeout(6500);
  await page.goto(pathToFileURL(resolve('dist/Patrol-3.html')).href);
  await page.waitForFunction(()=>ready);
  const recorder=await browser.newPage();
  await recorder.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=1120;canvas.height=700;
    const c=canvas.getContext('2d');
    window.recording=new MediaRecorder(canvas.captureStream(24),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000});
    const parts=[];
    recording.ondataavailable=e=>parts.push(e.data);
    window.done=new Promise(resolve=>recording.onstop=()=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(parts));
    });
    window.paint=async data=>{
      const image=new Image();image.src='data:image/jpeg;base64,'+data;await image.decode();c.drawImage(image,0,0);
      if(recording.state==='inactive') recording.start();
    };
  });
  await page.bringToFront();
  const cdp=await page.context().newCDPSession(page);
  let frames=0,active=true;
  cdp.on('Page.screencastFrame',async({data,sessionId})=>{
    if(!active) return;
    await recorder.evaluate(d=>paint(d),data).catch(()=>{});
    frames++;await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:90,everyNthFrame:3});
  await page.waitForTimeout(1000);
  await page.click('#brief-nav [data-cmd=lessons]');await page.click('[data-lesson="1"]');await page.waitForTimeout(1200);
  await page.click('[data-cmd=practice]');await page.waitForFunction(()=>game.playing);
  await page.waitForTimeout(600);await page.keyboard.down('a');await page.waitForTimeout(1100);await page.keyboard.up('a');
  await page.keyboard.down('d');await page.waitForFunction(()=>game.phase==='end');await page.keyboard.up('d');
  await page.waitForTimeout(700);await page.click('#patrol-dialog [data-cmd=lessons]');await page.click('[data-lesson="11"]');await page.waitForTimeout(1000);
  await page.click('[data-cmd=practice]');await page.waitForFunction(()=>game.playing&&game.run?.gunReady);
  await page.waitForTimeout(430);await page.mouse.down();await page.waitForFunction(()=>game.phase==='end');await page.mouse.up();
  await page.waitForTimeout(1200);await page.click('#patrol-dialog [data-cmd=lessons]');await page.click('[data-lesson="22"]');await page.waitForTimeout(850);
  await page.click('[data-cmd=practice]');await page.waitForFunction(()=>game.playing);
  await page.waitForFunction(()=>game.phase==='end');await page.waitForTimeout(700);
  await cdp.send('Page.stopScreencast');active=false;await page.waitForTimeout(200);
  if(frames<30) throw Error('Too few frames');
  const data=await recorder.evaluate(()=>{recording.stop();return done;});
  writeFileSync('docs/screenshots/3.0/academy.webm',Buffer.from(data,'base64'));
  console.log('Recorded frames',frames,'Bytes',Buffer.from(data,'base64').length);
 }finally{await browser.close();}
}
capture().catch(e=>{console.error(e);process.exitCode=1;});
