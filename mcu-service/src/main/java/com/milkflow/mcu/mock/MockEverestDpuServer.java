package com.milkflow.mcu.mock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.*;
import java.net.ServerSocket;
import java.net.Socket;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Component
public class MockEverestDpuServer {

    private static final Logger log = LoggerFactory.getLogger(MockEverestDpuServer.class);
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Value("${mock.dpu.enabled:true}")
    private boolean enabled;

    @Value("${mock.dpu.port:5000}")
    private int port;

    private ServerSocket serverSocket;
    private ExecutorService executor;
    private boolean running = false;

    @PostConstruct
    public void startMockServer() {
        if (!enabled) return;

        executor = Executors.newSingleThreadExecutor();
        executor.submit(() -> {
            try {
                serverSocket = new ServerSocket(port);
                running = true;
                log.info("🎮 Mock Everest DPU TCP Server running on port {}", port);

                while (running && !serverSocket.isClosed()) {
                    try {
                        Socket clientSocket = serverSocket.accept();
                        log.info("Mock DPU accepted socket connection from {}", clientSocket.getRemoteSocketAddress());
                        handleClient(clientSocket);
                    } catch (IOException e) {
                        if (!running) break;
                        log.warn("Mock DPU accept error: {}", e.getMessage());
                    }
                }
            } catch (IOException e) {
                log.error("Failed to start Mock Everest DPU server on port {}: {}", port, e.getMessage());
            }
        });
    }

    private void handleClient(Socket socket) {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(socket.getInputStream()));
             PrintWriter writer = new PrintWriter(socket.getOutputStream(), true)) {

            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                log.info("Mock DPU received command: {}", line);

                if (line.equalsIgnoreCase("PING")) {
                    writer.println("PONG_EVEREST_DPU_OK");
                } else if (line.equalsIgnoreCase("READ_ALL_RECORDS") || line.equalsIgnoreCase("FETCH")) {
                    String now = LocalDateTime.now().format(FMT);
                    String prev = LocalDateTime.now().minusHours(12).format(FMT);

                    // Send mock Everest DPU record payload
                    writer.println("REC,EVR-1001,vend01," + now + ",MORNING,14.5,4.2,8.5,44.0,638.0");
                    writer.println("REC,EVR-1002,vend02," + prev + ",EVENING,12.0,3.8,8.6,39.5,474.0");
                    writer.println("REC,EVR-1003,vend03," + now + ",MORNING,18.2,4.5,8.7,46.0,837.2");
                    writer.println("END");
                } else {
                    writer.println("ERR_UNKNOWN_COMMAND");
                }
            }
        } catch (IOException e) {
            log.info("Mock DPU client disconnected: {}", e.getMessage());
        }
    }

    @PreDestroy
    public void stopMockServer() {
        running = false;
        try {
            if (serverSocket != null && !serverSocket.isClosed()) {
                serverSocket.close();
            }
            if (executor != null) {
                executor.shutdownNow();
            }
            log.info("Mock Everest DPU server stopped");
        } catch (IOException e) {
            log.warn("Error stopping Mock DPU server: {}", e.getMessage());
        }
    }
}
