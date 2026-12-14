package com.patrol;

import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/mailbox")
class PilotMailbox {
    private static final int RELEASE_40_BIT=0, RELEASE_41_BIT=1;
    record Message(String id,String title,String body,String titleEn,String bodyEn,boolean read,String kind,Integer level){}
    record Inbox(List<Message> messages,int unread){}
    private final Box box;
    PilotMailbox(Box box){this.box=box;}

    @GetMapping Inbox view(@AuthenticationPrincipal PatrolSecurity.Pilot pilot){return box.view(pilot.id);}
    @PutMapping("/{id}/read") Inbox read(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,@PathVariable String id){
        return box.mark(pilot.id,id);
    }

    static int level(long xp){return (int)Math.min(50,1+xp/500);}
    // Called only under the settlement transaction's account lock. No level
    // messages are fabricated for XP already present in a pre-4.0 save.
    static void award(PlayerAccount pilot,int xp){
        if(xp<=0)return;
        int before=level(pilot.pilotXp);
        pilot.pilotXp+=xp;
        for(int level=before+1;level<=level(pilot.pilotXp);level++)pilot.levelMail|=1L<<level;
    }

    @Service
    static class Box {
        private final PlayerRepository players;
        Box(PlayerRepository players){this.players=players;}

        @Transactional(readOnly=true)
        public Inbox view(String pilot){return collect(players.findById(pilot).orElseThrow());}

        @Transactional
        public Inbox mark(String pilot,String id){
            var p=players.findForUpdate(pilot).orElseThrow();
            int bit;
            if(id.equals("release-v4"))bit=RELEASE_40_BIT;
            else if(id.equals("release-v41"))bit=RELEASE_41_BIT;
            else {
                if(!id.matches("level-(?:[2-9]|[1-4][0-9]|50)"))throw new ResponseStatusException(HttpStatus.NOT_FOUND);
                bit=Integer.parseInt(id.substring(6));
                if((p.levelMail&(1L<<bit))==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            }
            p.readMail|=1L<<bit;
            return collect(p);
        }
        private static Inbox collect(PlayerAccount p){
            List<Message> messages=new ArrayList<>();
            messages.add(new Message("release-v41","Patrol 4.1：仓库与成长",
                "将鼠标移到装备上查看属性，右键可以升级；对比时先后选两件装备。闲置装备可勾选批量出售，装备和零件数量实时显示。后期战机、装备和奖励的成长更平缓，已有资产、等级和记录保留。",
                "Patrol 4.1: Warehouse and progression",
                "Hover over gear for its stats, right-click to upgrade, and choose two pieces to compare. Review and sell spare gear in one batch; item and part counts update as you go. Late growth is gentler; existing gear, levels, balances and records are kept.",
                (p.readMail&(1L<<RELEASE_41_BIT))!=0,"release",null));
            for(int level=50;level>=2;level--){
                long bit=1L<<level;
                if((p.levelMail&bit)!=0)messages.add(new Message("level-"+level,"飞行员等级提升至 Lv."+level,
                    "累计获得 "+((level-1)*500)+" 点飞行员经验。飞行员等级与机体等级独立，不提升新购战机等级。",
                    "Pilot promoted to Lv."+level,"Earned "+((level-1)*500)+" pilot XP. Pilot rank is independent of aircraft levels.",
                    (p.readMail&bit)!=0,"level",level));
            }
            messages.add(new Message("release-v4","Patrol 4.0 已发布",
                "机库、仓库和商店独立开放。商店每日刷新战机；仓库可管理装备。打开作战模式卡片可查看规则，飞行前请查看新版键位。已有账号、战机和涂装继续有效。",
                "Patrol 4.0 is here","Visit the separate hangar, warehouse and daily shop. Review each mode and the new controls before your next flight. Existing pilots, aircraft and liveries are retained.",
                (p.readMail&(1L<<RELEASE_40_BIT))!=0,"release",null));
            return new Inbox(messages,(int)messages.stream().filter(m->!m.read()).count());
        }
    }
}
