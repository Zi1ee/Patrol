'use strict';
// Release gate, not a signing tool. Never starts the supplied package.
const path=require('node:path'),fs=require('node:fs/promises'),{createHash}=require('node:crypto');
const {readPublisher}=require('../desktop/update3.cjs');
const version=require('../package.json').version;
const expected='Patrol-'+version+'-windows-x64-setup.exe';
const input=process.argv[2];
async function main(){
  if(process.platform!=='win32'||process.argv.length!==3||!input||path.basename(input)!==expected)
    throw Error('Usage: node scripts/check-update-signature.cjs <path to '+expected+'>');
  const file=path.resolve(input);
  const source=path.resolve(__dirname,'../dist/desktop/Patrol-3-Update');
  const current=JSON.parse(await fs.readFile(path.join(source,'resources/app/package.json'),'utf8'));
  if(current.name!=='patrol-3'||current.version!==version)throw Error('Version mismatch');
  const signer=await readPublisher(path.join(source,'Patrol 3.exe'));
  if(!signer)throw Error('The staged Patrol 3.exe has no verified publisher. Do not publish as an automatic update.');
  const checksum=createHash('sha512');
  for await(const chunk of require('node:fs').createReadStream(file))checksum.update(chunk);
  const hash=checksum.digest('hex');
  if(await fs.readFile(file+'.sha512','utf8')!==hash+'  '+expected+'\n')throw Error('Recompute SHA-512 after signing setup');
  if(await readPublisher(file,signer,version,hash)!==signer)throw Error('Setup signer or signed product metadata did not match');
  console.log('Verified matching Windows publisher, signed setup version and SHA-512. Run the isolated payload checks separately.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
