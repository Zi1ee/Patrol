'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const at=(...parts)=>path.resolve(__dirname,'..',...parts);
const variant=process.env.PATROL_BUILD_VARIANT||'';
if(variant&&!/^[A-Za-z0-9]{1,32}$/.test(variant))throw Error('Invalid local build variant');
const output=at('dist/desktop/Patrol-3'+(variant?'-'+variant:'')),resources=path.join(output,'resources');
fs.mkdirSync(resources,{recursive:true});
const local=at('dist/desktop/win-unpacked');
const reuse=fs.existsSync(path.join(local,'Patrol.exe'))&&fs.readFileSync(path.join(local,'version'),'utf8').trim()===require('../desktop/package.json').devDependencies.electron;
const runtime=reuse?local:path.dirname(require('../desktop/node_modules/electron'));
const copy=(source,target)=>fs.cpSync(source,target,{recursive:true,force:true});
for(const file of fs.readdirSync(runtime)){
  if(file==='resources') continue;
  copy(path.join(runtime,file),path.join(output,file.endsWith('.exe')&&/^(Patrol|electron)\.exe$/i.test(file)?'Patrol 3.exe':file));
}
if(!fs.existsSync(path.join(resources,'java/bin/java.exe'))){
  execFileSync('jlink',['--add-modules','java.se,jdk.crypto.ec,jdk.unsupported,jdk.management,jdk.naming.dns,jdk.zipfs,jdk.charsets,jdk.localedata',
    '--include-locales=en,zh','--strip-debug','--no-header-files','--no-man-pages','--output',path.join(resources,'java')],{stdio:'inherit'});
}
for(const [from,to] of Object.entries({
  'desktop/update3.cjs':'app/update3.cjs','desktop/update-preload.cjs':'app/update-preload.cjs',
  'desktop/node_modules/semver':'app/node_modules/semver',
  'desktop/main3.cjs':'app/main.cjs','desktop/loading.html':'app/loading.html','desktop/icon.ico':'icon.ico',
  'server/target/patrol-server-3.0.0-SNAPSHOT.jar':'server.jar','dist/Patrol-3.html':'dist/Patrol-3.html',
  'scripts/verify-flight.cjs':'scripts/verify-flight.cjs','node_modules/playwright-core':'node_modules/playwright-core'
})) copy(at(from),path.join(resources,to));
fs.writeFileSync(path.join(resources,'app/package.json'),JSON.stringify({name:'patrol-3',productName:'Patrol 3',version:require('../package.json').version,main:'main.cjs'}));
console.log(path.join(output,'Patrol 3.exe'));
