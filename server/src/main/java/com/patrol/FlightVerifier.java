package com.patrol;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class FlightVerifier {
    record Flight(int level,int seed,boolean insured,String build,InventoryApi.Loadout loadout,List<List<Integer>> trace) { }
    record Rescue(boolean extracted,int capacity,Map<String,Integer> cargo,int ammo,int missiles,int repairs,int crafts) { }
    record Result(boolean valid,int stars,int kills,int frames,int damage,int taken,int shots,Map<String,Integer> metrics,Rescue survival) { }
    private final Path root;
    private final ObjectMapper json;
    private final ClientPage client;
    private final InventoryApi.Inventory inventory;
    private final Semaphore available = new Semaphore(2);

    FlightVerifier(@Value("${patrol.replay.root:..}") String root, ObjectMapper json, ClientPage client,InventoryApi.Inventory inventory) {
        this.root=Path.of(root).toAbsolutePath().normalize();this.json=json;this.client=client;this.inventory=inventory;
    }

    Result verify(CampaignAttempt attempt,List<List<Integer>> trace) {
        if(!client.build().equals(attempt.buildHash)) throw new CampaignApi.Rejected(org.springframework.http.HttpStatus.CONFLICT,"build_changed");
        if(!available.tryAcquire()) throw new ReplayBusy();
        Process process=null;
        try {
            process=new ProcessBuilder(System.getenv().getOrDefault("PATROL_NODE","node"),root.resolve("scripts/verify-flight.cjs").toString())
                    .directory(root.toFile()).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            try(var stdin=process.getOutputStream()) {
                json.writeValue(stdin,new Flight(attempt.levelNumber,attempt.seed,attempt.insured,client.build(),inventory.decode(attempt.loadout),trace));
            }
            if(!process.waitFor(30,TimeUnit.SECONDS)||process.exitValue()!=0) throw new ReplayBusy();
            try(var stdout=process.getInputStream()) {
                return json.readValue(stdout.readNBytes(8192),Result.class);
            }
        } catch(IOException error) { throw new ReplayBusy(); }
        catch(InterruptedException error) { Thread.currentThread().interrupt();throw new ReplayBusy(); }
        finally {
            if(process!=null&&process.isAlive()){
                process.descendants().forEach(ProcessHandle::destroyForcibly);
                process.destroyForcibly();
            }
            available.release();
        }
    }

    static final class ReplayBusy extends RuntimeException { }
}
