package com.govgrants.subsidygrant;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SubsidyGrantPlatformApplication {

    public static void main(String[] args) {
        SpringApplication.run(SubsidyGrantPlatformApplication.class, args);
    }
}
