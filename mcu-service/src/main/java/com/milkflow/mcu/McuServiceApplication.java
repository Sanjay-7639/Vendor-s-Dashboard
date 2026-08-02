package com.milkflow.mcu;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class McuServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(McuServiceApplication.class, args);
    }
}
