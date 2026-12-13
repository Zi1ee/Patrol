package com.patrol;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:accounts;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class AccountsTest {
    @Autowired MockMvc mvc;
    @Autowired PlayerRepository players;
    private final String password = "Blue-valley-47";

    private void register(String name) throws Exception {
        mvc.perform(post("/api/accounts").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"username":"%s","password":"%s","confirmation":"%s"}
                        """.formatted(name, password, password))).andExpect(status().isCreated());
    }

    private MockHttpSession login(String name, String secret) throws Exception {
        var response = mvc.perform(post("/api/login").with(csrf()).param("username", name).param("password", secret))
                .andExpect(status().isNoContent()).andReturn();
        return (MockHttpSession) response.getRequest().getSession(false);
    }

    @Test void accountsAreAuthenticatedAndIsolated() throws Exception {
        mvc.perform(get("/api/profile")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/accounts").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        register("foghorn");
        register("dawn_wing");
        mvc.perform(post("/api/accounts").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"username":"FOGHORN","password":"Blue-valley-47","confirmation":"Blue-valley-47"}
                        """)).andExpect(status().isConflict());
        assertThat(players.findByUsername("foghorn").orElseThrow().passwordHash).startsWith("$2a$").doesNotContain(password);
        MockHttpSession first = login("foghorn", password), second = login("dawn_wing", password);
        mvc.perform(put("/api/account/preferences").session(first).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"options\":{\"language\":\"en\"}}")).andExpect(status().isNoContent());
        mvc.perform(put("/api/account/preferences").session(first).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"coins\":90000}")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/profile").session(first)).andExpect(status().isOk())
                .andExpect(jsonPath("$.preferences.options.language").value("en"))
                .andExpect(jsonPath("$.coins").value(3000)).andExpect(jsonPath("$.passwordHash").doesNotExist());
        mvc.perform(get("/api/profile").session(second)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("dawn_wing")).andExpect(jsonPath("$.preferences.options").doesNotExist());

        MockHttpSession stale = login("foghorn", password);
        mvc.perform(put("/api/account/password").session(first).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"currentPassword":"Blue-valley-47","password":"New-valley-48","confirmation":"New-valley-48"}
                        """)).andExpect(status().isNoContent());
        mvc.perform(get("/api/profile").session(stale)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/login").with(csrf()).param("username", "foghorn").param("password", password))
                .andExpect(status().isUnauthorized());
        MockHttpSession current = login("foghorn", "New-valley-48");
        mvc.perform(post("/api/logout").session(current).with(csrf())).andExpect(status().isNoContent());
        assertThat(current.isInvalid()).isTrue();
    }

    @Test void loginHasAnAttemptLimit() throws Exception {
        for (int i=0; i<8; i++) {
            mvc.perform(post("/api/login").with(csrf()).param("username", "unregistered").param("password", password))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/api/login").with(csrf()).param("username", "unregistered").param("password", password))
                .andExpect(status().isTooManyRequests()).andExpect(header().string("Retry-After", "300"));
    }
}
