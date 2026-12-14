package com.patrol;

import java.io.IOException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/campaign")
class CampaignApi {
    record Start(int level) { }
    record Ticket(String id,int level,int seed,InventoryApi.Loadout loadout) { }
    record Settlement(int level,int stars,int coins,int diamonds,int xp,int kills,int ticks,int shots,int damage,int taken,Map<String,Integer> cargo) { }
    record Progress(Map<Integer,Integer> stars,List<Settlement> recent) { }

    private static final Duration TICKET_LIFETIME=Duration.ofMinutes(35);
    private final FlightVerifier verifier;
    private final CampaignService service;
    private final ObjectMapper json;
    private final SurvivalApi.Expeditions expeditions;

    CampaignApi(FlightVerifier verifier,CampaignService service,ObjectMapper json,SurvivalApi.Expeditions expeditions) {
        this.verifier=verifier;this.service=service;this.json=json;this.expeditions=expeditions;
    }

    @GetMapping Progress progress(@AuthenticationPrincipal PatrolSecurity.Pilot pilot) { return service.progress(pilot.id); }

    @PostMapping("/start") Ticket start(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,@RequestBody Start input) {
        if(input.level()<1||input.level()>30) throw new Rejected(HttpStatus.BAD_REQUEST,"invalid_level");
        return service.start(pilot.id,input.level());
    }

    @PostMapping("/{ticket}/settle") Settlement settle(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,
                                                       @PathVariable String ticket,HttpServletRequest request) throws IOException {
        var attempt=service.attempt(pilot.id,ticket);
        if(attempt.settledAt!=null) return attempt.levelNumber==0?expeditions.result(attempt):result(attempt);
        Duration age=Duration.between(attempt.createdAt,Instant.now());
        if(age.compareTo(TICKET_LIFETIME)>=0) throw new Rejected(HttpStatus.GONE,"ticket_expired");
        int maxBody=attempt.levelNumber==0?400_000:200_000,maxTicks=attempt.levelNumber==0?21_660:10_850;
        byte[] body=request.getInputStream().readNBytes(maxBody+1);
        if(body.length>maxBody) throw new Rejected(HttpStatus.PAYLOAD_TOO_LARGE,"invalid_trace");
        List<List<Integer>> frames=new ArrayList<>();
        int ticks=0,orders=0;
        try {
            var trace=json.readTree(body);
            if(trace==null||!trace.isArray()||trace.isEmpty()) throw new Rejected(HttpStatus.BAD_REQUEST,"invalid_trace");
            for(var entry:trace) {
                if(!entry.isArray()||entry.size()!=2||!entry.get(0).isIntegralNumber()||!entry.get(0).canConvertToInt()||
                        !entry.get(1).isIntegralNumber()||!entry.get(1).canConvertToInt()) throw new Rejected(HttpStatus.BAD_REQUEST,"invalid_trace");
                int frame=entry.get(0).asInt(),count=entry.get(1).asInt();
                // Paused orders do not advance time. The verifier recomputes
                // each slot, recipe, credit cost and cap in submission order.
                if(count==0&&attempt.levelNumber==0&&frame>=-279&&frame<0&&++orders<=192){
                    frames.add(List.of(frame,0));continue;
                }
                if(frame<0||(frame>>>20&31)>30||(frame>>>25&31)>30||count<1||count>maxTicks-ticks) {
                    throw new Rejected(HttpStatus.BAD_REQUEST,"invalid_trace");
                }
                ticks+=count;frames.add(List.of(frame,count));
            }
        } catch(JsonProcessingException error) { throw new Rejected(HttpStatus.BAD_REQUEST,"invalid_trace"); }
        if(ticks==0) throw new Rejected(HttpStatus.BAD_REQUEST,"invalid_trace");
        if(ticks>60*(age.toSeconds()+2)) throw new Rejected(HttpStatus.CONFLICT,"trace_too_fast");
        var verified=verifier.verify(attempt,frames);
        if(!verified.valid()||verified.frames()!=ticks||verified.stars()<0||verified.stars()>3||
                verified.kills()<0||verified.damage()<0||verified.taken()<0||verified.shots()<0) {
            throw new Rejected(HttpStatus.UNPROCESSABLE_ENTITY,"invalid_trace");
        }
        return attempt.levelNumber==0?expeditions.finish(pilot.id,ticket,verified):service.finish(pilot.id,ticket,verified);
    }

    @ExceptionHandler(Rejected.class) ResponseEntity<Map<String,String>> rejected(Rejected e) {
        return ResponseEntity.status(e.status).body(Map.of("code",e.getMessage()));
    }

    @ExceptionHandler(FlightVerifier.ReplayBusy.class) ResponseEntity<Map<String,String>> busy() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("code","verification_unavailable"));
    }

    static Settlement result(CampaignAttempt a) {
        return new Settlement(a.levelNumber,a.stars,a.goldAward,a.diamondAward,a.xpAward,a.kills,a.ticks,a.shots,a.damage,a.taken,Map.of());
    }

    static final class Rejected extends RuntimeException {
        final HttpStatus status;
        Rejected(HttpStatus status,String code) { super(code);this.status=status; }
    }

    @Service
    static class CampaignService {
        private final CampaignAttempts attempts;
        private final CampaignProgressRepository progress;
        private final PlayerRepository players;
        private final InventoryApi.Inventory inventory;
        private final Goals.Progress goals;
        private final ClientPage client;
        private final com.fasterxml.jackson.databind.JsonNode rewards;
        private int reward(String key){return rewards.required(key).asInt();}
        private final SecureRandom random=new SecureRandom();

        CampaignService(CampaignAttempts attempts,CampaignProgressRepository progress,PlayerRepository players,InventoryApi.Inventory inventory,Goals.Progress goals,ClientPage client,PatrolCatalog catalog) {
            this.goals=goals;this.client=client;this.rewards=catalog.campaign;
            this.attempts=attempts;this.progress=progress;this.players=players;this.inventory=inventory;
        }

        @Transactional(readOnly=true)
        public Progress progress(String player) {
            Map<Integer,Integer> ratings=new LinkedHashMap<>();
            progress.findByPlayerId(player).forEach(row->ratings.put(row.levelNumber,row.stars));
            return new Progress(ratings,attempts.findTop10ByPlayerIdAndLevelNumberGreaterThanAndSettledAtIsNotNullOrderBySettledAtDesc(player,0)
                    .stream().map(CampaignApi::result).toList());
        }

        CampaignAttempt attempt(String player,String id) {
            return attempts.findByIdAndPlayerId(id,player).orElseThrow(()->new Rejected(HttpStatus.NOT_FOUND,"invalid_ticket"));
        }

        @Transactional
        public Ticket start(String player,int level) {
            var account=players.findForUpdate(player).orElseThrow();
            if(level!=1&&!progress.existsByPlayerIdAndLevelNumber(player,level-1)) throw new Rejected(HttpStatus.CONFLICT,"level_locked");
            Instant now=Instant.now();
            var previous=attempts.findFirstByPlayerIdOrderByCreatedAtDesc(player).orElse(null);
            if(previous!=null&&previous.levelNumber==level&&client.build().equals(previous.buildHash)&&previous.settledAt==null&&
                    Duration.between(previous.createdAt,now).compareTo(TICKET_LIFETIME)<0) {
                return new Ticket(previous.id,previous.levelNumber,previous.seed,inventory.decode(previous.loadout));
            }
            if(previous!=null&&previous.createdAt.plusSeconds(2).isAfter(now)) throw new Rejected(HttpStatus.TOO_MANY_REQUESTS,"rate_limited");
            var a=new CampaignAttempt();
            a.id=UUID.randomUUID().toString();a.playerId=player;a.levelNumber=level;a.seed=random.nextInt(1,Integer.MAX_VALUE);a.createdAt=now;
            var loadout=inventory.flight(inventory.hangar(account));
            a.loadout=inventory.encode(loadout);a.buildHash=client.build();
            attempts.save(a);
            return new Ticket(a.id,level,a.seed,loadout);
        }

        @Transactional
        public Settlement finish(String player,String id,FlightVerifier.Result verified) {
            var account=players.findForUpdate(player).orElseThrow();
            var attempt=attempt(player,id);
            if(attempt.settledAt!=null) return result(attempt);
            int level=attempt.levelNumber,stars=verified.stars(),coins=0,diamonds=0,xp=0;
            if(stars>0) {
                String key=player+':'+level;
                var row=progress.findById(key).orElseGet(CampaignProgress::new);
                if(row.stars==0) {
                    coins+=level<=5?reward("cadetBase")+level*reward("cadetStep"):Math.min(reward("cap"),reward("base")+RewardGrowth.chapterGrowth(level,reward("step")));
                    xp+=reward("baseXp")+RewardGrowth.chapterGrowth(level,reward("xpStep"));
                    account.parts+=level%5==0?reward("chapterParts"):reward("parts");
                    if(level%5==0){coins+=reward("chapterBase")+RewardGrowth.chapterGrowth(level,reward("chapterStep"));diamonds+=reward("chapterGems")+Math.min(4,level/5);}
                }
                if(stars==3&&row.stars<3){coins+=reward("threeStars");diamonds+=1;xp+=reward("starsXp");}
                row.id=key;row.playerId=player;row.levelNumber=level;row.stars=Math.max(row.stars,stars);
                progress.save(row);
            }
            account.coins+=coins;account.diamonds+=diamonds;PilotMailbox.award(account,xp);
            attempt.settledAt=Instant.now();attempt.stars=stars;attempt.kills=verified.kills();attempt.ticks=verified.frames();
            attempt.shots=verified.shots();attempt.damage=verified.damage();attempt.taken=verified.taken();
            attempt.goldAward=coins;attempt.diamondAward=diamonds;attempt.xpAward=xp;
            inventory.addExperience(account,attempt,xp);
            goals.flight(attempt,verified,Map.of("stars",progress.findByPlayerId(player).stream().mapToInt(row->row.stars).sum()));
            return result(attempt);
        }
    }
}
