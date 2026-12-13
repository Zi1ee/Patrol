package com.patrol;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/inventory")
class InventoryApi {
    record Order(String requestId,String action,String item,int quantity) { }
    record Hangar(Map<String,Integer> aircraft,Map<String,Integer> items,String active,String skin,List<String> fitted,
                  Map<String,List<String>> presets,List<String> locked,Map<String,Integer> experience) {
        Hangar {
            if(presets==null) presets=new java.util.HashMap<>();
            if(locked==null) locked=new ArrayList<>();
            if(experience==null) experience=new java.util.HashMap<>();
        }
        Hangar equipped(String plane,String livery,List<String> gear){
            return new Hangar(aircraft,items,plane,livery,gear,presets,locked,experience);
        }
    }
    record Loadout(String aircraft,int level,String skin,List<String> fitted,int ammo,int missiles,int repairs) { }
    record Stock(Hangar hangar,int coins,int diamonds,int parts) { }
    private final Inventory inventory;

    InventoryApi(Inventory inventory){this.inventory=inventory;}

    @GetMapping Stock stock(@AuthenticationPrincipal PatrolSecurity.Pilot pilot){return inventory.stock(pilot.id);}

    @PostMapping Stock order(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,@RequestBody Order input){
        if(input.action()==null||!input.action().matches("buy|sell|craft|toggle|choose|upgrade|skin|save|apply|protect|recycle")||input.item()==null||
                !input.item().matches("[a-z]{3,24}")||input.quantity()<1||input.quantity()>20) throw new Rejected("invalid_item");
        try{if(!UUID.fromString(input.requestId()).toString().equals(input.requestId())) throw new IllegalArgumentException();}
        catch(IllegalArgumentException|NullPointerException error){throw new Rejected("invalid_order");}
        return inventory.order(pilot.id,input);
    }

    @ExceptionHandler(Rejected.class)
    ResponseEntity<Map<String,String>> rejected(Rejected error){
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("code",error.getMessage()));
    }

    static final class Rejected extends RuntimeException {
        Rejected(String reason){super(reason);}
    }

    @Service
    static class Inventory {
        final PatrolCatalog catalog;
        final ObjectMapper json;
        private final PlayerRepository players;
        private final EconomyReceipts receipts;
        private final Goals.Progress goals;

        Inventory(PatrolCatalog catalog,ObjectMapper json,PlayerRepository players,EconomyReceipts receipts,Goals.Progress goals){
            this.goals=goals;
            this.catalog=catalog;this.json=json;this.players=players;this.receipts=receipts;
        }

        Hangar hangar(PlayerAccount player){
            try{
                return player.hangar.equals("{}")?json.treeToValue(catalog.starting,Hangar.class):json.readValue(player.hangar,Hangar.class);
            }catch(JsonProcessingException error){throw new IllegalStateException("Pilot inventory is invalid",error);}
        }

        void save(PlayerAccount player,Hangar stock){player.hangar=encode(stock);}
        String encode(Object value){
            try{return json.writeValueAsString(value);}
            catch(JsonProcessingException error){throw new IllegalStateException("Cannot store inventory",error);}
        }

        void addExperience(PlayerAccount account,CampaignAttempt attempt,int xp){
            if(xp<=0) return;
            var stock=hangar(account);
            String plane=decode(attempt.loadout).aircraft();
            stock.experience().compute(plane,(id,value)->Math.min(1000000,(value==null?0:value)+xp));
            save(account,stock);
        }

        Loadout flight(Hangar stock){
            return new Loadout(stock.active(),stock.aircraft().get(stock.active()),stock.skin(),stock.fitted().stream()
                    .filter(item->stock.items().getOrDefault(item,0)>0).toList(),-1,-1,0);
        }

        Loadout decode(String source){
            try{return source.equals("{}")?new Loadout("sparrow",1,"default",List.of(),-1,-1,0):json.readValue(source,Loadout.class);}
            catch(JsonProcessingException error){throw new IllegalStateException("Flight loadout is invalid",error);}
        }

        @Transactional(readOnly=true)
        public Stock stock(String player){return snapshot(players.findById(player).orElseThrow());}

        private Stock snapshot(PlayerAccount player){return new Stock(hangar(player),player.coins,player.diamonds,player.parts);}

        int spend(PlayerAccount player,JsonNode item,int quantity){
            int price=item.required("price").asInt()*quantity;
            if(item.path("currency").asText().equals("diamonds")){
                if(player.diamonds<price) throw new Rejected("insufficient_diamonds");
                player.diamonds-=price;
            }else{
                if(player.coins<price) throw new Rejected("insufficient_coins");
                player.coins-=price;
            }
            return price;
        }

        static void take(Map<String,Integer> inventory,String item,int quantity){
            int entry=inventory.getOrDefault(item,0);
            if(entry<quantity) throw new Rejected("insufficient_items");
            if(entry==quantity) inventory.remove(item);
            else inventory.put(item,entry-quantity);
        }

        static void give(Map<String,Integer> inventory,String item,int quantity){
            if(quantity>0) inventory.put(item,Math.min(9999,inventory.getOrDefault(item,0)+quantity));
        }

        @Transactional
        public Stock order(String id,Order order){
            var player=players.findForUpdate(id).orElseThrow();
            String key=id+':'+order.requestId(), fingerprint=order.action()+':'+order.item()+':'+order.quantity();
            var previous=receipts.findById(key).orElse(null);
            if(previous!=null){
                if(!previous.command.equals(fingerprint)) throw new Rejected("invalid_order");
                return snapshot(player);
            }
            var stock=hangar(player);
            String item=order.item(),active=stock.active(),skin=stock.skin();
            var itemData=catalog.items.get(item);
            var plane=catalog.aircraft.get(item);
            boolean preset=order.action().equals("save")||order.action().equals("apply");
            if(preset&&!List.of("fire","armor","agility","missile","budget").contains(item)) throw new Rejected("invalid_item");
            if(!preset&&itemData==null&&plane==null&&!item.equals("default")) throw new Rejected("invalid_item");
            var fitted=new ArrayList<>(stock.fitted());
            int coins=player.coins,diamonds=player.diamonds,parts=player.parts;
            int count=order.quantity();
            switch(order.action()){
                case "buy" -> {
                    if(plane!=null){
                        if(stock.aircraft().containsKey(item)||count!=1) throw new Rejected("already_owned");
                        spend(player,plane,1);stock.aircraft().put(item,1);
                    }else if(itemData!=null){
                        if(itemData.path("skin").asBoolean()&&(stock.items().containsKey(item)||count!=1)) throw new Rejected("already_owned");
                        int amount=count*itemData.path("pack").asInt(1);
                        if(stock.items().getOrDefault(item,0)+amount>9999) throw new Rejected("storage_full");
                        spend(player,itemData,count);give(stock.items(),item,amount);
                    }else throw new Rejected("invalid_item");
                }
                case "choose" -> {
                    if(!stock.aircraft().containsKey(item)) throw new Rejected("insufficient_items");
                    active=item;
                    int slots=plane.required("slots").asInt();
                    if(fitted.size()>slots) fitted.subList(slots,fitted.size()).clear();
                }
                case "skin" -> {
                    if(!item.equals("default")&&(itemData==null||!itemData.path("skin").asBoolean()||!stock.items().containsKey(item))) {
                        throw new Rejected("insufficient_items");
                    }
                    skin=item;
                }
                case "toggle" -> {
                    if(itemData==null||!itemData.has("mods")||!stock.items().containsKey(item)) throw new Rejected("insufficient_items");
                    if(!fitted.remove(item)){
                        if(fitted.size()>=catalog.aircraft.path(active).path("slots").asInt()) throw new Rejected("no_slots");
                        fitted.add(item);
                    }
                }
                case "save" -> stock.presets().put(item,List.copyOf(fitted));
                case "apply" -> {
                    var plan=stock.presets().get(item);
                    if(plan==null||plan.stream().anyMatch(id2->!stock.items().containsKey(id2))) throw new Rejected("insufficient_items");
                    if(plan.size()>catalog.aircraft.path(active).path("slots").asInt()) throw new Rejected("no_slots");
                    fitted.clear();fitted.addAll(plan);
                }
                case "protect" -> {
                    if(itemData==null||!itemData.has("mods")||!stock.items().containsKey(item)) throw new Rejected("invalid_item");
                    if(!stock.locked().remove(item)) stock.locked().add(item);
                }
                case "recycle" -> {
                    if(itemData==null||!itemData.has("mods")) throw new Rejected("invalid_item");
                    takeUnequipped(stock,item,count);
                    player.parts+=itemData.required("tier").asInt()*count;
                }
                case "upgrade" -> {
                    int level=stock.aircraft().getOrDefault(item,0);
                    if(level<1||level>=5) throw new Rejected("upgrade_unavailable");
                    int base=catalog.economy.path("upgradeBase").asInt()*level;
                    int fee=base-Math.min(base/4,stock.experience().getOrDefault(item,0)/5);
                    if(player.coins<fee) throw new Rejected("insufficient_coins");
                    if(player.parts<level*2) throw new Rejected("insufficient_parts");
                    player.coins-=fee;player.parts-=level*2;stock.aircraft().put(item,level+1);
                }
                case "sell" -> {
                    if(itemData==null||!itemData.has("mods")) throw new Rejected("invalid_item");
                    takeUnequipped(stock,item,count);
                    player.coins+=(int)Math.floor(itemData.path("price").asInt()*catalog.economy.path("sellRate").asDouble())*count;
                }
                case "craft" -> {
                    if(itemData==null||!itemData.path("recipe").isArray()) throw new Rejected("invalid_item");
                    int fee=catalog.economy.path("craftFee").asInt()*count,materials=catalog.economy.path("craftParts").asInt()*count;
                    if(player.coins<fee) throw new Rejected("insufficient_coins");
                    if(player.parts<materials) throw new Rejected("insufficient_parts");
                    if(stock.items().getOrDefault(item,0)+count>9999) throw new Rejected("storage_full");
                    for(var component:itemData.get("recipe")) takeUnequipped(stock,component.asText(),count);
                    player.coins-=fee;player.parts-=materials;give(stock.items(),item,count);
                }
                default -> throw new Rejected("invalid_item");
            }
            save(player,stock.equipped(active,skin,fitted));
            var receipt=new EconomyReceipt();
            receipt.id=key;receipt.playerId=id;receipt.command=fingerprint;receipt.coinDelta=player.coins-coins;
            receipt.diamondDelta=player.diamonds-diamonds;receipt.partDelta=player.parts-parts;receipt.createdAt=Instant.now();
            receipts.save(receipt);
            var updates=new java.util.HashMap<String,Integer>();
            updates.put("planes",stock.aircraft().size());
            updates.put("level",stock.aircraft().values().stream().mapToInt(Integer::intValue).max().orElse(1));
            if(order.action().equals("craft")) updates.put("crafts",count);
            if(itemData!=null&&order.action().equals("buy")&&itemData.path("skin").asBoolean()) updates.put("skins",1);
            if(itemData!=null&&itemData.has("mods")&&itemData.path("tier").asInt()==4&&
                    (order.action().equals("buy")||order.action().equals("craft"))) updates.put("legend",1);
            var tags=new java.util.HashMap<String,Integer>();
            for(String mod:fitted) tags.merge(catalog.items.get(mod).path("tag").asText(),1,Integer::sum);
            updates.put("set",tags.values().stream().mapToInt(Integer::intValue).max().orElse(0));
            goals.event(id,updates);
            return snapshot(player);
        }

        private static void takeUnequipped(Hangar stock,String item,int count){
            if(stock.locked().contains(item)) throw new Rejected("item_locked");
            if(stock.fitted().contains(item)&&stock.items().getOrDefault(item,0)<=count) throw new Rejected("item_equipped");
            take(stock.items(),item,count);
        }
    }
}

@Entity
class EconomyReceipt {
    @Id @Column(length=73) String id;
    @Column(nullable=false,length=36) String playerId;
    @Column(nullable=false,length=160) String command;
    int coinDelta;
    int diamondDelta;
    int partDelta;
    Instant createdAt;
}

interface EconomyReceipts extends JpaRepository<EconomyReceipt,String> { }
