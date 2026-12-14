'use strict';
// Hand-authored, 32 px pixel illustrations. Pack colour runs into native SVG for the
// standalone HTML, the signed-in renderer (no external image requests) and the HUD.
const itemArt=(()=>{
  const C={k:'#16172a',n:'#33314a',m:'#635474',a:'#ac8490',s:'#ffc193',h:'#fff0ce',w:'#f1f1ed',
    f:'#b85e55',r:'#fd8056',o:'#ffb43a',g:'#ffdb68',e:'#b0df72',j:'#4da47d',d:'#236074',
    t:'#57cdd0',i:'#baf4e9',b:'#528ac1',u:'#939cf4',v:'#9967cb',p:'#f29aca',l:'#c9c5ec',z:'#4d3961'};
  const palette={steel:'nmbli',gold:'zforg',cyan:'ndbti',leaf:'ndjei',ruby:'znfrs',violet:'nzvup',rose:'zvpsh'};
  const airframes=new Map();
  function draw(fn,id){
    const rows=Array.from({length:32},()=>Array(32).fill(''));
    function dot(c,x,y){if(x>=0&&x<32&&y>=0&&y<32) rows[y][x]=c;}
    function rect(c,x,y,w,h){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)dot(c,i,j);}
    function line(c,...v){
      for(let j=2;j<v.length;j+=2){
        const x=v[j-2],y=v[j-1],dx=v[j]-x,dy=v[j+1]-y,n=Math.max(1,Math.abs(dx),Math.abs(dy));
        for(let i=0;i<=n;i++) dot(c,Math.round(x+dx*i/n),Math.round(y+dy*i/n));
      }
    }
    function poly(c,...v){
      for(let y=0;y<32;y++){
        const xs=[];
        for(let i=0,j=v.length-2;i<v.length;j=i,i+=2){
          const x1=v[j],x2=v[i],y1=v[j+1],y2=v[i+1];
          if((y1<=y&&y2>y)||(y2<=y&&y1>y)) xs.push(Math.round(x1+(x2-x1)*(y-y1)/(y2-y1)));
        }
        xs.sort((a,b)=>a-b);
        for(let i=0;i<xs.length;i+=2) rect(c,xs[i],y,xs[i+1]-xs[i]+1,1);
      }
      line(c,...v,v[0],v[1]);
    }
    function disk(c,x,y,r){for(let yy=-r;yy<=r;yy++)for(let xx=-r;xx<=r;xx++)if(xx*xx+yy*yy<=r*r+.25*r)dot(c,x+xx,y+yy);}
    function box(theme,x,y,w,h,cut=2){
      const [shade,edge,main,lit,shine]=palette[theme];
      const end=x+w-1,bottom=y+h-1;
      poly(shade,x+cut,y,end-cut,y,end,y+cut,end,bottom-cut,end-cut,bottom,x+cut,bottom,x,bottom-cut,x,y+cut);
      rect(edge,x+1,y+cut,w-2,h-2*cut);rect(main,x+cut,y+1,w-2*cut,h-3);
      line(lit,x+1,bottom-cut-1,x+1,y+cut,x+cut,y+1,end-cut,y+1);
      line(shine,x+cut+1,y+1,x+cut+Math.floor(w/4),y+1);
      line(shade,x+cut,bottom-2,end-cut,bottom-2,end-2,bottom-cut-1,end-2,y+cut);
    }
    function core(x,y,r,theme){
      const [a,b,c,d,e]=palette[theme];
      disk(a,x,y,r);disk(b,x,y,r-1);disk(c,x,y-1,r-2);disk(d,x-1,y-1,r-3);
      rect(e,x-2,y-3,2,2);dot('h',x,y-2);
    }
    function plus(x,y,c='i'){rect(c,x-1,y-5,3,11);rect(c,x-5,y-1,11,3);}
    function bolt(x,y,c='g'){poly(c,x,y-6,x+4,y-6,x,y-1,x+4,y-1,x-3,y+6,x-1,y+1,x-4,y+1);}
    function shield(theme,x=15,y=15,r=10){
      const [shade,mid,normal,lit,shine]=palette[theme];
      poly(shade,x,y-r,x+r,y-r+4,x+r,y,x+r-3,y+6,x,y+r+2,x-r+3,y+6,x-r,y,x-r,y-r+4);
      poly(mid,x,y-r+1,x+r-1,y-r+5,x+r-2,y+2,x,y+r,x-r+2,y+2,x-r+1,y-r+5);
      poly(normal,x,y-r+2,x,y+r-2,x-r+3,y+1,x-r+2,y-r+5);
      line(lit,x-r+1,y-1,x-r+1,y-r+4,x,y-r+1,x+r-1,y-r+4);
      line(shine,x-r+4,y-r+4,x-1,y-r+2);
    }
    function chip(theme){
      for(let i=7;i<=25;i+=4){rect('a',i,3,2,26);rect('s',3,i,26,2);}
      box(theme,5,5,22,22,3);rect('k',9,9,13,13);
      rect('h',7,7,2,2);rect('n',23,23,2,2);
    }
    function sparkle(x,y,c='h'){rect(c,x-2,y,5,1);rect(c,x,y-2,1,5);}
    function cylinder(theme,x,y,w,h){
      const [a,b,c,d,e]=palette[theme];
      rect(a,x,y+2,w,h-3);rect(b,x+1,y+1,w-2,h-1);rect(c,x+2,y+1,w-5,h-3);
      rect(d,x+2,y+2,2,h-5);rect(e,x+2,y+2,w-4,1);rect(a,x,y+h-4,w,2);
    }
    fn({dot,rect,line,poly,disk,box,core,plus,bolt,shield,chip,sparkle,cylinder});
    const src=rows.map(row=>row.slice());
    for(let y=1;y<31;y++)for(let x=1;x<31;x++)if(src[y][x]){
      for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1],[-1,1],[1,1],[0,2]]){
        if(!src[y+dy]?.[x+dx])dot('k',x+dx,y+dy);
      }
    }
    // Keep the original 32 × 32 pixels for the hangar. The preview and the
    // picker must never have independent definitions for the same aircraft.
    if(Object.hasOwn(patrolCatalog.aircraft,id))airframes.set(id,rows);
    const paths={};
    rows.forEach((row,y)=>{
      for(let x=0;x<32;){
        const start=x,c=row[x++];while(x<32&&row[x]===c)x++;
        if(c) paths[c]=(paths[c]||'')+'M'+start+' '+y+'h'+(x-start)+'v1H'+start+'z';
      }
    });
    return Object.entries(paths).map(([ink,path])=>'<path fill="'+C[ink]+'" d="'+path+'"/>').join('');
  }
  const art={};
  function add(id,paint){art[id]=draw(paint,id);}
  // Equipment: each unit has a distinct silhouette as well as a family colour.
  add('alloy',({poly,line})=>{
    for(const [x,y] of [[2,16],[12,18],[6,8]]){
      poly('m',x,y+4,x+4,y,x+13,y,x+16,y+3,x+16,y+7,x+12,y+9,x,y+8);
      poly('l',x,y+4,x+4,y,x+13,y,x+11,y+4);poly('b',x+11,y+4,x+14,y,x+16,y+3,x+13,y+8);
      line('w',x+1,y+4,x+5,y+1,x+12,y+1);line('s',x+3,y+6,x+9,y+6);
    }
  });
  add('plate',({shield,poly,line,rect})=>{shield('steel',16,15,12);poly('n',9,12,16,8,23,12,21,18,16,23,11,18);
    line('g',11,14,16,11,21,14);line('s',11,17,16,14,21,17);rect('h',15,16,3,3);});
  add('firechip',({chip,poly})=>{chip('ruby');poly('r',11,17,13,12,14,15,17,9,20,17,18,21,13,21);poly('g',14,18,16,15,18,20,14,21);});
  add('feeder',({box,disk,line,rect})=>{box('steel',3,10,26,14);for(let i=0;i<3;i++){
    disk('k',8+i*8,17,4);disk('o',8+i*8,17,3);disk('n',8+i*8,17,1);rect('h',7+i*8,14,2,1);}
    for(let x=6;x<22;x+=6)line('s',x,5,x+4,7,x,9);});
  add('rounds',({box,poly,line})=>{box('gold',5,12,22,14);for(let x=8;x<=22;x+=7){
    poly('r',x,4,x+3,9,x+2,18,x-2,18,x-3,9);poly('g',x,4,x,14,x-2,9);line('h',x,6,x-1,10);}
    line('k',7,20,24,20);line('g',12,22,20,22);});
  add('thruster',({poly,box,line})=>{poly('r',10,19,13,27,16,24,19,29,22,19);poly('g',13,19,17,25,20,19);
    poly('b',10,7,4,15,4,22,12,17,20,17,27,22,27,15,21,7);box('steel',9,3,14,18);line('t',11,14,16,9,20,14);line('i',11,17,16,12,20,17);});
  add('steering',({disk,core,line,rect})=>{disk('n',16,16,12);disk('t',16,16,11);disk('d',16,16,9);disk('k',16,16,7);
    for(const [x,y] of [[7,11],[25,11],[16,26]]){line('l',x,y,16,16);line('b',x+1,y,17,16);}
    core(16,16,5,'cyan');rect('s',15,3,3,4);});
  add('radarchip',({chip,disk,line,rect})=>{chip('cyan');disk('d',15,15,6);disk('n',15,15,5);disk('t',15,15,3);disk('d',15,15,2);
    line('i',15,15,21,9);rect('g',10,17,2,2);rect('i',18,16,2,2);});
  add('tracker',({core,rect,poly,disk})=>{core(15,14,10,'violet');disk('n',15,14,5);disk('i',15,14,2);
    poly('p',9,21,21,21,15,28);for(const x of [3,25])rect('s',x,11,3,6);rect('h',14,2,3,6);});
  add('rack',({box,rect,line})=>{box('steel',3,6,26,9);for(const x of [4,13,22]){
    rect('m',x+1,14,4,9);rect('l',x+1,14,2,8);box('violet',x,19,6,7,1);line('p',x+1,19,x+4,19);}rect('g',7,9,18,2);});
  add('cell',({cylinder,rect,bolt})=>{rect('l',12,3,8,4);cylinder('leaf',7,5,18,23);rect('d',11,10,10,13);bolt(16,16,'e');rect('i',14,11,3,1);});
  add('repair',({box,plus,disk,rect})=>{for(const x of [4,22])for(const y of [4,22])rect('l',x,y,6,6);
    box('leaf',5,5,22,22,4);disk('d',16,16,8);plus(16,16);});
  add('bumper',({rect,line,box})=>{for(const y of [4,21])box('steel',5,y,22,7);
    rect('n',10,10,12,12);for(let y=9;y<22;y+=4){line('g',8,y+2,23,y);line('f',8,y+3,23,y+1);}});
  add('shield',({shield,line,disk,rect})=>{shield('cyan');for(const x of [2,27])rect('t',x,11,2,9);
    disk('i',15,15,5);disk('d',15,15,4);line('i',13,15,15,17,18,13);});
  add('ward',({disk,box,shield,rect})=>{box('gold',3,9,26,17,3);shield('violet',16,13,10);disk('g',16,14,4);rect('n',15,15,3,4);disk('k',16,13,1);});
  add('tank',({cylinder,rect,line,poly})=>{rect('m',9,4,14,4);rect('h',11,4,10,1);
    cylinder('steel',6,6,20,21);rect('d',10,11,12,11);poly('t',16,11,20,17,18,21,14,21,12,17);line('i',14,16,14,18,16,19);});
  add('overclock',({disk,core,bolt,line})=>{for(const dx of [-1,1])for(let i=0;i<3;i++){
    line('r',16+9*dx,18+i*3,16+(14-i)*dx,13+i*4,16+(14-i)*dx,8+i*4);}
    core(16,14,11,'ruby');disk('z',16,14,7);bolt(16,14);});
  add('heavyfire',({poly,core,rect})=>{poly('m',3,10,15,3,28,10,28,22,15,28,3,22);poly('f',5,11,15,5,26,11,26,20,15,26,5,20);
    for(const x of [5,23])rect('l',x,11,4,9);core(16,15,8,'gold');core(16,15,5,'ruby');});
  add('bastion',({shield,rect,poly,line})=>{shield('steel',16,15,13);
    rect('n',8,10,17,9);for(let x=8;x<25;x+=7)rect('o',x,8,4,10);rect('g',8,12,18,8);
    poly('n',14,20,14,16,16,14,19,16,19,20);line('h',8,12,24,12);line('f',11,21,16,25,21,21);});
  add('barrier',({shield,poly,line})=>{shield('violet',15,15,12);shield('cyan',15,15,8);
    poly('i',15,8,19,15,15,21,11,15);poly('t',15,8,19,15,15,21);line('p',3,7,7,5,12,3);});
  add('precision',({disk,core,line,rect})=>{disk('v',15,15,12);disk('z',15,15,10);disk('b',15,15,8);disk('n',15,15,7);
    for(const [x,y] of [[3,3],[3,27],[27,3],[27,27]]){line('p',x,y,15,15);rect('i',x-1,y-1,3,3);}core(15,15,5,'cyan');});
  add('salvo',({poly,core,rect})=>{poly('m',4,10,15,3,27,10,27,23,15,28,4,23);rect('l',4,10,2,11);rect('p',25,10,2,11);
    for(const [x,y] of [[15,10],[10,20],[21,20]])core(x,y,6,'violet');});
  add('vector',({poly,line,rect})=>{poly('n',2,26,7,10,16,2,25,10,29,26,16,19);for(let y=4;y<17;y+=6){
    poly(y===10?'t':'b',4,y+10,16,y,27,y+10,16,y+5);line('i',5,y+9,16,y,26,y+9);}
    rect('g',14,22,4,6);});
  add('renewal',({disk,poly,line,plus})=>{disk('j',15,15,10);disk('d',15,15,8);plus(15,15,'e');
    for(const s of [1,-1]){const t=n=>s===1?n:30-n;line('i',t(3),t(15),t(6),t(7),t(15),t(3),t(23),t(6));poly('t',t(23),t(2),t(26),t(10),t(18),t(8));}});
  add('impact',({poly,rect,line,box})=>{for(const x of [4,12,20])box('gold',x,12,8,14,2);
    for(let x=3;x<27;x+=7)line('h',x,17,x+4,14);poly('s',10,3,22,3,22,7,26,7,16,13,6,7,10,7);rect('r',13,4,6,3);});
  add('sustain',({core,disk,line,poly})=>{for(const x of [9,22]){core(x,17,7,'gold');disk('n',x,17,4);}
    line('h',7,14,11,14,20,20,24,20);line('s',7,20,11,20,20,14,24,14);
    poly('r',12,10,17,3,21,10);});
  // Small supplies are marked crates, never scaled-down weapon models.
  add('cannon',({box,rect,line})=>{box('gold',3,8,26,17);rect('z',4,13,24,8);
    for(let x=7;x<=23;x+=4)rect('g',x,14,2,6);line('h',6,10,19,10);});
  add('missile',({box,rect,line})=>{box('violet',4,5,24,22,3);rect('n',8,8,16,15);
    for(const x of [10,18])for(const y of [10,16]){rect('v',x,y,5,5);line('i',x+1,y+3,x+2,y+1,x+3,y+3);}});
  add('repairkit',({box,rect,plus})=>{box('steel',10,4,12,8);rect('n',13,6,6,3);box('ruby',3,9,26,17);rect('f',6,12,20,10);plus(16,17,'h');});
  // Fictional airframes, from the little swept Sparrow to the twin-tail Titan.
  const wings={
    sparrow:['l','b',3, 15,3,13,11,3,17,3,20,13,18,10,25,15,23],
    falcon:['h','f',2, 15,2,12,12,2,21,12,18,8,26,15,22],
    guardian:['i','t',5, 15,4,11,9,9,10,9,7,6,7,6,11,2,13,2,19,10,19,9,24,15,24],
    viper:['e','j',3, 15,2,13,12,5,16,2,11,3,21,11,19,9,27,15,23],
    phantom:['u','v',4, 15,4,1,21,6,19,9,23,12,21,15,25],
    tempest:['t','l',3, 15,1,11,9,14,10,6,16,4,9,1,22,9,20,11,25,15,22],
    phoenix:['g','r',3, 15,3,12,12,2,7,5,15,1,14,8,21,12,20,6,26,15,23],
    titan:['w','o',5, 15,3,11,9,8,10,7,6,4,6,4,12,1,14,1,21,6,20,6,25,9,25,11,21,15,24],
    kestrel:['s','f',3,15,2,13,8,10,11,4,5,3,11,5,14,1,12,3,20,9,18,9,23,13,23,15,26],
    manta:['i','d',5,15,5,12,7,7,6,1,11,1,16,7,21,12,19,15,27],
    aurora:['p','v',4,15,2,12,7,7,8,5,4,3,4,4,12,1,19,3,23,9,21,12,24,15,24]
  };
  for(const [id,[lit,trim,span,...outline]] of Object.entries(wings))add(id,({rect,line,poly})=>{
    for(const dir of [-1,1]){
      const mirror=v=>v.map((n,i)=>i%2?n:15+dir*(15-n));
      poly('n',...mirror(outline));poly(lit,...mirror(outline.map((n,i)=>i%2?n-1:n)));
      poly(trim,...mirror([4,17,14,12,14,17,7,18]));line('n',...mirror([15-span,13,14,21,11,23]));
      const x=15+dir*(span-1);
      rect('m',x-1,19,3,6);rect('o',x-1,24,3,2);rect('s',x,25,1,3);
      line('h',...mirror([15,4,14,8,13,12]));
    }
    poly('m',15,6,17,11,16,16,14,16,13,11);rect('d',14,10,3,5);rect('i',14,10,2,3);rect(lit,15,16,1,5);
  });
  // Each paint card depicts its own landscape and swatch.
  const liveries={default:['steel','l','b','w'],sand:['gold','s','o','f'],forest:['leaf','e','j','d'],
    prism:['violet','p','v','u'],sunrise:['ruby','g','r','f'],bluehour:['cyan','u','b','d']};
  for(const [id,[theme,a,b,c]] of Object.entries(liveries))add(id,({box,poly,rect,disk,sparkle,line})=>{
    box(theme,2,4,27,23);rect('n',5,7,21,14);
    if(id==='default'){for(let x=6;x<24;x+=6)poly(c,x,18,x+3,10,x+5,10,x+2,18);}
    if(id==='sand'){disk(a,9,11,3);poly(b,5,16,19,12,25,15,25,20,5,20);poly(c,5,14,25,20,5,20);}
    if(id==='forest')for(const [x,y,ink] of [[11,9,b],[20,8,a],[15,12,c]])poly(ink,x,y,x-5,20,x+5,20);
    if(id==='prism'){poly(c,6,19,15,8,24,19);poly(a,15,8,15,19,6,19);line('i',6,13,15,13,24,16);line('g',15,14,24,18);}
    if(id==='sunrise'){rect(c,5,12,21,7);disk(a,15,15,6);for(let y=15;y<=19;y+=2)rect('n',5,y,21,1);}
    if(id==='bluehour'){disk('i',19,12,4);disk('n',17,10,4);sparkle(9,11);poly(b,5,19,12,14,19,19,25,16,25,20,5,20);}
    rect(a,6,22,6,2);rect(b,12,22,7,2);rect(c,19,22,6,2);
  });
  add('coins',({disk,poly,sparkle})=>{disk('f',15,17,12);disk('h',15,14,12);disk('o',15,15,11);
    disk('g',15,14,10);disk('f',15,14,8);disk('o',16,15,7);poly('h',16,9,19,14,15,20,12,15);sparkle(24,6);});
  add('diamonds',({poly,line,sparkle})=>{poly('b',2,12,8,5,23,5,29,12,15,27);
    poly('t',2,12,8,5,22,5,29,12);poly('i',10,12,15,5,21,12,15,27);poly('w',2,12,8,5,10,12);line('h',2,12,29,12);sparkle(24,5);});
  add('mail',({box,poly,line,rect})=>{box('steel',3,7,25,18);rect('n',6,10,19,11);poly('b',6,22,15,15,25,22);line('i',6,10,15,17,25,10);rect('h',14,16,3,2);});
  add('parts',({disk,rect,line})=>{rect('b',11,2,8,27);rect('b',2,11,27,8);
    for(const x of [4,21])for(const y of [4,21])rect('l',x,y,6,6);
    disk('m',15,15,12);disk('l',15,14,11);disk('n',15,15,8);disk('o',15,15,6);disk('k',15,15,4);line('i',7,11,10,7,14,6);});
  add('fuelcache',({box,rect,poly})=>{box('gold',4,7,23,20);rect('s',6,4,5,3);rect('n',15,4,9,4);
    poly('n',16,10,21,18,19,22,13,22,11,18);rect('h',13,17,2,3);});
  add('shieldcache',({shield,plus})=>{shield('cyan',15,14,12);plus(15,14,'h');});
  add('surge',({poly,line})=>{for(const y of [3,11,19])poly(y===3?'i':y===11?'t':'b',4,y+6,15,y,26,y+6,26,y+9,15,y+4,4,y+9);});
  add('upgrade0',({shield,poly})=>{shield('steel',15,14,12);poly('g',9,16,15,9,21,16,17,16,17,21,13,21,13,16);});
  add('upgrade1',({line,disk,bolt})=>{disk('n',17,14,11);bolt(17,14);for(let y=12;y<=22;y+=5)line('r',2,y,10,y);});
  add('upgrade2',({poly,sparkle})=>{poly('r',3,10,11,13,9,3,16,10,23,4,21,14,29,12,22,20,25,26,16,22,7,28,9,19);sparkle(15,16);});
  add('upgrade3',({line,poly})=>{for(let x=4;x<=7;x++)line('t',x,25,x,14,x+4,9,x+14,9);
    poly('i',18,3,27,10,18,17);line('b',11,26,11,16,14,13);});
  add('upgrade4',({poly})=>{for(const x of [6,15,24]){const y=x===15?3:10;poly(x===15?'p':'u',x-4,y+6,x,y,x+4,y+6,x+1,y+6,x+1,25,x-1,25,x-1,y+6);}});
  add('upgrade5',({disk,plus,sparkle})=>{disk('d',14,16,11);disk('j',14,15,9);plus(14,15,'h');sparkle(24,6,'e');sparkle(25,23,'i');});
  function icon(id){
    if(!Object.hasOwn(art,id))return '';
    return '<svg class="item-art" data-art="'+id+'" viewBox="0 0 32 32" aria-hidden="true" focusable="false" shape-rendering="crispEdges">'+art[id]+'</svg>';
  }
  function aircraft(id,tones){
    const rows=airframes.get(id),[body,trim]=wings[id];
    const sprite=document.createElement('canvas');sprite.width=sprite.height=32;
    const ctx=sprite.getContext('2d'),colors={...C};
    if(tones){
      // Tint only the painted panels, keeping the canopy, shadows and edge lights.
      const paint=(rgb,gain)=>'rgb('+rgb.map(v=>Math.round(v*255*gain)).join(',')+')';
      colors[body]=paint(tones[0],1);
      colors[trim]=paint(tones[1],.74);
    }
    rows.forEach((row,y)=>row.forEach((ink,x)=>{
      if(!ink)return;
      ctx.fillStyle=colors[ink];ctx.fillRect(x,y,1,1);
    }));
    return sprite;
  }
  function aircraftPaint(id){
    const [body,accent]=wings[id];
    const rgb=key=>C[key].slice(1).match(/../g).map(hex=>parseInt(hex,16)/255);
    return {body:rgb(body),accent:rgb(accent)};
  }
  return {icon,aircraft,aircraftPaint,ids:Object.freeze(Object.keys(art))};
})();
