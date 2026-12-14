package com.patrol;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:batchsale;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class Patrol41BatchSaleTest {
    @Autowired PlayerRepository players;
    @Autowired PatrolCatalog catalog;
    @Autowired InventoryApi.Inventory inventory;
    @Autowired ObjectMapper json;
    @Autowired MockMvc mvc;

    private PlayerAccount pilot(int coins, boolean protect, boolean equip){
        var p=new PlayerAccount("p"+UUID.randomUUID().toString().substring(0,12),"fixture",catalog);
        p.coins=coins;
        var stock=inventory.hangar(p);
        stock.items().put("alloy",3);stock.items().put("firechip",2);
        if(protect)stock.locked().add("firechip");
        if(equip)stock.fitted().add("firechip");
        p.hangar=inventory.encode(stock);
        return players.saveAndFlush(p);
    }
    private int unit(String name){
        return (int)Math.floor(catalog.items.path(name).path("price").asInt()*catalog.economy.path("sellRate").asDouble());
    }
    private InventoryApi.BatchLine line(String id,int qty,int owned){return new InventoryApi.BatchLine(id,qty,owned);}
    private InventoryApi.BatchSale order(long quote,InventoryApi.BatchLine... lines){
        return new InventoryApi.BatchSale(UUID.randomUUID().toString(),List.of(lines),quote);
    }
    private ResultActions send(PlayerAccount pilot,Object body) throws Exception {
        return mvc.perform(post("/api/inventory/batch-sell").with(user(new PatrolSecurity.Pilot(pilot))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)));
    }
    private void reject(PlayerAccount p,InventoryApi.BatchSale input,String reason){
        assertThatThrownBy(()->inventory.batchSell(p.id,input)).hasMessage(reason);
    }

    @Test void quotesPartialStacksAndRetriesCanonicalOrderWithoutSecondCredit() throws Exception {
        var p=pilot(3000,false,false);
        var sale=order(2L*unit("alloy")+unit("firechip"),line("alloy",2,3),line("firechip",1,2));
        send(p,sale).andExpect(status().isOk())
            .andExpect(jsonPath("$.coinsAwarded").value(sale.expectedCoins().intValue()))
            .andExpect(jsonPath("$.soldCount").value(3))
            .andExpect(jsonPath("$.inventory.hangar.items.alloy").value(1))
            .andExpect(jsonPath("$.inventory.hangar.items.firechip").value(1));
        inventory.order(p.id,new InventoryApi.Order(UUID.randomUUID().toString(),"sell","alloy",1));
        var retry=new InventoryApi.BatchSale(sale.requestId(),List.of(sale.items().get(1),sale.items().get(0)),sale.expectedCoins());
        var result=inventory.batchSell(p.id,retry);
        assertThat(result.coinsAwarded()).isEqualTo(sale.expectedCoins().intValue());
        assertThat(result.soldCount()).isEqualTo(3);
        assertThat(result.inventory().coins()).isEqualTo(3000+sale.expectedCoins().intValue()+unit("alloy"));
        assertThat(result.inventory().hangar().items()).doesNotContainKey("alloy");
        reject(p,new InventoryApi.BatchSale(sale.requestId(),sale.items(),sale.expectedCoins()+1),"invalid_order");
        assertThatThrownBy(()->inventory.order(p.id,new InventoryApi.Order(sale.requestId(),"sell","firechip",1))).hasMessage("invalid_order");
        var separatelyOwned=pilot(3000,false,false);
        assertThat(inventory.batchSell(separatelyOwned.id,sale).coinsAwarded()).isEqualTo(result.coinsAwarded());
    }

    @Test void lockAndFittedChecksAreAtomicAndDoNotConsumeRequestId(){
        var p=pilot(3000,true,false);
        var sale=order(unit("alloy")+unit("firechip"),line("alloy",1,3),line("firechip",1,2));
        reject(p,sale,"item_locked");
        assertThat(inventory.stock(p.id).hangar().items()).containsEntry("alloy",3).containsEntry("firechip",2);
        inventory.order(p.id,new InventoryApi.Order(UUID.randomUUID().toString(),"protect","firechip",1));
        inventory.order(p.id,new InventoryApi.Order(UUID.randomUUID().toString(),"toggle","firechip",1));
        reject(p,sale,"item_equipped");
        var still=inventory.stock(p.id);
        assertThat(still.coins()).isEqualTo(3000);
        assertThat(still.hangar().items()).containsEntry("alloy",3).containsEntry("firechip",2);
        inventory.order(p.id,new InventoryApi.Order(UUID.randomUUID().toString(),"toggle","firechip",1));
        assertThat(inventory.batchSell(p.id,sale).soldCount()).isEqualTo(2);
    }

    @Test void staleOwnedStaleQuoteAndWalletOverflowDoNotMutateInventory() throws Exception {
        var p=pilot(Integer.MAX_VALUE-1,false,false);
        reject(p,order(unit("alloy")+unit("firechip"),line("alloy",1,3),line("firechip",1,7)),"batch_stale");
        send(p,order(unit("alloy")+1,line("alloy",1,3))).andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("batch_stale"))
            .andExpect(jsonPath("$.inventory.hangar.items.alloy").value(3))
            .andExpect(jsonPath("$.inventory.coins").value(Integer.MAX_VALUE-1));
        reject(p,order(unit("alloy"),line("alloy",1,3)),"storage_full");
        var stock=inventory.stock(p.id);
        assertThat(stock.coins()).isEqualTo(Integer.MAX_VALUE-1);
        assertThat(stock.hangar().items()).containsEntry("alloy",3).containsEntry("firechip",2);
    }

    @Test void rejectsMalformedDuplicateNonGearOversizedAndAnonymous() throws Exception {
        var p=pilot(3000,false,false);
        reject(p,order(unit("alloy"),line("alloy",1,3),line("alloy",1,3)),"invalid_order");
        reject(p,order(unit("alloy"),line("alloy",2,1)),"invalid_order");
        reject(p,order(unit("alloy"),line("alloy",10001,10001)),"invalid_order");
        reject(p,order(1,line("cannon",1,1)),"invalid_item");
        reject(p,order(0),"invalid_order");
        send(p,Map.of("requestId",UUID.randomUUID().toString(),"items",List.of(line("alloy",1,3))))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("invalid_order"));
        mvc.perform(post("/api/inventory/batch-sell").with(user(new PatrolSecurity.Pilot(p))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(" ".repeat(16385)))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("invalid_order"));
        mvc.perform(post("/api/inventory/batch-sell").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        assertThat(inventory.stock(p.id).coins()).isEqualTo(3000);
    }

    @Test void concurrentBatchesAndSingleSalesShareOneAccountLock() throws Exception {
        for(boolean single:List.of(false,true)){
            var p=pilot(3000,false,false);
            var batch=order(3L*unit("alloy"),line("alloy",3,3));
            var pool=Executors.newFixedThreadPool(2);
            var start=new CountDownLatch(1);
            try{
                var a=pool.submit(()->{start.await();return inventory.batchSell(p.id,batch).soldCount();});
                var b=pool.submit(()->{
                    start.await();
                    if(single){
                        inventory.order(p.id,new InventoryApi.Order(UUID.randomUUID().toString(),"sell","alloy",1));
                        return 1;
                    }
                    return inventory.batchSell(p.id,order(3L*unit("alloy"),line("alloy",3,3))).soldCount();
                });
                start.countDown();
                int sold=0,success=0;
                for(var f:List.of(a,b)){
                    try{sold+=f.get(10,TimeUnit.SECONDS);success++;}
                    catch(ExecutionException e){assertThat(e.getCause().getMessage()).isIn("batch_stale","insufficient_items");}
                }
                assertThat(success).isEqualTo(1);
                var result=inventory.stock(p.id);
                assertThat(result.coins()).isEqualTo(3000+sold*unit("alloy"));
                assertThat(result.hangar().items().getOrDefault("alloy",0)).isEqualTo(3-sold);
            }finally{pool.shutdownNow();}
        }
    }

    @Test void parallelHttpRetryCreditsTheSameUuidJustOnce() throws Exception {
        var p=pilot(3000,false,false);
        var sale=order(2L*unit("alloy"),line("alloy",2,3));
        var start=new CountDownLatch(1);var pool=Executors.newFixedThreadPool(2);
        try {
            Callable<InventoryApi.BatchResult> action=()->{start.await();return inventory.batchSell(p.id,sale);};
            var first=pool.submit(action);var retry=pool.submit(action);
            start.countDown();
            for(var request:List.of(first,retry)){
                var result=request.get(10,TimeUnit.SECONDS);
                assertThat(result.coinsAwarded()).isEqualTo(2*unit("alloy"));
                assertThat(result.soldCount()).isEqualTo(2);
            }
            var stock=inventory.stock(p.id);
            assertThat(stock.coins()).isEqualTo(3000+2*unit("alloy"));
            assertThat(stock.hangar().items()).containsEntry("alloy",1);
        }finally{pool.shutdownNow();}
    }

    @Test void cappedGrantDoesNotEraseRecoveredStockAndBatchCanSellIt(){
        var p=pilot(3000,false,false);
        var h=inventory.hangar(p);
        h.items().put("alloy",10000);
        InventoryApi.Inventory.give(h.items(),"alloy",5);
        assertThat(h.items().get("alloy")).isEqualTo(10000);
        p.hangar=inventory.encode(h);players.saveAndFlush(p);
        var result=inventory.batchSell(p.id,order(10000L*unit("alloy"),line("alloy",10000,10000)));
        assertThat(result.soldCount()).isEqualTo(10000);
        assertThat(result.inventory().hangar().items()).doesNotContainKey("alloy");
    }
}
