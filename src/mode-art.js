'use strict';
// Original vector landscape plates, embedded so portable builds can never
// request assets from the network. Keep the lower-right section quiet for text.
const patrolModeArt=(()=>{
  const rows=[["free",["#614456","#d98f73","#f5cf93","#9e645c","#42395c","#272e50","#253b52","#ffcc93"],180,166,"M0 281 78 223 113 239 166 205 228 255 278 189 355 245 414 214 465 237 570 191 663 240 721 210 840 269V480H0Z","M0 263 87 273 159 300 247 294 300 308 448 310 574 278 680 291 840 253V480H0Z","M253 480 349 352 469 314 574 328 460 379 417 480Z"],["dogfight",["#392d52","#676689","#ce8fa0","#6b536d","#443c64","#262e47","#202a41","#f8a7a2"],696,143,"M0 294 104 212 167 238 228 158 298 222 358 187 442 271 543 202 635 231 688 179 742 225 840 194V480H0Z","M0 303 131 333 252 300 373 330 509 295 627 302 840 271V480H0Z","M230 480 366 363 479 339 566 346 508 378 405 480Z"],["campaign",["#1e374c","#52727a","#ecc28d","#5c797a","#314e5d","#20384d","#182d41","#ecd3a8"],553,151,"M0 246 74 196 113 236 206 182 283 241 346 213 430 254 519 216 603 248 674 197 757 249 840 217V480H0Z","M0 234 90 263 128 307 256 327 389 308 508 319 625 300 706 239 840 252V480H0Z","M255 480 288 417 380 367 419 331 492 333 444 398 369 480Z"],["survival",["#211c42","#504666","#cc8f8b","#617383","#3f5369","#202e4a","#17263e","#e9a49a"],662,130,"M0 270 69 240 140 251 247 199 316 240 414 225 484 257 551 228 602 265 712 204 774 236 840 225V480H0Z","M0 307 74 298 150 332 205 318 293 359 348 340 418 351 516 323 573 339 664 309 752 323 840 292V480H0Z","M345 480 381 412 447 402 490 361 578 351 608 379 528 402 482 480Z"]];
  const plates={};
  const accents={
    free:'<path d="M20 275h62m95 29h84m336-7h122" stroke="#ffe0b7" opacity=".45"/>',
    dogfight:'<path d="M96 185 314 144M107 201l157-30m361 55 108-17" stroke="#f9c1c8" opacity=".45"/><path d="m320 141-9-4 1 6 7 1z" fill="#3b244c"/>',
    campaign:'<path d="M45 128h149m-128 17h209m306 48h152" stroke="#f1d1b1" opacity=".22"/><path d="M387 272l28-36 22 36z" fill="#e2c397" opacity=".55"/>',
    survival:'<path d="M100 321h148m83 42h186m83-50h111" stroke="#a6a7c4" opacity=".3"/><circle cx="505" cy="337" r="9" fill="#faad78" opacity=".8"/>'
  };
  for(const [id,[sky0,sky1,haze,far,near,front,water,sun],x,y,farPath,nearPath,shinePath] of rows){
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 480"><defs>'+
      '<linearGradient id="sky" x2="0" y2="1"><stop stop-color="'+sky0+'"/><stop offset=".52" stop-color="'+sky1+'"/><stop offset=".72" stop-color="'+haze+'"/></linearGradient>'+
      '<linearGradient id="sea" x2="0" y2="1"><stop stop-color="'+sky1+'"/><stop offset=".72" stop-color="'+water+'"/></linearGradient>'+
      '<linearGradient id="shade" x2="0" y2="1"><stop stop-color="#131429" stop-opacity=".06"/><stop offset="1" stop-color="#101426" stop-opacity=".76"/></linearGradient>'+
      '<radialGradient id="halo"><stop stop-color="'+sun+'" stop-opacity=".56"/><stop offset="1" stop-color="'+sun+'" stop-opacity="0"/></radialGradient>'+
      '<filter id="blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4.5"/></filter></defs>'+
      '<rect width="840" height="480" fill="url(#sky)"/><g filter="url(#blur)"><circle cx="'+x+'" cy="'+y+'" r="122" fill="url(#halo)"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="'+(id==='survival'?30:42)+'" fill="'+sun+'" opacity=".88"/><path d="'+farPath+'" fill="'+far+'"/>'+
      '<rect y="295" width="840" height="185" fill="url(#sea)"/><path d="'+shinePath+'" fill="'+sun+'" opacity=".32"/>'+
      '<path d="'+nearPath+'" fill="'+near+'" opacity=".6"/><path d="M0 356 80 342 161 388 244 397 346 438 404 462 440 480H0ZM840 350 735 374 692 415 619 424 524 480H840Z" fill="'+front+'"/>'+
      accents[id]+'</g><rect width="840" height="480" fill="url(#shade)"/></svg>';
    plates[id]='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
  }
  return {background:id=>Object.hasOwn(plates,id)?plates[id]:plates.free};
})();
