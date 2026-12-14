package com.patrol;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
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
    record Order(String requestId,String action,String item,int quantity,String currency,String aircraft) {
        Order(String requestId,String action,String item,int quantity){this(requestId,action,item,quantity,null,null);}
    }
    record BatchLine(String item,int quantity,int owned) { }
    record BatchSale(String requestId,List<BatchLine> items,Long expectedCoins) { }
    record BatchResult(Stock inventory,int coinsAwarded,int soldCount) { }
    static final int MAX_BATCH_LINES=64, MAX_BATCH_BODY=16*1024, MAX_BATCH_QUANTITY=10000;
    record Offer(String id,int coins,int diamonds,boolean purchased) { }
    record Price(int coins,int parts) { }
    record OfferTerms(String id,int coins,int diamonds) { }
    record Daily(LocalDate day,List<OfferTerms> slots) { }
    record Hangar(Map<String,Integer> aircraft,Map<String,Integer> items,String active,String skin,List<String> fitted,
                  Map<String,List<String>> presets,List<String> locked,Map<String,Integer> experience,
                  Map<String,Integer> gearLevels,Map<String,List<String>> cosmetics,Map<String,String> liveries) {
        Hangar {
            if(presets==null) presets=new java.util.HashMap<>();
            if(locked==null) locked=new ArrayList<>();
            if(experience==null) experience=new HashMap<>();
            if(gearLevels==null) gearLevels=new HashMap<>();
            if(cosmetics==null) cosmetics=new HashMap<>();
            if(liveries==null) liveries=new HashMap<>();
        }
        Hangar equipped(String plane,String livery,List<String> gear){
            return new Hangar(aircraft,items,plane,livery,gear,presets,locked,experience,gearLevels,cosmetics,liveries);
        }
    }
    record Loadout(String aircraft,int level,String skin,List<String> fitted,int ammo,int missiles,int repairs,Map<String,Integer> gearLevels) {
        Loadout(String aircraft,int level,String skin,List<String> fitted,int ammo,int missiles,int repairs){
            this(aircraft,level,skin,fitted,ammo,missiles,repairs,Map.of());
        }
        Loadout { if(gearLevels==null) gearLevels=Map.of(); }
    }
    record Stock(Hangar hangar,int coins,int diamonds,int parts,List<Offer> offers,Instant resetAt,
                 Map<String,Price> upgradeCosts,Map<String,Integer> cosmeticPrices) { }
    private final Inventory inventory;
    private final ObjectMapper json;

    InventoryApi(Inventory inventory,ObjectMapper json){this.inventory=inventory;this.json=json;}

    @GetMapping Stock stock(@AuthenticationPrincipal PatrolSecurity.Pilot pilot){return inventory.stock(pilot.id);}

    @PostMapping Stock order(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,@RequestBody Order input){
        if(input.action()==null||!input.action().matches("buy|sell|craft|toggle|choose|upgrade|skin|unlockskin|save|apply|protect|recycle")||input.item()==null||
                !input.item().matches("[a-z]{3,24}")||input.quantity()<1||input.quantity()>20||
                (input.currency()!=null&&!input.currency().matches("coins|diamonds"))||
                (input.aircraft()!=null&&!input.aircraft().matches("[a-z]{3,24}"))) throw new Rejected("invalid_item");
        try{if(!UUID.fromString(input.requestId()).toString().equals(input.requestId())) throw new IllegalArgumentException();}
        catch(IllegalArgumentException|NullPointerException error){throw new Rejected("invalid_order");}
        return inventory.order(pilot.id,input);
    }

    @PostMapping(value="/batch-sell",consumes="application/json")
    ResponseEntity<?> batchSell(@AuthenticationPrincipal PatrolSecurity.Pilot pilot,HttpServletRequest request){
        var sale=readBatch(request);
        try{return ResponseEntity.ok(inventory.batchSell(pilot.id,sale));}
        catch(Rejected error){
            if(!"batch_stale".equals(error.getMessage()))throw error;
            // batchSell has already rolled back (the transaction is on the service).
            return ResponseEntity.status(HttpStatus.CONFLICT).body(
                Map.of("code","batch_stale","inventory",inventory.stock(pilot.id)));
        }
    }

    private BatchSale readBatch(HttpServletRequest request){
        try {
            var bytes=request.getInputStream().readNBytes(MAX_BATCH_BODY+1);
            if(bytes.length>MAX_BATCH_BODY)throw new Rejected("invalid_order");
            JsonNode root=json.readerFor(JsonNode.class).with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .with(JsonParser.Feature.STRICT_DUPLICATE_DETECTION).readValue(bytes);
            if(root==null||!root.isObject()||!root.path("requestId").isTextual()||
                !root.path("expectedCoins").isIntegralNumber()||!root.path("expectedCoins").canConvertToLong()||
                !root.path("items").isArray()||root.path("items").size()>MAX_BATCH_LINES)throw new Rejected("invalid_order");
            var lines=new ArrayList<BatchLine>();
            for(var line:root.path("items")){
                var quantity=line.path("quantity");var owned=line.path("owned");
                if(!line.isObject()||!line.path("item").isTextual()||
                    !quantity.isIntegralNumber()||!quantity.canConvertToInt()||
                    !owned.isIntegralNumber()||!owned.canConvertToInt())throw new Rejected("invalid_order");
                lines.add(new BatchLine(line.path("item").textValue(),quantity.intValue(),owned.intValue()));
            }
            return new BatchSale(root.path("requestId").textValue(),lines,root.path("expectedCoins").longValue());
        }catch(IOException error){throw new Rejected("invalid_order");}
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
                var stock=player.hangar.equals("{}")?json.treeToValue(catalog.starting,Hangar.class):json.readValue(player.hangar,Hangar.class);
                stock.liveries().putIfAbsent(stock.active(),stock.skin());
                return stock;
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
                    .filter(item->stock.items().getOrDefault(item,0)>0).toList(),-1,-1,0,stock.gearLevels());
        }

        Loadout decode(String source){
            try{return source.equals("{}")?new Loadout("sparrow",1,"default",List.of(),-1,-1,0):json.readValue(source,Loadout.class);}
            catch(JsonProcessingException error){throw new IllegalStateException("Flight loadout is invalid",error);}
        }

        @Transactional
        public Stock stock(String player){
            var p=players.findForUpdate(player).orElseThrow();
            var h=hangar(p);
            return snapshot(p,h,daily(p,h,Instant.now()));
        }

        Daily daily(PlayerAccount player,Hangar stock,Instant instant){
            LocalDate day=instant.atZone(ZoneOffset.UTC).toLocalDate();
            if(!player.dailyShop.equals("{}")){
                try{
                    var d=json.readValue(player.dailyShop,Daily.class);
                    if(d.day().equals(day))return d;
                }catch(JsonProcessingException e){throw new IllegalStateException("Daily shop is invalid",e);}
            }
            var ids=new ArrayList<String>();
            catalog.aircraft.fieldNames().forEachRemaining(id->{
                if(!stock.aircraft().containsKey(id)&&catalog.aircraft.get(id).path("price").asInt()>0)ids.add(id);
            });
            Collections.sort(ids);
            Collections.shuffle(ids,new Random(UUID.nameUUIDFromBytes((player.id+":"+day)
                    .getBytes(java.nio.charset.StandardCharsets.UTF_8)).getMostSignificantBits()));
            var out=new Daily(day,ids.stream().limit(3).map(id->{
                var plane=catalog.aircraft.get(id);
                return new OfferTerms(id,plane.path("price").asInt(),diamondPrice(plane));
            }).toList());
            player.dailyShop=encode(out);
            return out;
        }
        private static int diamondPrice(JsonNode plane){
            return plane.path("diamondPrice").asInt(Math.max(10,(plane.path("price").asInt()+149)/150));
        }
        private static int cosmeticPrice(JsonNode item){
            return item.path("currency").asText().equals("diamonds")?item.path("price").asInt():Math.max(5,(item.path("price").asInt()+99)/100);
        }
        private Price upgradeCost(Hangar stock,String item){
            int level=stock.aircraft().getOrDefault(item,0);
            if(level>0){
                if(level>=8)return null;
                int base=460*level;
                return new Price(base-Math.min(base/4,stock.experience().getOrDefault(item,0)/5),level*2);
            }
            var gear=catalog.items.get(item);
            if(gear==null||!gear.has("mods")||stock.items().getOrDefault(item,0)<1)return null;
            level=stock.gearLevels().getOrDefault(item,1);
            return level>=10?null:new Price(160+80*level+40*gear.path("tier").asInt(),0);
        }
        private Stock snapshot(PlayerAccount player,Hangar stock,Daily daily){
            var offers=daily.slots().stream().filter(o->catalog.aircraft.has(o.id()))
                .map(o->new Offer(o.id(),o.coins(),o.diamonds(),stock.aircraft().containsKey(o.id()))).toList();
            var costs=new HashMap<String,Price>();
            java.util.stream.Stream.concat(stock.aircraft().keySet().stream(),stock.items().keySet().stream())
                .forEach(id->{var price=upgradeCost(stock,id);if(price!=null)costs.put(id,price);});
            var paint=new HashMap<String,Integer>();
            catalog.items.properties().forEach(e->{if(e.getValue().path("skin").asBoolean())paint.put(e.getKey(),cosmeticPrice(e.getValue()));});
            return new Stock(stock,player.coins,player.diamonds,player.parts,offers,
                daily.day().plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant(),costs,paint);
        }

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
            if(quantity<=0)return;
            int owned=inventory.getOrDefault(item,0);
            // Unwinding an older saved reservation can exceed the ordinary acquisition limit.
            // Never truncate already owned items when applying a subsequent capped grant.
            if(owned<9999)inventory.put(item,(int)Math.min(9999L,owned+(long)quantity));
        }

        @Transactional
        public Stock order(String id,Order order){
            var player=players.findForUpdate(id).orElseThrow();
            String key=id+':'+order.requestId(), fingerprint=order.action()+':'+order.item()+':'+order.quantity();
            if(order.currency()!=null||order.aircraft()!=null)fingerprint+=":"+order.currency()+":"+order.aircraft();
            var stock=hangar(player);
            var market=daily(player,stock,Instant.now());
            var previous=receipts.findById(key).orElse(null);
            if(previous!=null){
                if(!previous.command.equals(fingerprint)) throw new Rejected("invalid_order");
                return snapshot(player,stock,market);
            }
            String item=order.item(),active=stock.active(),skin=stock.skin();
            var itemData=catalog.items.get(item);
            var plane=catalog.aircraft.get(item);
            if(order.currency()!=null&&(!order.action().equals("buy")||plane==null))throw new Rejected("invalid_order");
            if(order.aircraft()!=null&&!List.of("skin","unlockskin").contains(order.action()))throw new Rejected("invalid_order");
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
                        var offer=market.slots().stream().filter(o->o.id().equals(item)).findFirst()
                            .orElseThrow(()->new Rejected("offer_unavailable"));
                        if("diamonds".equals(order.currency())){
                            int fee=offer.diamonds();
                            if(player.diamonds<fee)throw new Rejected("insufficient_diamonds");
                            player.diamonds-=fee;
                        }else{
                            int fee=offer.coins();
                            if(player.coins<fee)throw new Rejected("insufficient_coins");
                            player.coins-=fee;
                        }
                        stock.aircraft().put(item,1);
                    }else if(itemData!=null){
                        if(itemData.path("skin").asBoolean())throw new Rejected("invalid_item");
                        int amount=count*itemData.path("pack").asInt(1);
                        if(stock.items().getOrDefault(item,0)+amount>9999) throw new Rejected("storage_full");
                        spend(player,itemData,count);give(stock.items(),item,amount);
                    }else throw new Rejected("invalid_item");
                }
                case "choose" -> {
                    if(!stock.aircraft().containsKey(item)) throw new Rejected("insufficient_items");
                    active=item;
                    skin=stock.liveries().getOrDefault(active,"default");
                    int slots=plane.required("slots").asInt();
                    if(fitted.size()>slots) fitted.subList(slots,fitted.size()).clear();
                }
                case "skin","unlockskin" -> {
                    var target=order.aircraft()==null?active:order.aircraft();
                    if(count!=1||!stock.aircraft().containsKey(target))throw new Rejected("invalid_item");
                    boolean owned=stock.items().containsKey(item)||stock.cosmetics().getOrDefault(target,List.of()).contains(item);
                    if(order.action().equals("unlockskin")){
                        if(itemData==null||!itemData.path("skin").asBoolean())throw new Rejected("invalid_item");
                        if(owned)throw new Rejected("already_owned");
                        int fee=cosmeticPrice(itemData);
                        if(player.diamonds<fee)throw new Rejected("insufficient_diamonds");
                        player.diamonds-=fee;
                        stock.cosmetics().computeIfAbsent(target,k->new ArrayList<>()).add(item);
                    }else{
                        if(!item.equals("default")&&(itemData==null||!itemData.path("skin").asBoolean()||!owned)){
                            throw new Rejected("insufficient_items");
                        }
                        stock.liveries().put(target,item);
                        if(target.equals(active))skin=item;
                    }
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
                    if(count!=1)throw new Rejected("invalid_order");
                    var price=upgradeCost(stock,item);
                    if(price==null)throw new Rejected("upgrade_unavailable");
                    if(player.coins<price.coins())throw new Rejected("insufficient_coins");
                    if(player.parts<price.parts())throw new Rejected("insufficient_parts");
                    player.coins-=price.coins();player.parts-=price.parts();
                    if(plane!=null)stock.aircraft().compute(item,(k,v)->v+1);
                    else stock.gearLevels().compute(item,(k,v)->v==null?2:v+1);
                }
                case "sell" -> {
                    if(itemData==null||!itemData.has("mods")) throw new Rejected("invalid_item");
                    takeUnequipped(stock,item,count);
                    player.coins=checkedCredit(player,unitSale(itemData)*count);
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
            stock.liveries().put(active,skin);
            var updated=stock.equipped(active,skin,fitted);
            save(player,updated);
            var receipt=new EconomyReceipt();
            receipt.id=key;receipt.playerId=id;receipt.command=fingerprint;receipt.coinDelta=player.coins-coins;
            receipt.diamondDelta=player.diamonds-diamonds;receipt.partDelta=player.parts-parts;receipt.createdAt=Instant.now();
            receipts.save(receipt);
            var updates=new java.util.HashMap<String,Integer>();
            updates.put("planes",stock.aircraft().size());
            updates.put("level",stock.aircraft().values().stream().mapToInt(Integer::intValue).max().orElse(1));
            if(order.action().equals("craft")) updates.put("crafts",count);
            if(itemData!=null&&order.action().equals("unlockskin")&&itemData.path("skin").asBoolean()) updates.put("skins",1);
            if(itemData!=null&&itemData.has("mods")&&itemData.path("tier").asInt()==4&&
                    (order.action().equals("buy")||order.action().equals("craft"))) updates.put("legend",1);
            var tags=new java.util.HashMap<String,Integer>();
            for(String mod:fitted) tags.merge(catalog.items.get(mod).path("tag").asText(),1,Integer::sum);
            updates.put("set",tags.values().stream().mapToInt(Integer::intValue).max().orElse(0));
            goals.event(id,updates);
            return snapshot(player,updated,market);
        }

        private long unitSale(JsonNode gear){
            return (long)Math.floor(gear.path("price").asInt()*catalog.economy.path("sellRate").asDouble());
        }

        private static int checkedCredit(PlayerAccount player,long change){
            if(change<0||change>(long)Integer.MAX_VALUE-player.coins)throw new Rejected("storage_full");
            return (int)(player.coins+change);
        }

        private static List<BatchLine> checkedLines(BatchSale sale){
            if(sale==null||sale.items()==null||sale.items().isEmpty()||sale.items().size()>MAX_BATCH_LINES||
                sale.expectedCoins()==null||sale.expectedCoins()<0)throw new Rejected("invalid_order");
            try{if(!UUID.fromString(sale.requestId()).toString().equals(sale.requestId()))throw new IllegalArgumentException();}
            catch(IllegalArgumentException|NullPointerException error){throw new Rejected("invalid_order");}
            var ids=new HashSet<String>();
            for(var line:sale.items()){
                if(line==null||line.item()==null||!line.item().matches("[a-z]{3,24}")||!ids.add(line.item())||
                    line.owned()<1||line.owned()>MAX_BATCH_QUANTITY||line.quantity()<1||line.quantity()>line.owned())throw new Rejected("invalid_order");
            }
            return sale.items().stream().sorted(Comparator.comparing(BatchLine::item)).toList();
        }

        private static String batchFingerprint(long expected,List<BatchLine> lines){
            var canonical=new StringBuilder().append(expected);
            for(var line:lines)canonical.append(':').append(line.item()).append(':').append(line.quantity()).append(':').append(line.owned());
            try {
                return "batch-sell:"+HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(canonical.toString().getBytes(StandardCharsets.UTF_8)));
            }catch(NoSuchAlgorithmException impossible){throw new IllegalStateException(impossible);}
        }

        @Transactional
        public BatchResult batchSell(String id,BatchSale sale){
            var lines=checkedLines(sale);
            String fingerprint=batchFingerprint(sale.expectedCoins(),lines);
            int soldCount=lines.stream().mapToInt(BatchLine::quantity).sum();
            var player=players.findForUpdate(id).orElseThrow();
            String key=id+':'+sale.requestId();
            var previous=receipts.findById(key).orElse(null);
            var stock=hangar(player);
            var now=Instant.now();
            if(previous!=null){
                if(!previous.command.equals(fingerprint))throw new Rejected("invalid_order");
                // soldCount is derived from the exact fingerprint-matched prior request.
                return new BatchResult(snapshot(player,stock,daily(player,stock,now)),previous.coinDelta,soldCount);
            }
            long award=0;
            for(var line:lines){
                String item=line.item();
                var gear=catalog.items.get(item);
                if(gear==null||!gear.has("mods"))throw new Rejected("invalid_item");
                if(stock.locked().contains(item))throw new Rejected("item_locked");
                // Bulk sale is deliberately stricter than single sale: even spare
                // copies of an equipped gear ID do not belong in a batch.
                if(stock.fitted().contains(item))throw new Rejected("item_equipped");
                if(stock.items().getOrDefault(item,0)!=line.owned())throw new Rejected("batch_stale");
                award+=unitSale(gear)*line.quantity();
            }
            if(award!=sale.expectedCoins())throw new Rejected("batch_stale");
            int wallet=checkedCredit(player,award);
            for(var line:lines) take(stock.items(),line.item(),line.quantity());
            player.coins=wallet;
            save(player,stock);
            var receipt=new EconomyReceipt();
            receipt.id=key;receipt.playerId=id;receipt.command=fingerprint;
            receipt.coinDelta=(int)award;receipt.createdAt=now;
            receipts.save(receipt);
            return new BatchResult(snapshot(player,stock,daily(player,stock,now)),receipt.coinDelta,soldCount);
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
