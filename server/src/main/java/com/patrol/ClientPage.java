package com.patrol;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ClientPage {
    private final byte[] html;
    private final String policy;

    ClientPage() throws IOException {
        var resource = new ClassPathResource("Patrol-3.html");
        if (!resource.exists()) {
            html = null;
            policy = null;
            return;
        }
        html = resource.getContentAsByteArray();
        String source = new String(html, StandardCharsets.UTF_8);
        String hashes = Pattern.compile("<script>(.*?)</script>", Pattern.DOTALL).matcher(source).results()
                .map(match -> "'sha256-" + sha256(match.group(1).replace("\r\n", "\n").replace('\r', '\n')) + "'")
                .collect(Collectors.joining(" "));
        policy = "default-src 'none'; script-src " + hashes + "; worker-src blob:; connect-src 'self'; " +
                "style-src 'unsafe-inline'; font-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
    }

    @GetMapping("/") ResponseEntity<byte[]> index() {
        if (html == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(new MediaType("text", "html", StandardCharsets.UTF_8))
                .header("Content-Security-Policy", policy).body(html);
    }

    String build() {
        if(html==null) throw new FlightVerifier.ReplayBusy();
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(html)); }
        catch (NoSuchAlgorithmException error) { throw new IllegalStateException(error); }
    }

    private static String sha256(String script) {
        try {
            return Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256")
                    .digest(script.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException error) { throw new IllegalStateException(error); }
    }
}
