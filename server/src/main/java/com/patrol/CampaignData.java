package com.patrol;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
class CampaignAttempt {
    @Id @Column(length=36) String id;
    @Column(length=36,nullable=false) String playerId;
    @Column(length=64) String buildHash;
    int levelNumber;
    int seed;
    Instant createdAt;
    Instant settledAt;
    Integer stars;
    Integer kills;
    Integer ticks;
    Integer shots;
    Integer damage;
    Integer taken;
    Integer goldAward;
    Integer diamondAward;
    Integer xpAward;
    @Column(nullable=false,length=8192) String loadout="{}";
    boolean insured;
    @Column(nullable=false,length=8192) String cargo="{}";
}

@Entity
class CampaignProgress {
    @Id @Column(length=48) String id;
    @Column(length=36,nullable=false) String playerId;
    int levelNumber;
    int stars;
}

interface CampaignAttempts extends JpaRepository<CampaignAttempt,String> {
    Optional<CampaignAttempt> findByIdAndPlayerId(String id,String playerId);
    Optional<CampaignAttempt> findFirstByPlayerIdOrderByCreatedAtDesc(String playerId);
    List<CampaignAttempt> findTop10ByPlayerIdAndLevelNumberGreaterThanAndSettledAtIsNotNullOrderBySettledAtDesc(String playerId,int level);
    List<CampaignAttempt> findTop10ByPlayerIdAndLevelNumberAndSettledAtIsNotNullOrderBySettledAtDesc(String playerId,int level);
    Optional<CampaignAttempt> findFirstByPlayerIdAndLevelNumberAndSettledAtIsNullOrderByCreatedAtDesc(String playerId,int level);
    boolean existsByPlayerIdAndLevelNumberAndTicksGreaterThan(String playerId,int level,int ticks);
}

interface CampaignProgressRepository extends JpaRepository<CampaignProgress,String> {
    List<CampaignProgress> findByPlayerId(String playerId);
    boolean existsByPlayerIdAndLevelNumber(String playerId,int levelNumber);
}
