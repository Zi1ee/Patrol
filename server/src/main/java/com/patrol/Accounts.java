package com.patrol;

import java.nio.charset.StandardCharsets;
import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfLogoutHandler;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class Accounts {
    record Registration(String username, String password, String confirmation) { }
    record ChangePassword(String currentPassword, String password, String confirmation) { }
    record Profile(String id, String username, String avatar, Instant createdAt, long pilotXp, int level,
                   int coins, int diamonds, int parts, JsonNode preferences) { }
    record Session(String token, String header, Profile profile) { }

    private final AccountData data;

    Accounts(AccountData data) { this.data = data; }

    static boolean validUsername(String username) { return username.matches("[a-z0-9_]{3,24}"); }

    static boolean validPassword(String password) {
        return password != null && password.length() >= 8 && password.length() <= 72 &&
                !password.isBlank() && password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    private static void requirePassword(String password, String confirmation) {
        if (!validPassword(password)) throw new Rejected(HttpStatus.BAD_REQUEST, "invalid_password");
        if (!password.equals(confirmation)) throw new Rejected(HttpStatus.BAD_REQUEST, "password_mismatch");
    }

    @GetMapping("/session") Session session(CsrfToken csrf, @AuthenticationPrincipal PatrolSecurity.Pilot pilot) {
        return new Session(csrf.getToken(), csrf.getHeaderName(), pilot == null ? null : data.profile(pilot.id));
    }

    @PostMapping("/accounts") @ResponseStatus(HttpStatus.CREATED)
    void register(@RequestBody Registration input) {
        String username = PatrolSecurity.normalize(input.username());
        if (!validUsername(username)) throw new Rejected(HttpStatus.BAD_REQUEST, "invalid_username");
        requirePassword(input.password(), input.confirmation());
        data.register(username, input.password());
    }

    @GetMapping("/profile") Profile profile(@AuthenticationPrincipal PatrolSecurity.Pilot pilot) {
        return data.profile(pilot.id);
    }

    @PutMapping("/account/preferences") @ResponseStatus(HttpStatus.NO_CONTENT)
    void preferences(@AuthenticationPrincipal PatrolSecurity.Pilot pilot, @RequestBody JsonNode input) {
        if (!input.isObject() || input.toString().length() > 8192 ||
                input.properties().stream().anyMatch(field ->
                        !(field.getKey().equals("options") || field.getKey().equals("tutorial")) || !field.getValue().isObject())) {
            throw new Rejected(HttpStatus.BAD_REQUEST, "invalid_preferences");
        }
        data.preferences(pilot.id, input);
    }

    @PutMapping("/account/password") @ResponseStatus(HttpStatus.NO_CONTENT)
    void password(@AuthenticationPrincipal PatrolSecurity.Pilot pilot, @RequestBody ChangePassword input,
                  HttpServletRequest request, HttpServletResponse response, Authentication authentication) {
        requirePassword(input.password(), input.confirmation());
        if (!validPassword(input.currentPassword())) throw new Rejected(HttpStatus.BAD_REQUEST, "invalid_credentials");
        data.changePassword(pilot.id, input);
        new CsrfLogoutHandler(new HttpSessionCsrfTokenRepository()).logout(request, response, authentication);
        new SecurityContextLogoutHandler().logout(request, response, authentication);
    }

    @ExceptionHandler(Rejected.class)
    ResponseEntity<Map<String, String>> rejected(Rejected error) {
        return ResponseEntity.status(error.status).body(Map.of("code", error.code));
    }

    private static final class Rejected extends RuntimeException {
        final HttpStatus status;
        final String code;
        Rejected(HttpStatus status, String code) { this.status = status; this.code = code; }
    }

    @Service
    static class AccountData {
        private final PlayerRepository players;
        private final PasswordEncoder encoder;
        private final ObjectMapper json;

        private final PatrolCatalog catalog;
        AccountData(PlayerRepository players, PasswordEncoder encoder, ObjectMapper json,PatrolCatalog catalog) {
            this.catalog=catalog;
            this.players = players; this.encoder = encoder; this.json = json;
        }

        void register(String username, String password) {
            try { players.saveAndFlush(new PlayerAccount(username, encoder.encode(password),catalog)); }
            catch (DataIntegrityViolationException error) { throw new Rejected(HttpStatus.CONFLICT, "username_taken"); }
        }

        @Transactional(readOnly = true)
        public Profile profile(String id) {
            PlayerAccount p = players.findById(id).orElseThrow();
            try {
                return new Profile(p.id, p.username, p.avatar, p.createdAt, p.pilotXp, (int) Math.min(50, 1 + p.pilotXp / 500),
                        p.coins, p.diamonds, p.parts, json.readTree(p.preferences));
            } catch (IOException error) { throw new IllegalStateException("Account preferences are invalid", error); }
        }

        @Transactional
        public void preferences(String id, JsonNode preferences) {
            players.findForUpdate(id).orElseThrow().preferences = preferences.toString();
        }

        @Transactional
        public void changePassword(String id, ChangePassword input) {
            PlayerAccount account = players.findForUpdate(id).orElseThrow();
            if (!encoder.matches(input.currentPassword(), account.passwordHash)) {
                throw new Rejected(HttpStatus.BAD_REQUEST, "invalid_credentials");
            }
            account.passwordHash = encoder.encode(input.password());
            account.authRevision++;
        }
    }
}
