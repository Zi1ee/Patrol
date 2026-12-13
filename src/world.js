'use strict';
const patrolWorld=(()=>{
  const sites=[],bridge=[];
  const runway=[.245,.233,.262], edge=[.38,.29,.28], stripe=[.77,.67,.53];
  const gray=[.34,.31,.35], roof=[.34,.24,.30], plaster=[.55,.421,.37];
  const litWindow=[1,.68,.30];
  const sun=V(.4201,.1550,-.8942);
  const env={night:0,noon:0,dawn:0,fog:0,rain:0,flash:0};
  const shadow=new Float32Array(12);
  const strips=[0,1,2,3];
  function quad(mesh,a,b,c,d,color){
    mesh.push([a,b,c,color],[a,c,d,color]);
  }
  function ribbon(mesh,x,z,half,start,end,color,lift=.11){
    const piece=1.75;
    const point=(x,z)=>V(x,surface(x,z)+lift,z);
    for(let za=start;za<end;za+=piece){
      const zb=Math.min(za+piece,end);
      quad(mesh,point(x-half,z+za),point(x+half,z+za),point(x+half,z+zb),point(x-half,z+zb),color);
    }
  }
  function building(mesh,p,w,d,h,color,top=roof,windows=[]){
    const x=p[0],z=p[2],y=p[1],a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2;
    const shell=[V(a,y,c),V(b,y,c),V(b,y,e),V(a,y,e)];
    const raised=shell.map(q=>add(q,V(0,h,0)));
    quad(mesh,...raised,top);
    for(let i=0;i<4;i++){
      const j=(i+1)%4, c=color.map((v,k)=>v*(i===0?.78:i===1?.92:i===2?.71:1.08)+(k===2?.012:0));
      quad(mesh,shell[i],shell[j],raised[j],raised[i],c);
    }
    const shade=[.265,.218,.25];
    for(let k=-1;k<=1;k+=2){
      const xx=x+w*k*.23,zz=e+.028,yy=y+h*.49;
      quad(windows,V(xx-.37,yy-.31,zz),V(xx+.37,yy-.31,zz),V(xx+.37,yy+.35,zz),V(xx-.37,yy+.35,zz),shade);
    }
  }
  function road(mesh,points,width,color){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i], delta=sub(b,a),dir=normalize(V(delta[0],0,delta[2]));
      const side=V(-dir[2],0,dir[0]);
      const count=Math.max(1,Math.ceil(length(delta)/2.1));
      const p=(k,s,offset)=>{const q=add(mixV(a,b,k),mul(side,s));q[1]=surface(q[0],q[2])+offset;return q;};
      for(let j=0;j<count;j++){
        const i0=j/count,i1=(j+1)/count;
        quad(mesh,p(i0,-width,.13),p(i0,width,.13),p(i1,width,.13),p(i1,-width,.13),color);
        if(j%4===0) quad(mesh,p(i0,-.09,.18),p(i0,.09,.18),p(i1,.09,.18),p(i1,-.09,.18),stripe);
      }
    }
  }
  function installSites(){
    sites.length=0;bridge.length=0;
    for(const site of game.sites){
      const [x,y,z]=site.p;
      const mesh=[],windows=[],lamps=[];
      if(site.index<2){
        ribbon(mesh,x,z,5,-35,35,edge,.17);
        ribbon(mesh,x,z,4.55,-35,35,runway,.24);
        for(let t=-30;t<31;t+=6) ribbon(mesh,x,z,.15,t,t+2.65,stripe,.32);
        for(let k=-3;k<=3;k++) if(k!==0){
          ribbon(mesh,x+k,z,.17,-32,-27,stripe,.32);
          ribbon(mesh,x+k,z,.17,27,32,stripe,.32);
        }
        for(let t=-32;t<33;t+=6) for(const side of [-1,1]){
          const xx=x+side*4.96,zz=z+t;
          lamps.push([V(xx,surface(xx,zz)+.36,zz),side]);
        }
        for(let i=0;i<4;i++){
          const xx=x+11+(i%2)*8,zz=z-16+Math.floor(i/2)*14;
          building(mesh,V(xx,surface(xx,zz)-.24,zz),5.9,7.3,i===0?5.7:3.1,i%2?plaster:gray,roof,windows);
        }
        road(mesh,[V(x+5,0,z+18),V(x+18,0,z+18),V(x+25,0,z+32)],1.8,runway);
      }else{
        for(let ix=-2;ix<=2;ix++) for(let iz=-2;iz<=2;iz++){
          const xx=x+ix*8.9+Math.sin(ix+iz)*1.5,zz=z+iz*9.7+Math.cos(ix*2.1+iz)*1.7;
          const h=2.6+((ix+4)*(iz+5)%6)*.38;
          building(mesh,V(xx,surface(xx,zz)-.19,zz),4.6+(ix%2)*.45,5.3,h,(ix+iz)%2?gray:plaster,roof,windows);
        }
        for(const offset of [-5,5]) road(mesh,[V(x+offset,0,z-26),V(x+offset,0,z+27)],.9,runway);
        road(mesh,[V(x-26,0,z+3.4),V(x+26,0,z+3.4)],1.2,runway);
      }
      sites.push({site,mesh,windows,lamps});
    }
    const z=659;
    let west=480,east=480;
    while(west>268&&getGround(west,z)<0) west-=2;
    while(east<748&&getGround(east,z)<0) east+=2;
    if(east-west>24){
      const y=6.4;
      quad(bridge,V(west,y,z-2.2),V(east,y,z-2.2),V(east,y,z+2.2),V(west,y,z+2.2),runway);
      for(const dz of [-2.1,2.1]){
        quad(bridge,V(west,y,z+dz),V(east,y,z+dz),V(east,y+1,z+dz),V(west,y+1,z+dz),stripe);
      }
      for(let x=west+8;x<east-5;x+=17) building(bridge,V(x,-.25,z),1.6,3.6,y+.13,gray);
      for(const [end,direction] of [[west,-1],[east,1]]){
        const p=(t,side)=>{
          const x=end+t*direction, zz=z+side*2.10;
          const h=mix(y,surface(x,zz)+.16,ease(t/14));
          return V(x,h,zz);
        };
        for(let t=0;t<14;t+=2) quad(bridge,p(t,-1),p(t,1),p(t+2,1),p(t+2,-1),runway);
        road(bridge,[V(end+14*direction,0,z),V(end+26*direction,0,z+direction*7),V(end+31*direction,0,z+direction*14)],2.1,runway);
      }
      bridge.z=z;bridge.x=(west+east)/2;
    }
  }
  function weather(){
    const run=game.run, scene=run?.campaign?.data.kind;
    const progress=wrap((run?.time??clock)*.0075+.66,1), day=scene==='night'?'night':run?.config.day||options.day;
    const weights=day==='cycle'?[smooth(.70,.85,progress)*(1-smooth(.96,1,progress))+1-smooth(.07,.18,progress),
      smooth(.19,.36,progress)*(1-smooth(.55,.68,progress)),smooth(.10,.20,progress)*(1-smooth(.22,.34,progress))]
      :[Number(day==='night'),Number(day==='noon'),Number(day==='dawn')];
    env.night=clamp(weights[0],0,1);env.noon=weights[1];env.dawn=weights[2];
    const kind=scene==='storm'?'storm':run?.expedition?.weather||run?.config.weather||options.weather, phase=wrap((run?.time??clock)/105,1);
    const dynamic=kind==='cycle';
    env.fog=kind==='fog'?.83:kind==='rain'?.30:kind==='storm'?.53:dynamic?smooth(.24,.39,phase)*(1-smooth(.82,.95,phase))*.78:0;
    env.rain=kind==='rain'?.74:kind==='storm'?1:dynamic?smooth(.46,.68,phase)*(1-smooth(.83,.95,phase)):0;
    const strike=wrap(clock+.62,9.1);
    env.flash=(kind==='storm'||dynamic&&env.rain>.83) && strike<.34 ? Math.sin(strike/.34*Math.PI)**2*.61:0;
    return env;
  }
  const smooth=(a,b,value)=>ease(clamp((value-a)/(b-a),0,1));
  function uniforms(scene){
    weather();
    const light=normalize(V(mix(mix(sun[0],.28,env.noon),-.34,env.dawn),mix(mix(sun[1],.89,env.noon),.21,env.dawn),mix(mix(sun[2],-.36,env.noon),-.91,env.dawn)));
    gl.uniform3fv(scene.uSun,light);
    gl.uniform4f(scene.uEnvironment,env.night,env.noon,env.dawn,env.fog);
    gl.uniform2f(scene.uWeather,env.rain,env.flash);
    gl.uniform1f(scene.uBoost,ship.boost?1:0);
    shadow.fill(0);
    let i=0;
    for(const actor of game.actors){
      if(!actor.alive||length(sub(actor.p,ship.p))>193) continue;
      shadow.set([...actor.p,actor.yaw],i);
      i+=4;if(i===12) break;
    }
    gl.uniform4fv(scene['uTraffic[0]'],shadow);
  }
  function append(mesh,light=1){
    for(const [a,b,c,color] of mesh){
      const tint=light===1?color:[color[0]*light,color[1]*light,color[2]*light+.041];
      tri(a,b,c,tint);
    }
  }
  function drawGate(g){
    const [x,y,z]=g.p;
    const r=g.radius*.59,color=g.short==='EXIT'?[.51,1,.62]:[.93,.70,.37],w=g.short==='EXIT'?1.15:.45;
    for(let i=0;i<12;i++){
      const a=i/12*TAU,b=(i+1)/12*TAU;
      const point=(t,rd)=>V(x+Math.cos(t)*rd,y+Math.sin(t)*rd,z);
      if(i%3!==1){
        const u=point(a,r),v=point(b,r),q=point(a,r+w),p=point(b,r+w);
        tri(u,v,q,color,.87);tri(q,v,p,color,.87);
      }
    }
  }
  function draw(){
    let visible=0;
    const dark=1;
    for(const group of sites){
      if(length(sub(group.site.p,camera.p))>420) continue;
      append(group.mesh,dark);
      if(env.night<.2) append(group.windows);
      else{
        for(const [a,b,c] of group.windows) tri(a,b,c,litWindow,Math.min(.98,env.night));
        for(const [p,side] of group.lamps) billboard(p,.42,side<0?[.57,.88,.94]:litWindow,.64*env.night,.4);
      }
      visible++;
    }
    if(bridge.length && Math.hypot(camera.p[0]-bridge.x,camera.p[2]-bridge.z)<386){append(bridge,dark);visible++;}
    for(const goal of game.goals) if(goal.active&&goal.drawGate){drawGate(goal);visible++;}
    for(const a of game.run?.currentMission?.objects||[]){
      if(!a.alive || length(sub(a.p,camera.p))>390) continue;
      const mesh=[];
      building(mesh,add(a.p,V(0,-5.4,0)),7.8,7.8,8.8,a.team==='enemy'?[.72,.42,.35]:[.42,.52,.48],[.32,.25,.29]);
      const mast=V(a.p[0],a.p[1]+5.8,a.p[2]);
      frustum(mast,{r:V(1,0,0),u:V(0,0,1),f:V(0,1,0)},0,8,.48,.10,palette.cream);
      billboard(add(mast,V(0,8.1,0)),.82,a.team==='enemy'?palette.orange:[.73,.96,.91],.65+.22*Math.sin(clock*6),.42);
      append(mesh,dark);visible++;
    }
    return visible;
  }
  function movingParts(axes,model){
    const [[x0,y0,z0],[x1,y1,z1]]=model.flap;
    const gear=ship.gear, roll=ship.bank, flap=clamp((34-ship.speed)/17,0,.58);
    for(const side of [-1,1]){
      const q=(x,y,z)=>localToWorld(axes,ship.p,V(x*side,y,z));
      const edge=clamp(roll*side*.54-flap,-.54,.41);
      const a=q(x0,y0,z0),b=q(x1,y1,z1),c=q(x1,y1+edge,z1-.26),d=q(x0,y0+edge,z0-.26);
      tri(a,b,c,model.shadow);tri(d,a,c,model.accent);
    }
    if(gear<.037) return;
    for(const [x,z] of [[-1.54,-.72],[1.54,-.72],[0,2.74]]){
      const p=localToWorld(axes,ship.p,V(x,-.46,z));
      const wheel=add(p,mul(axes.u,-gear*.78));
      frustum(p,{r:axes.r,u:axes.f,f:axes.u},0,-gear*.78,.085,.071,palette.cream);
      frustum(wheel,{r:axes.f,u:axes.u,f:axes.r},-.17,.17,.28,.28,palette.dark);
    }
  }
  function fx(){
    const w=hudW,h=hudH;
    if(env.rain>0){
      const count=Math.round(env.rain*(options.quality==='low'?70:135));
      for(let i=0;i<count;i++){
        const x=wrap(i*84.718+clock*(87+(i%4)*11),w);
        const y=wrap(i*43.47+clock*(147+(i%6)*27),h);
        line(x,y,x-3.2-(i%3),y+9+(i%5)*1.2,'rgba(197,211,225,'+(.15+env.rain*.15)+')',.65);
      }
    }
    if(env.flash>.14){
      const x=w*.67,shift=(clock%1)*31;
      let px=x,py=0;
      for(let i=1;i<8;i++){
        const nx=x+Math.sin(i*3.821)*19+shift,ny=i*12.3;
        line(px,py,nx,ny,'rgba(244,225,255,'+env.flash+')',.85);px=nx;py=ny;
      }
    }
  }
  return {installSites,uniforms,draw,movingParts,fx,weather,env};
})();
globalThis.patrolWorld=patrolWorld;
