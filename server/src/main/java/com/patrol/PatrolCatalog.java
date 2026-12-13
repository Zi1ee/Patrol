package com.patrol;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
class PatrolCatalog {
    final JsonNode goals, campaign;
    final JsonNode aircraft;
    final JsonNode items;
    final JsonNode economy;
    final JsonNode starting;

    PatrolCatalog(ObjectMapper json) throws IOException {
        String source = new ClassPathResource("catalog.js").getContentAsString(StandardCharsets.UTF_8).trim();
        String prefix="const patrolCatalog = ";
        if(!source.startsWith(prefix)||!source.endsWith(";")) throw new IOException("Invalid Patrol catalog");
        var catalog=json.readTree(source.substring(prefix.length(),source.length()-1));
        goals=catalog.required("goals");campaign=catalog.required("campaign");
        aircraft=catalog.required("aircraft");items=catalog.required("items");
        economy=catalog.required("economy");starting=catalog.required("starting");
    }
}
