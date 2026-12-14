package com.patrol;

import static org.assertj.core.api.Assertions.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:retirement41;DB_CLOSE_DELAY=-1")
class SurvivalBuildRetirementTest {
    @Autowired PlayerRepository players;
    @Autowired CampaignAttempts attempts;
    @Autowired InventoryApi.Inventory inventory;
    @Autowired PatrolCatalog catalog;
    @Autowired PilotLogs logs;
    @Autowired SurvivalApi.Expeditions sorties;

    private PlayerAccount pilot(){
        var p=new PlayerAccount("p"+UUID.randomUUID().toString().substring(0,8),"unused",catalog);
        var stock=inventory.hangar(p);
        inventory.save(p,stock.equipped(stock.active(),stock.skin(),List.of("alloy")));
        p.pilotXp=1600;
        p=players.saveAndFlush(p);
        var history=new PilotLog();
        history.id=p.id+":all";history.playerId=p.id;history.metrics="{\"exits\":4,\"current\":4,\"streak\":4}";
        logs.saveAndFlush(history);
        return p;
    }

    private void old(SurvivalApi.Ticket ticket,boolean expired){
        var a=attempts.findById(ticket.id()).orElseThrow();
        a.buildHash="a".repeat(64);
        if(expired) a.createdAt=Instant.now().minus(2,ChronoUnit.HOURS);
        attempts.saveAndFlush(a);
    }

    @Test void statusRetiresExpiredOlderPaidTicketExactlyOnceEvenIfReplenished(){
        var p=pilot();
        var ticket=sorties.start(p.id,new SurvivalApi.Preparation(false,140,6,2));
        var reserved=players.findById(p.id).orElseThrow();
        var stock=inventory.hangar(reserved);
        assertThat(stock.items().get("cannon")).isEqualTo(280);
        assertThat(stock.items().getOrDefault("alloy",0)).isZero();
        stock.items().put("cannon",9999);stock.items().put("alloy",9999);
        inventory.save(reserved,stock);players.saveAndFlush(reserved);
        old(ticket,true);
        var status=sorties.status(p.id);
        assertThat(status.active()).isNull();
        assertThat(status.recent()).hasSize(1);
        var settled=status.recent().get(0);
        assertThat(settled.coins()+settled.diamonds()+settled.xp()).isZero();
        assertThat(settled.cargo()).isEmpty();
        var after=inventory.stock(p.id);
        assertThat(after.hangar().items()).containsEntry("cannon",10139).containsEntry("missile",12)
                .containsEntry("repairkit",2).containsEntry("alloy",10000);
        assertThat(after.hangar().fitted()).containsExactly("alloy");
        assertThat(after.coins()).isEqualTo(p.coins);
        assertThat(after.diamonds()).isEqualTo(p.diamonds);
        assertThat(after.parts()).isEqualTo(p.parts);
        assertThat(players.findById(p.id).orElseThrow().pilotXp).isEqualTo(p.pilotXp);
        assertThat(logs.findById(p.id+":all").orElseThrow().metrics).isEqualTo("{\"exits\":4,\"current\":4,\"streak\":4}");
        sorties.status(p.id);
        assertThat(sorties.abandon(p.id,ticket.id())).isEqualTo(settled);
        assertThat(inventory.stock(p.id).hangar().items()).isEqualTo(after.hangar().items());
    }

    @Test void directAbandonAndNewStartRetireOnlyOlderTickets(){
        var p=pilot();
        var paid=sorties.start(p.id,new SurvivalApi.Preparation(false,30,1,1));
        old(paid,false);
        assertThat(sorties.abandon(p.id,paid.id()).cargo()).isEmpty();
        assertThat(inventory.stock(p.id).hangar().items()).containsEntry("cannon",420).containsEntry("alloy",1);
        var insured=sorties.start(p.id,new SurvivalApi.Preparation(true,0,0,0));
        old(insured,false);
        var now=sorties.start(p.id,new SurvivalApi.Preparation(true,0,0,0));
        assertThat(now.id()).isNotEqualTo(insured.id());
        assertThat(sorties.status(p.id).active()).isEqualTo(now);
        assertThat(inventory.stock(p.id).hangar().items()).containsEntry("cannon",420).containsEntry("alloy",1);
        assertThat(logs.findById(p.id+":all").orElseThrow().metrics).contains("\"current\":4");
        sorties.abandon(p.id,now.id());
        assertThat(logs.findById(p.id+":all").orElseThrow().metrics).contains("\"current\":0");
    }
    @Test void verifiedSettlementUsesNewCurveAndPreservesEarnedLootOnReplay(){
        var p=pilot();
        var issued=sorties.start(p.id,new SurvivalApi.Preparation(true,0,0,0));
        var cargo=Map.of("parts",2,"alloy",2);
        var proof=new FlightVerifier.Result(true,1,14,12000,0,0,0,Map.of(),
                new FlightVerifier.Rescue(true,10,cargo,0,0,0,0));
        var settle=sorties.finish(p.id,issued.id(),proof);
        assertThat(settle.coins()).isEqualTo(539);
        assertThat(settle.diamonds()).isEqualTo(1);
        assertThat(settle.xp()).isEqualTo(268);
        assertThat(settle.cargo()).isEqualTo(cargo);
        assertThat(sorties.finish(p.id,issued.id(),proof)).isEqualTo(settle);
        var stock=inventory.stock(p.id);
        assertThat(stock.hangar().items()).containsEntry("alloy",3);
        assertThat(stock.parts()).isEqualTo(p.parts+2);
        assertThat(stock.coins()).isEqualTo(p.coins+539);
        assertThat(stock.diamonds()).isEqualTo(p.diamonds+1);
        assertThat(players.findById(p.id).orElseThrow().pilotXp).isEqualTo(p.pilotXp+268);
    }

    @Test void paidExtractionReturnsIssuedStockAbovePurchaseCapBeforeCreditingLoot(){
        var p=pilot();
        var oldTicket=sorties.start(p.id,new SurvivalApi.Preparation(false,140,6,2));
        var account=players.findById(p.id).orElseThrow();
        var replenished=inventory.hangar(account);
        replenished.items().put("cannon",9999);
        replenished.items().put("alloy",9999);
        inventory.save(account,replenished);players.saveAndFlush(account);
        old(oldTicket,true);
        assertThat(sorties.status(p.id).active()).isNull();
        var ticket=sorties.start(p.id,new SurvivalApi.Preparation(false,140,6,2));
        assertThat(inventory.stock(p.id).hangar().items()).containsEntry("cannon",9999)
                .containsEntry("alloy",9999).containsEntry("missile",6);
        var proof=new FlightVerifier.Result(true,1,4,12000,0,0,0,Map.of(),
                new FlightVerifier.Rescue(true,10,Map.of("alloy",2),140,5,2,0));
        var result=sorties.finish(p.id,ticket.id(),proof);
        var restored=inventory.stock(p.id).hangar().items();
        assertThat(restored).containsEntry("cannon",10139).containsEntry("alloy",10000)
                .containsEntry("missile",11).containsEntry("repairkit",2);
        assertThat(sorties.finish(p.id,ticket.id(),proof)).isEqualTo(result);
        assertThat(inventory.stock(p.id).hangar().items()).isEqualTo(restored);
    }
}
