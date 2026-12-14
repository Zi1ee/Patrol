package com.patrol;

import java.time.Instant;
import java.util.UUID;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Version;

@Entity
class PlayerAccount {
    @Id @Column(length = 36)
    String id;

    @Column(nullable = false, length = 24, unique = true)
    String username;

    @Column(nullable = false, length = 100)
    String passwordHash;

    @Column(nullable = false)
    Instant createdAt;

    int authRevision;

    @Column(nullable = false, length = 20)
    String avatar;

    long pilotXp;
    long levelMail;
    long readMail;
    @Column(nullable = false, length = 2048)
    String dailyShop = "{}";
    int coins;
    int diamonds;
    int parts;

    @Column(nullable = false, length = 8192)
    String preferences;

    @Column(nullable = false, length = 8192)
    String hangar = "{}";

    @Version
    long version;

    protected PlayerAccount() { }

    PlayerAccount(String username, String passwordHash,PatrolCatalog catalog) {
        id = UUID.randomUUID().toString();
        this.username = username;
        this.passwordHash = passwordHash;
        createdAt = Instant.now();
        avatar = "sparrow";
        coins = catalog.economy.required("coins").asInt();
        diamonds = catalog.economy.required("diamonds").asInt();
        preferences = "{}";
    }
}
