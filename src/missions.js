'use strict';
const patrolMissions=(()=>{
  const list=[
    {id:'patrol',title:['Lake Patrol','湖区巡逻'],brief:['Visit three survey gates down the valley.','依次飞越山谷中的三个巡逻门。'],kind:'gates',time:135,reward:250,radius:29,
      route:[[478,60,775],[499,61,672],[475,72,561]]},
    {id:'intercept',title:['Cold Intercept','北线拦截'],brief:['Stop the lead aircraft before it crosses the northern boundary.','在领头敌机越过北侧边界前将其击毁。'],kind:'intercept',time:85,reward:360},
    {id:'escort',title:['Copper Escort','铜翼护航'],brief:['Protect Copper Lead until it reaches the extraction marker.','保护铜翼长机抵达撤离点。'],kind:'escort',time:150,reward:420},
    {id:'defense',title:['Defend Elm Station','榆林基地防御'],brief:['Keep the station operational and clear two incoming flights.','保护基地并消灭两批来袭敌机。'],kind:'defense',time:155,reward:460},
    {id:'strike',title:['Signal Blackout','信号中断'],brief:['Destroy the marked relay and return to the flight corridor.','摧毁标记的中继站并返回飞行走廊。'],kind:'strike',time:150,reward:390},
    {id:'time',title:['Below the Ridges','山脊之下'],brief:['Clear five low gates before the countdown expires.','在倒计时结束前飞越五个低空门。'],kind:'gates',time:67,reward:350,radius:20,
      route:[[493,23,779],[514,22,716],[529,21,661],[543,24,599],[519,25,540]]}
  ];
  const labelFor=(en,zh)=>textFor(en,zh);
  function gate(p,options){
    const g={p:[...p],active:true,short:options.short,radius:options.radius,drawGate:!!options.drawGate,anchor:options.anchor||null};
    game.goals.push(g);
    return g;
  }
  function installation(id,title,team,x,z,hp){
    const p=V(x,surface(x,z)+5.6,z);
    return {id,title,p,team,speed:0,yaw:0,pitch:0,hp,maxHp:hp,radius:8.5,alive:true,ground:true};
  }
  function start(id){
    const data=list.find(m=>m.id===id);
    if(!data) {game.spawnGroup(game.run.config.count);return;}
    const mission={data,objects:[],readout:'',stage:0,start:game.run.time,runAt:0,marker:null,base:null,asset:null};
    const run=game.run;
    run.currentMission=mission;
    const difficulty=Object.keys(DIFFICULTY).indexOf(run.config.difficulty);
    const addThreats=(base,params)=>game.spawnGroup(base+Math.floor(difficulty*.75),false,params);
    const runway=game.sites[1]||game.sites[0];
    switch(data.kind){
      case 'gates':
        data.route.forEach((p,i)=>{
          const safe=[p[0],Math.max(p[1],surface(p[0],p[2])+9),p[2]];
          const g=gate(safe,{short:'G'+(i+1),radius:data.radius,drawGate:true});
          g.active=i===0;
        });
        break;
      case 'intercept': {
        const runner=game.createActor('enemy',game.safePoint(527,74,719),{
          title:'FALCON RELAY',yaw:.08,runner:game.safePoint(514,81,305),hp:100*run.profile.hp
        });
        mission.asset=runner;
        mission.marker=gate(runner.p,{short:'INT',radius:7,anchor:runner});
        addThreats(1);break;
      }
      case 'escort': {
        const safe=game.safePoint(489,72,551);
        const escort=game.createActor('friend',game.safePoint(451,63,819),{title:'COPPER LEAD',escort:true,pose:safe,yaw:.04,hp:132});
        mission.asset=escort;
        mission.marker=gate(safe,{short:'EXIT',radius:37,drawGate:true});
        game.createActor('friend',game.safePoint(506,67,833),{title:'COPPER TWO',yaw:.06});
        addThreats(2);break;
      }
      case 'defense': {
        const [x,,z]=runway?.p||[655,0,719];
        mission.base=installation(10100,'ELM STATION','friend',x+6,z-15,155);
        mission.objects.push(mission.base);
        mission.marker=gate(mission.base.p,{short:'ELM',radius:12});
        game.createActor('friend',game.safePoint(513,57,828),{title:'ELM WING',yaw:.18});
        addThreats(2,{raid:true});break;
      }
      case 'strike': {
        const [rx,,rz]=runway?.p||[372,0,618];
        const [x,z]=[rx+19,rz+38];
        mission.asset=installation(10200,'NORTH RELAY','enemy',x,z,80);
        mission.objects.push(mission.asset);
        mission.marker=gate(mission.asset.p,{short:'RELAY',radius:12});
        addThreats(1);break;
      }
    }
  }
  function step(){
    const run=game.run,m=run.currentMission,data=m.data,time=run.time-m.start;
    const remaining=formatTime(data.time-time);
    const withTime=message=>message+'  ·  '+remaining;
    const fail=reason=>game.finish(false,reason);
    const done=()=>{
      run.score+=data.reward;
      game.finish(true,[data.title[0]+' complete',data.title[1]+'完成']);
    };
    const near=(a,b,r)=>length(sub(a,b))<r;
    if(time>data.time){fail(['Mission time expired','任务超时']);return;}
    if(m.marker?.anchor) m.marker.p=[...m.marker.anchor.p];
    switch(data.kind){
      case 'gates': {
        const target=game.goals[m.stage];
        m.readout=withTime(labelFor('Gate ','门点 ')+(m.stage+1)+' / '+data.route.length);
        if(near(ship.p,target.p,target.radius)){
          target.active=false;m.stage++;game.playCue('select');
          if(m.stage===data.route.length) done();
          else game.goals[m.stage].active=true;
        }
        break;
      }
      case 'intercept':
        m.readout=withTime(labelFor('Intercept FALCON RELAY','拦截猎鹰中继机'));
        if(!m.asset.alive) done();
        else if(near(m.asset.p,m.asset.params.runner,22)) fail(['The contact escaped','拦截目标已逃离']);
        break;
      case 'escort':
        m.readout=withTime(labelFor('COPPER LEAD hull ','铜翼长机机体 ')+Math.ceil(m.asset.hp/m.asset.maxHp*100)+'%');
        if(!m.asset.alive) fail(['Copper Lead was lost','铜翼长机被击毁']);
        else if(near(m.asset.p,m.marker.p,m.marker.radius)) done();
        break;
      case 'defense':
        m.readout=withTime(labelFor('Station ','基地 ')+Math.ceil(m.base.hp/m.base.maxHp*100)+'%  ·  '+labelFor('Flight ','来袭批次 ')+(m.stage+1)+'/2');
        if(!m.base.alive){fail(['Elm Station was destroyed','榆林基地被摧毁']);break;}
        if(game.enemies().length===0){
          if(m.stage===1){done();break;}
          if(!m.runAt) m.runAt=run.time+4.5;
          if(run.time>=m.runAt){
            m.stage=1;game.spawnGroup(3,true,{raid:true});game.notify(['SECOND FLIGHT INBOUND','第二批敌机接近'],3,'danger');
          }
        }
        break;
      case 'strike':
        if(m.stage===0){
          m.readout=withTime(labelFor('Destroy North Relay','摧毁北侧中继站'));
          if(!m.asset.alive){
            m.marker.active=false;m.stage=1;
            m.marker=gate(game.safePoint(483,56,740),{short:'EXIT',radius:34,drawGate:true});
            game.notify(['RELAY DOWN · RETURN TO CORRIDOR','中继站摧毁 · 返回走廊'],2.4,'team');
          }
        }else{
          m.readout=withTime(labelFor('Return to the marked corridor','返回标记走廊'));
          if(near(ship.p,m.marker.p,m.marker.radius)) done();
        }
        break;
    }
  }
  return {list,start,step};
})();
globalThis.patrolMissions=patrolMissions;
