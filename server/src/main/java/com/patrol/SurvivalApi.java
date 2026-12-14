package com.patrol;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/survival")
class SurvivalApi {
    record Preparation(boolean insured,int ammo,int missiles,int repairs) { }
    record Ticket(String id,int seed,boolean insured,InventoryApi.Loadout loadout) { }
    record Status(Ticket active,List<CampaignApi.Settlement> recent) { }
    private final Expeditions expeditions;

    SurvivalApi(Expeditions expeditions){this.expeditions=expeditions;}

    @GetMapping Status status(@AuthenticationPrincipal PatrolSecurity.Pilot pilot){return expeditions.status(pilot.id);}

    @PostMapping("/start") Ticket start(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,@RequestBody Preparation prep){
        if(prep.ammo()<0||prep.ammo()>140||prep.missiles()<0||prep.missiles()>6||prep.repairs()<0||prep.repairs()>3){
            throw new CampaignApi.Rejected(HttpStatus.BAD_REQUEST,"invalid_loadout");
        }
        return expeditions.start(pilot.id,prep);
    }

    @PostMapping("/{id}/abandon") CampaignApi.Settlement abandon(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,@PathVariable String id){
        return expeditions.abandon(pilot.id,id);
    }

    @ExceptionHandler(CampaignApi.Rejected.class) ResponseEntity<Map<String,String>> rejected(CampaignApi.Rejected e){
        return ResponseEntity.status(e.status).body(Map.of("code",e.getMessage()));
    }

    @ExceptionHandler(InventoryApi.Rejected.class) ResponseEntity<Map<String,String>> gear(InventoryApi.Rejected e){
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("code",e.getMessage()));
    }

    @Service
    static class Expeditions {
        private final PlayerRepository players;
        private final CampaignAttempts attempts;
        private final InventoryApi.Inventory inventory;
        private final PatrolCatalog catalog;
        private final Goals.Progress goals;
        private final ClientPage client;
        private final com.fasterxml.jackson.databind.ObjectMapper json;
        private final SecureRandom random=new SecureRandom();

        Expeditions(PlayerRepository players,CampaignAttempts attempts,InventoryApi.Inventory inventory,PatrolCatalog catalog,com.fasterxml.jackson.databind.ObjectMapper json,Goals.Progress goals,ClientPage client){
            this.goals=goals;this.client=client;
            this.catalog=catalog;this.json=json;
            this.players=players;this.attempts=attempts;this.inventory=inventory;
        }

        private static boolean expired(CampaignAttempt attempt){
            return Duration.between(attempt.createdAt,Instant.now()).compareTo(Duration.ofMinutes(35))>=0;
        }

        @Transactional
        public Status status(String player){
            var account=players.findForUpdate(player).orElseThrow();
            var active=active(account);
            var recent=attempts.findTop10ByPlayerIdAndLevelNumberAndSettledAtIsNotNullOrderBySettledAtDesc(player,0)
                    .stream().map(this::result).toList();
            return new Status(active==null?null:ticket(active),recent);
        }

        @Transactional
        public Ticket start(String player,Preparation prep){
            var account=players.findForUpdate(player).orElseThrow();
            if(active(account)!=null) throw new CampaignApi.Rejected(HttpStatus.CONFLICT,"survival_active");
            InventoryApi.Loadout loadout;
            if(prep.insured()) loadout=new InventoryApi.Loadout("sparrow",1,"default",List.of(),140,4,1);
            else{
                var stock=inventory.hangar(account);
                var plane=inventory.flight(stock);
                if(prep.ammo()>0) InventoryApi.Inventory.take(stock.items(),"cannon",prep.ammo());
                if(prep.missiles()>0) InventoryApi.Inventory.take(stock.items(),"missile",prep.missiles());
                if(prep.repairs()>0) InventoryApi.Inventory.take(stock.items(),"repairkit",prep.repairs());
                for(String part:plane.fitted()) InventoryApi.Inventory.take(stock.items(),part,1);
                inventory.save(account,stock);
                loadout=new InventoryApi.Loadout(plane.aircraft(),plane.level(),plane.skin(),plane.fitted(),prep.ammo(),prep.missiles(),prep.repairs(),plane.gearLevels());
            }
            var attempt=new CampaignAttempt();attempt.id=UUID.randomUUID().toString();attempt.playerId=player;
            attempt.levelNumber=0;attempt.seed=random.nextInt(1,Integer.MAX_VALUE);attempt.createdAt=Instant.now();
            attempt.buildHash=client.build();attempt.insured=prep.insured();attempt.loadout=inventory.encode(loadout);attempts.save(attempt);
            return ticket(attempt);
        }

        @Transactional
        public CampaignApi.Settlement abandon(String player,String id){
            var account=players.findForUpdate(player).orElseThrow();
            var attempt=attempt(player,id);
            if(attempt.settledAt==null){
                if(!retireOlderBuild(account,attempt)) loss(account,attempt);
            }
            return result(attempt);
        }

        @Transactional
        public CampaignApi.Settlement finish(String player,String id,FlightVerifier.Result proof){
            var account=players.findForUpdate(player).orElseThrow();
            var attempt=attempt(player,id);
            if(attempt.settledAt!=null) return result(attempt);
            var outcome=proof.survival();
            if(outcome==null||outcome.cargo()==null||(outcome.capacity()!=10&&outcome.capacity()!=14&&outcome.capacity()!=18)
                    ||outcome.cargo().size()>outcome.capacity()||outcome.ammo()<0||outcome.missiles()<0||outcome.repairs()<0) {
                throw new CampaignApi.Rejected(HttpStatus.UNPROCESSABLE_ENTITY,"invalid_trace");
            }
            var issued=inventory.decode(attempt.loadout);
            var stock=inventory.hangar(account);
            int count=0,value=0,tier=0;
            boolean repeatTraining=proof.kills()==0&&attempts.existsByPlayerIdAndLevelNumberAndTicksGreaterThan(player,0,0);
            if(outcome.extracted()&&!attempt.insured){
                for(String item:issued.fitted()) refundIssued(stock.items(),item,1);
                refundIssued(stock.items(),"cannon",Math.min(issued.ammo(),outcome.ammo()));
                refundIssued(stock.items(),"missile",Math.min(issued.missiles(),outcome.missiles()));
                refundIssued(stock.items(),"repairkit",Math.min(issued.repairs(),outcome.repairs()));
            }
            for(var entry:outcome.cargo().entrySet()){
                String item=entry.getKey();int amount=entry.getValue();
                if(amount<1||amount>outcome.capacity()||count+amount>outcome.capacity()) throw new CampaignApi.Rejected(HttpStatus.UNPROCESSABLE_ENTITY,"invalid_trace");
                count+=amount;
                if(item.equals("parts")){
                    if(!repeatTraining) account.parts+=outcome.extracted()?amount:Math.min(2,amount);
                    value+=amount*25;
                }else{
                    var known=catalog.items.get(item);
                    if(known==null||!known.has("mods")||!outcome.extracted()) throw new CampaignApi.Rejected(HttpStatus.UNPROCESSABLE_ENTITY,"invalid_trace");
                    tier=Math.max(tier,known.path("tier").asInt());
                    if(!repeatTraining) InventoryApi.Inventory.give(stock.items(),item,amount);value+=known.path("price").asInt()*amount/6;
                }
            }
            cleanLoadout(account,stock);
            int coins=outcome.extracted()&&!repeatTraining?RewardGrowth.survivalGold(proof.kills(),value):0;
            int diamonds=outcome.extracted()&&proof.kills()>=4?1:0;
            int experience=outcome.extracted()&&!repeatTraining?RewardGrowth.survivalXp(proof.kills()):Math.min(30,proof.kills()*6);
            account.coins+=coins;account.diamonds+=diamonds;PilotMailbox.award(account,experience);
            attempt.stars=outcome.extracted()?1:0;attempt.cargo=inventory.encode(repeatTraining?Map.of():outcome.cargo());
            attempt.settledAt=Instant.now();attempt.kills=proof.kills();attempt.ticks=proof.frames();attempt.shots=proof.shots();
            attempt.damage=proof.damage();attempt.taken=proof.taken();attempt.goldAward=coins;attempt.diamondAward=diamonds;attempt.xpAward=experience;
            inventory.addExperience(account,attempt,experience);
            goals.flight(attempt,proof,outcome.extracted()&&!repeatTraining?
                    Map.of("value",value,"rare",tier>=3?1:0,"legend",tier==4?1:0):Map.of());
            return result(attempt);
        }

        CampaignApi.Settlement result(CampaignAttempt attempt){
            try{
                var cargo=json.readValue(attempt.cargo,new TypeReference<Map<String,Integer>>(){});
                return new CampaignApi.Settlement(0,attempt.stars,attempt.goldAward,attempt.diamondAward,attempt.xpAward,attempt.kills,
                        attempt.ticks,attempt.shots,attempt.damage,attempt.taken,cargo);
            }catch(JsonProcessingException error){throw new IllegalStateException("Survival cargo is invalid",error);}
        }

        private void cleanLoadout(PlayerAccount account,InventoryApi.Hangar stock){
            var fitted=new ArrayList<>(stock.fitted());
            fitted.removeIf(item->stock.items().getOrDefault(item,0)==0);
            inventory.save(account,stock.equipped(stock.active(),stock.skin(),fitted));
        }

        private CampaignAttempt active(PlayerAccount account){
            var attempt=attempts.findFirstByPlayerIdAndLevelNumberAndSettledAtIsNullOrderByCreatedAtDesc(account.id,0).orElse(null);
            // Refund incompatible paid tickets even if their gameplay timer has expired.
            // Only one active survival ticket is allowed; all entry points hold the account lock.
            if(attempt!=null&&retireOlderBuild(account,attempt)) return null;
            if(attempt!=null&&expired(attempt)){loss(account,attempt);return null;}
            return attempt;
        }

        private CampaignAttempt attempt(String player,String id){
            return attempts.findByIdAndPlayerId(id,player).filter(a->a.levelNumber==0)
                    .orElseThrow(()->new CampaignApi.Rejected(HttpStatus.NOT_FOUND,"invalid_ticket"));
        }

        private Ticket ticket(CampaignAttempt attempt){return new Ticket(attempt.id,attempt.seed,attempt.insured,inventory.decode(attempt.loadout));}

        private boolean retireOlderBuild(PlayerAccount account,CampaignAttempt attempt){
            if(attempt.settledAt!=null||client.build().equals(attempt.buildHash)) return false;
            if(!attempt.insured){
                var issued=inventory.decode(attempt.loadout);
                // The stored server-issued snapshot is the only source of refundable quantities.
                if(issued.ammo()<0||issued.ammo()>140||issued.missiles()<0||issued.missiles()>6||issued.repairs()<0||issued.repairs()>3||
                        issued.fitted()==null||issued.fitted().size()>4||(issued.fitted().stream().distinct().count()!=issued.fitted().size())||
                        issued.fitted().stream().anyMatch(item->item==null||!catalog.items.path(item).has("mods"))) {
                    throw new IllegalStateException("Older survival issuance is invalid");
                }
                var stock=inventory.hangar(account);
                refundIssued(stock.items(),"cannon",issued.ammo());
                refundIssued(stock.items(),"missile",issued.missiles());
                refundIssued(stock.items(),"repairkit",issued.repairs());
                for(String item:issued.fitted()) refundIssued(stock.items(),item,1);
                inventory.save(account,stock);
            }
            settleWithoutRewards(attempt);
            return true;
        }

        private static void refundIssued(Map<String,Integer> stock,String id,int count){
            // A pilot may have replenished while this sortie was pending. Restitution
            // restores exact server-owned stock rather than applying a new purchase cap.
            if(count>0) stock.merge(id,count,Math::addExact);
        }

        private void loss(PlayerAccount account,CampaignAttempt attempt){
            cleanLoadout(account,inventory.hangar(account));
            settleWithoutRewards(attempt);
            goals.event(account.id,Map.of("exits",0));
        }

        private static void settleWithoutRewards(CampaignAttempt attempt){
            attempt.settledAt=Instant.now();attempt.stars=0;attempt.kills=0;attempt.ticks=0;attempt.shots=0;attempt.damage=0;attempt.taken=0;
            attempt.goldAward=0;attempt.diamondAward=0;attempt.xpAward=0;attempt.cargo="{}";
        }
    }
}
