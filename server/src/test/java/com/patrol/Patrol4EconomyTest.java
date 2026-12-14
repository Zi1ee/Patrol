package com.patrol;

import static org.assertj.core.api.Assertions.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:economy;DB_CLOSE_DELAY=-1")
class Patrol4EconomyTest {
    @Autowired PlayerRepository players;
    @Autowired PatrolCatalog catalog;
    @Autowired InventoryApi.Inventory inventory;
    @Autowired PilotMailbox.Box mail;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper json;

    private PlayerAccount pilot() {
        var p=new PlayerAccount("p"+UUID.randomUUID().toString().substring(0,8),"unused",catalog);
        p.coins=100000;p.diamonds=10000;p.parts=1000;p.pilotXp=1500;
        return players.saveAndFlush(p);
    }
    private InventoryApi.Order command(String action,String id,String currency,String plane) {
        return new InventoryApi.Order(UUID.randomUUID().toString(),action,id,1,currency,plane);
    }
    @Test void offeredAircraftOnlyAndConcurrentPurchaseAreAuthoritative() throws Exception {
        var p=pilot();var first=inventory.stock(p.id);
        assertThat(first.offers()).hasSize(3).noneMatch(o->first.hangar().aircraft().containsKey(o.id()));
        var chosen=first.offers().get(0);
        var unavailable=new ArrayList<String>();catalog.aircraft.fieldNames().forEachRemaining(unavailable::add);
        unavailable.removeAll(first.hangar().aircraft().keySet());
        unavailable.removeAll(first.offers().stream().map(InventoryApi.Offer::id).toList());
        assertThatThrownBy(()->inventory.order(p.id,command("buy",unavailable.get(0),"coins",null))).hasMessage("offer_unavailable");
        var pool=Executors.newFixedThreadPool(2);
        try {
            var order=command("buy",chosen.id(),"diamonds",null);
            var one=pool.submit(()->inventory.order(p.id,order));
            var two=pool.submit(()->inventory.order(p.id,command("buy",chosen.id(),"diamonds",null)));
            int wins=0;
            for(var f:List.of(one,two)){
                try{f.get(10,TimeUnit.SECONDS);wins++;}
                catch(ExecutionException e){assertThat(e.getCause()).hasMessage("already_owned");}
            }
            assertThat(wins).isEqualTo(1);
            var finalStock=inventory.stock(p.id);
            assertThat(finalStock.hangar().aircraft().get(chosen.id())).isEqualTo(1);
            assertThat(finalStock.diamonds()).isEqualTo(first.diamonds()-chosen.diamonds());
            assertThat(finalStock.offers().stream().map(InventoryApi.Offer::id)).containsExactlyElementsOf(first.offers().stream().map(InventoryApi.Offer::id).toList());
            assertThat(finalStock.offers().get(0).purchased()).isTrue();
        }finally{pool.shutdownNow();}
    }
    @Test void progressAndMessageReadStateAreOneTimeAndPrivate(){
        var a=pilot();var b=pilot();
        // Existing 4.0 saves have this bit set independently of the newer bulletin.
        a.readMail=1L;players.saveAndFlush(a);
        var migrated=mail.view(a.id);
        assertThat(migrated.unread()).isEqualTo(1);
        assertThat(migrated.messages()).extracting(PilotMailbox.Message::id)
                .containsExactly("release-v41","release-v4");
        assertThat(migrated.messages()).extracting(PilotMailbox.Message::read)
                .containsExactly(false,true);
        mail.mark(a.id,"release-v41");mail.mark(a.id,"release-v41");
        assertThat(mail.view(a.id).unread()).isZero();
        assertThat(mail.view(b.id).unread()).isEqualTo(2);
        a=players.findById(a.id).orElseThrow();
        PilotMailbox.award(a,1100);players.saveAndFlush(a);
        assertThat(mail.view(a.id).messages()).extracting(PilotMailbox.Message::id)
                .containsExactly("release-v41","level-6","level-5","release-v4");
        assertThatThrownBy(()->mail.mark(b.id,"level-6")).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    @Test void pricesAndSlotsStayFixedUntilUtcMidnightAndOnlyUnownedQualify(){
        var p=pilot();var stock=inventory.hangar(p);
        var ids=new ArrayList<String>();catalog.aircraft.fieldNames().forEachRemaining(ids::add);
        var last=List.copyOf(ids.subList(ids.size()-2,ids.size()));
        ids.subList(0,ids.size()-2).forEach(id->stock.aircraft().put(id,1));
        var day=Instant.parse("2027-01-08T23:30:00Z");
        var previous=inventory.daily(p,stock,day);
        assertThat(previous.slots().stream().map(InventoryApi.OfferTerms::id)).containsExactlyInAnyOrderElementsOf(last);
        stock.aircraft().put(last.get(0),1);
        assertThat(inventory.daily(p,stock,day.plusSeconds(1799))).isEqualTo(previous);
        assertThat(inventory.daily(p,stock,day.plusSeconds(1800)).slots().stream().map(InventoryApi.OfferTerms::id))
            .containsExactly(last.get(1));
        stock.aircraft().put(last.get(1),1);
        assertThat(inventory.daily(p,stock,day.plusSeconds(88200)).slots()).isEmpty();
    }

    @Test void legacyCosmeticsAndWarehouseMutationsArePersistent(){
        var p=pilot();var h=inventory.hangar(p);
        h.items().put("sand",1);h.aircraft().put("falcon",1);
        var legacy=json.<com.fasterxml.jackson.databind.node.ObjectNode>valueToTree(h.equipped("sparrow","sand",List.of()));
        legacy.remove(List.of("liveries","cosmetics","gearLevels"));
        p.hangar=legacy.toString();
        players.saveAndFlush(p);
        var initial=inventory.stock(p.id);
        assertThat(initial.hangar().liveries()).containsEntry("sparrow","sand");
        var upgrade=command("upgrade","alloy",null,null);
        var after=inventory.order(p.id,upgrade);
        assertThat(after.hangar().gearLevels()).containsEntry("alloy",2);
        assertThat(after.coins()).isEqualTo(initial.coins()-initial.upgradeCosts().get("alloy").coins());
        assertThat(inventory.order(p.id,upgrade).coins()).isEqualTo(after.coins());
        assertThatThrownBy(()->inventory.order(p.id,new InventoryApi.Order(upgrade.requestId(),"sell","alloy",1)))
            .hasMessage("invalid_order");
        var paid=inventory.order(p.id,command("unlockskin","prism",null,"falcon"));
        assertThat(paid.diamonds()).isEqualTo(after.diamonds()-after.cosmeticPrices().get("prism"));
        assertThat(paid.hangar().cosmetics()).containsEntry("falcon",List.of("prism"));
        assertThat(paid.hangar().liveries()).doesNotContainKey("falcon");
        assertThatThrownBy(()->inventory.order(p.id,command("skin","prism",null,"sparrow"))).hasMessage("insufficient_items");
        var painted=inventory.order(p.id,command("skin","prism",null,"falcon"));
        assertThat(painted.diamonds()).isEqualTo(paid.diamonds());
        assertThat(painted.hangar().liveries()).containsEntry("falcon","prism");
        assertThat(painted.hangar().skin()).isEqualTo("sand");
        var active=inventory.order(p.id,command("choose","falcon",null,null));
        assertThat(active.hangar().skin()).isEqualTo("prism");
    }
}
