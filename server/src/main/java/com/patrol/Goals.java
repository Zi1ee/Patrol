package com.patrol;

import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import jakarta.persistence.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@Entity
class PilotLog {
    @Id @Column(length=64) String id;
    @Column(length=36) String playerId;
    @Column(length=4096) String metrics="{}";
    @Column(length=4096) String unlocked="{}";
    @Column(length=4096) String claimed="{}";
}
interface PilotLogs extends JpaRepository<PilotLog,String> {}

@RestController
@RequestMapping("/api/goals")
class Goals {
    record Entry(String id,long value,Long unlocked,Long claimed,String periodKey) {}
    record Report(JsonNode totals,List<Entry> entries) {}
    private final Progress progress;
    Goals(Progress progress){this.progress=progress;}

    @GetMapping Report report(@AuthenticationPrincipal PatrolSecurity.Pilot pilot){return progress.report(pilot.id);}
    @PostMapping("/{goal}/{period}") Report claim(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,
            @PathVariable String goal,@PathVariable String period){return progress.claim(pilot.id,goal,period);}

    // All writers run under the same pilot row lock as the source transaction.
    @Service
    static class Progress {
        private final PlayerRepository players;
        private final PilotLogs logs;
        private final PatrolCatalog catalog;
        private final ObjectMapper json;
        private static final Set<String> PEAKS=Set.of("chain","highest","hunt","value","planes","level","set","stars","streak");

        Progress(PlayerRepository players,PilotLogs logs,PatrolCatalog catalog,ObjectMapper json){
            this.players=players;this.logs=logs;this.catalog=catalog;this.json=json;
        }
        private ObjectNode parse(String value){
            try{return (ObjectNode)json.readTree(value);}
            catch(java.io.IOException e){throw new IllegalStateException("Invalid pilot log",e);}
        }
        private Map<String,String> keys(Instant time){
            LocalDate day=time.atZone(ZoneOffset.UTC).toLocalDate();
            return Map.of("all","all","daily","d"+day,"weekly","w"+day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)));
        }
        private PilotLog log(String player,String period){
            String key=player+":"+period;
            return logs.findById(key).orElseGet(()->{
                var row=new PilotLog();row.id=key;row.playerId=player;return row;
            });
        }
        @Transactional(propagation=Propagation.MANDATORY)
        public void event(String player,Map<String,Integer> changes){
            Instant now=Instant.now();
            for(var period:keys(now).entrySet()){
                var row=log(player,period.getValue());
                var metrics=parse(row.metrics);var unlocked=parse(row.unlocked);
                for(var delta:changes.entrySet()){
                    String key=delta.getKey();int value=delta.getValue();
                    long old=metrics.path(key).asLong();
                    metrics.put(key,PEAKS.contains(key)?Math.max(old,value):old+value);
                }
                if(changes.containsKey("exits")){
                    long streak=changes.get("exits")==0?0:metrics.path("current").asLong()+1;
                    metrics.put("current",streak);metrics.put("streak",Math.max(streak,metrics.path("streak").asLong()));
                }
                for(var goal:catalog.goals){
                    String id=goal.path("id").asText();
                    if(period.getKey().equals(goal.path("period").asText())&&!unlocked.has(id)&&
                            metrics.path(goal.path("metric").asText()).asLong()>=goal.path("target").asLong()){
                        unlocked.put(id,now.toEpochMilli());
                    }
                }
                row.metrics=metrics.toString();row.unlocked=unlocked.toString();logs.save(row);
            }
        }
        public void flight(CampaignAttempt a,FlightVerifier.Result proof,Map<String,Integer> extra){
            var changes=new HashMap<>(proof.metrics());
            changes.put("flights",1);changes.put("ticks",a.ticks);changes.put("kills",a.kills);changes.put("earned",a.goldAward);
            if(a.levelNumber==0){
                changes.put("expeditions",1);changes.put("exits",a.stars);changes.put("hunt",a.kills);
            }else if(a.stars>0){
                changes.put("wins",1);changes.put("highest",a.levelNumber);
                if(a.stars==3) changes.put("perfect",1);
                if(a.levelNumber==3) changes.put("low",1);
                if(a.levelNumber>=6&&a.taken==0&&a.kills>0) changes.put("clean",1);
                if(a.levelNumber==19&&a.taken==0) changes.put("secret",1);
                if(Set.of(20,25,30).contains(a.levelNumber)) changes.put("boss",1);
            }
            changes.putAll(extra);
            event(a.playerId,changes);
        }
        @Transactional(readOnly=true)
        public Report report(String player){return report(player,Instant.now());}
        private Report report(String player,Instant time){
            var entries=new ArrayList<Entry>();
            ObjectNode totals=json.createObjectNode();
            for(var period:keys(time).entrySet()){
                var row=log(player,period.getValue());
                var metrics=parse(row.metrics);var unlocked=parse(row.unlocked);var claimed=parse(row.claimed);
                if(period.getKey().equals("all")) totals=metrics;
                for(var goal:catalog.goals) if(period.getKey().equals(goal.path("period").asText())){
                    String id=goal.path("id").asText();
                    entries.add(new Entry(id,metrics.path(goal.path("metric").asText()).asLong(),
                            unlocked.has(id)?unlocked.get(id).asLong():null,claimed.has(id)?claimed.get(id).asLong():null,period.getValue()));
                }
            }
            return new Report(totals,entries);
        }
        @Transactional
        public Report claim(String player,String goalId,String key){
            var account=players.findForUpdate(player).orElseThrow();
            Instant now=Instant.now();
            for(var goal:catalog.goals) if(goalId.equals(goal.path("id").asText())&&key.equals(keys(now).get(goal.path("period").asText()))){
                var row=log(player,key);
                if(!parse(row.unlocked).has(goalId)) break;
                var claims=parse(row.claimed);
                if(!claims.has(goalId)){
                    account.coins+=goal.required("coins").asInt();
                    account.diamonds+=goal.required("diamonds").asInt();
                    account.parts+=goal.required("parts").asInt();
                    claims.put(goalId,now.toEpochMilli());row.claimed=claims.toString();
                }
                return report(player,now);
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
    }
}
