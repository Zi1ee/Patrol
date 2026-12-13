package com.patrol;

import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface PlayerRepository extends JpaRepository<PlayerAccount, String> {
    Optional<PlayerAccount> findByUsername(String username);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select player from PlayerAccount player where player.id = :id")
    Optional<PlayerAccount> findForUpdate(@Param("id") String id);

    @Query("select player.authRevision from PlayerAccount player where player.id = :id")
    Optional<Integer> authRevision(@Param("id") String id);
}
