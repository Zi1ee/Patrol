import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=path=>readFile(resolve(root,path),'utf8');
const source=(await read('patrol.html')).replace(/^\uFEFF/,'');
const reference=/<link rel="stylesheet" href="(src\/[^"]+)">|<script src="(src\/[^"]+)"><\/script>/g;
const output=[];
let previous=0;
for(const match of source.matchAll(reference)){
  const [tag,style,script]=match;
  output.push(source.slice(previous,match.index));
  const path=style||script;
  let content=(await read(path)).replace(/^\uFEFF/,'');
  if(style){
    for(const asset of [...content.matchAll(/url\("([^"]+\.woff2)"\)/g)]){
      const font=await readFile(resolve(root,dirname(path),asset[1]));
      content=content.replace(asset[0],'url("data:font/woff2;base64,'+font.toString('base64')+'")');
    }
    output.push('<style>\n'+content+'\n</style>');
  }else{
    if(/<\/script/i.test(content)) throw Error('Script contains an HTML closing tag: '+path);
    output.push('<script>\n'+content+'\n</script>');
  }
  previous=match.index+tag.length;
}
output.push(source.slice(previous));
if(/<(?:link|script)\b[^>]*(?:src|href)="https?:/i.test(output.join(""))) throw Error("External runtime resource in standalone HTML");
const dir=resolve(root,'dist');
await mkdir(dir,{recursive:true});
const licenses=await Promise.all(['src/fonts/Silkscreen-OFL.txt','src/fonts/IBM-Plex-Mono-OFL.txt'].map(read));
const html=output.join('')+'\n<!-- Bundled font licenses\n'+licenses.join('\n\n')+'\n-->\n';
await writeFile(resolve(dir,'Patrol-3.html'),html);
console.log('Built dist/Patrol-3.html ('+Buffer.byteLength(html)+' bytes)');
