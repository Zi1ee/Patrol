package com.patrol;

import java.io.IOException;
import java.time.Duration;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
class PatrolSecurity {
    static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    static final class Pilot extends User {
        final String id;
        final int revision;

        Pilot(PlayerAccount account) {
            super(account.username, account.passwordHash, AuthorityUtils.createAuthorityList("ROLE_PLAYER"));
            id = account.id;
            revision = account.authRevision;
        }
    }

    @Bean PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean UserDetailsService userDetailsService(PlayerRepository players) {
        return username -> players.findByUsername(normalize(username)).map(Pilot::new)
                .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));
    }

    @Bean SecurityFilterChain security(HttpSecurity http, PlayerRepository players) throws Exception {
        return http
                .authorizeHttpRequests(rules -> rules
                        .requestMatchers("/", "/api/session", "/api/accounts", "/api/login", "/error").permitAll()
                        .anyRequest().authenticated())
                .requestCache(cache -> cache.disable())
                .exceptionHandling(errors -> errors.authenticationEntryPoint((request, response, error) ->
                        problem(response, 401, "login_required")))
                .formLogin(login -> login.loginPage("/").loginProcessingUrl("/api/login")
                        .successHandler((request, response, auth) -> response.setStatus(204))
                        .failureHandler((request, response, auth) -> problem(response, 401, "invalid_credentials")))
                .logout(logout -> logout.logoutUrl("/api/logout").deleteCookies("PATROL_SESSION")
                        .logoutSuccessHandler((request, response, auth) -> response.setStatus(204)))
                .addFilterBefore(new AccessGuard(players), UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    static void problem(HttpServletResponse response, int status, String code) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"code\":\"" + code + "\"}");
    }

    private static final class AccessGuard extends OncePerRequestFilter {
        private record Bucket(long until, int attempts) { }

        private final Map<String, Bucket> attempts = new HashMap<>();
        private final PlayerRepository players;

        AccessGuard(PlayerRepository players) { this.players = players; }

        private synchronized boolean permit(String key, int limit) {
            long now = System.currentTimeMillis();
            Bucket bucket = attempts.get(key);
            if (bucket == null || bucket.until() <= now) {
                if (attempts.size() >= 4096) attempts.values().removeIf(old -> old.until() <= now);
                if (attempts.size() >= 4096) return false;
                attempts.put(key, new Bucket(now + Duration.ofMinutes(5).toMillis(), 1));
                return true;
            }
            if (bucket.attempts() >= limit) return false;
            attempts.put(key, new Bucket(bucket.until(), bucket.attempts() + 1));
            return true;
        }

        @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            var authentication = SecurityContextHolder.getContext().getAuthentication();
            if (authentication != null && authentication.getPrincipal() instanceof Pilot pilot &&
                    players.authRevision(pilot.id).orElse(-1) != pilot.revision) {
                new SecurityContextLogoutHandler().logout(request, response, authentication);
            }
            String route = request.getRequestURI().substring(request.getContextPath().length());
            boolean login = route.equals("/api/login") && request.getMethod().equals("POST");
            boolean sensitive = login || route.equals("/api/accounts") && request.getMethod().equals("POST")
                    || route.equals("/api/account/password") && request.getMethod().equals("PUT");
            if (sensitive) {
                String address = request.getRemoteAddr();
                if (!permit("ip:" + address, 28)) {
                    response.setHeader("Retry-After", "300");
                    problem(response, 429, "rate_limited");
                    return;
                }
                if (login) {
                    String username = normalize(request.getParameter("username"));
                    String password = request.getParameter("password");
                    if (!Accounts.validUsername(username) || !Accounts.validPassword(password)) {
                        problem(response, 401, "invalid_credentials");
                        return;
                    }
                    if (!permit("login:" + address + ':' + username, 8)) {
                        response.setHeader("Retry-After", "300");
                        problem(response, 429, "rate_limited");
                        return;
                    }
                }
            }
            chain.doFilter(request, response);
        }
    }
}
