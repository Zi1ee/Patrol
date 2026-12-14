package com.patrol;

import static org.assertj.core.api.Assertions.*;
import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

class Patrol4MigrationTest {
    @Test void upgradingV5PreservesAccountBalancesLegacyInventoryAndPreferences() throws Exception {
        String url="jdbc:h2:mem:legacy_preview;DB_CLOSE_DELAY=-1";
        Flyway.configure().dataSource(url,"sa","").target("5").load().migrate();
        String id="00000000-0000-0000-0000-000000040001";
        String prefs="{\"options\":{\"language\":\"zh\",\"hudScale\":1.2},\"tutorial\":{\"academy\":3}}";
        String old="{\"aircraft\":{\"sparrow\":5,\"falcon\":4},\"items\":{\"prism\":1,\"alloy\":3},\"active\":\"falcon\",\"skin\":\"prism\",\"fitted\":[\"alloy\"]}";
        try(var db=DriverManager.getConnection(url,"sa","");
            var insert=db.prepareStatement("""
                INSERT INTO player_account(id,username,password_hash,created_at,auth_revision,avatar,pilot_xp,coins,diamonds,parts,preferences,version,hangar)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP, 7, 'falcon', 1500, 4123, 91, 37, ?, 4, ?)
                """)){
            insert.setString(1,id);insert.setString(2,"legacy_v5");insert.setString(3,"preview5Hash");
            insert.setString(4,prefs);insert.setString(5,old);
            assertThat(insert.executeUpdate()).isEqualTo(1);
        }
        Flyway.configure().dataSource(url,"sa","").load().migrate();
        try(var db=DriverManager.getConnection(url,"sa","");var select=db.prepareStatement("SELECT * FROM player_account WHERE id=?")){
            select.setString(1,id);
            try(var rows=select.executeQuery()){
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString("password_hash")).isEqualTo("preview5Hash");
                assertThat(rows.getInt("auth_revision")).isEqualTo(7);
                assertThat(rows.getLong("pilot_xp")).isEqualTo(1500);
                assertThat(rows.getInt("coins")).isEqualTo(4123);
                assertThat(rows.getInt("diamonds")).isEqualTo(91);
                assertThat(rows.getInt("parts")).isEqualTo(37);
                assertThat(rows.getString("preferences")).isEqualTo(prefs);
                assertThat(rows.getString("hangar")).isEqualTo(old);
                assertThat(rows.getString("daily_shop")).isEqualTo("{}");
                assertThat(rows.getLong("level_mail")).isZero();
                assertThat(rows.getLong("read_mail")).isZero();
            }
        }
    }
}
