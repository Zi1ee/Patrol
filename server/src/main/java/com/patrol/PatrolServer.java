package com.patrol;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class PatrolServer {
    public static void main(String[] args) {
        var application=SpringApplication.run(PatrolServer.class, args);
        if ("1".equals(System.getenv("PATROL_DESKTOP"))) {
            int port=application.getEnvironment().getRequiredProperty("local.server.port",Integer.class);
            System.out.println("PATROL_READY "+port);
            try { while (System.in.read()!=-1) { /* keep alive while the desktop holds the pipe */ } }
            catch (java.io.IOException ignored) { }
            finally { application.close(); }
        }
    }
}
