package com.milkflow.mcu.controller;

import com.milkflow.mcu.config.DpuNetworkConfig;
import com.milkflow.mcu.model.dto.*;
import com.milkflow.mcu.network.TcpClientService;
import com.milkflow.mcu.service.DpuImportService;
import com.milkflow.mcu.service.DpuProgressTracker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/mcu")
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class DpuApiController {

    private static final Logger log = LoggerFactory.getLogger(DpuApiController.class);

    private final TcpClientService tcpClient;
    private final DpuImportService importService;
    private final DpuProgressTracker progressTracker;
    private final DpuNetworkConfig networkConfig;

    public DpuApiController(TcpClientService tcpClient, DpuImportService importService, 
                            DpuProgressTracker progressTracker, DpuNetworkConfig networkConfig) {
        this.tcpClient = tcpClient;
        this.importService = importService;
        this.progressTracker = progressTracker;
        this.networkConfig = networkConfig;
    }

    @PostMapping("/connect")
    public ResponseEntity<Map<String, Object>> connect() {
        Map<String, Object> resp = new HashMap<>();
        try {
            tcpClient.connect();
            resp.put("connected", true);
            resp.put("message", "Connected to Everest DPU at " + networkConfig.getHost() + ":" + networkConfig.getPort());
            return ResponseEntity.ok(resp);
        } catch (IOException e) {
            resp.put("connected", false);
            resp.put("error", e.getMessage());
            return ResponseEntity.status(500).body(resp);
        }
    }

    @PostMapping("/disconnect")
    public ResponseEntity<Map<String, Object>> disconnect() {
        tcpClient.disconnect();
        Map<String, Object> resp = new HashMap<>();
        resp.put("connected", false);
        resp.put("message", "Disconnected from Everest DPU");
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/fetch")
    public ResponseEntity<DpuImportSummaryDto> fetchRecords() {
        log.info("REST trigger: Manual DPU fetch request initiated");
        DpuImportSummaryDto summary = importService.executeImport();
        return ResponseEntity.ok(summary);
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus() {
        Map<String, Object> status = new HashMap<>();
        status.put("connected", tcpClient.isConnected());
        status.put("host", networkConfig.getHost());
        status.put("port", networkConfig.getPort());
        status.put("enabled", networkConfig.isEnabled());
        status.put("autoSync", networkConfig.isAutoSync());
        return ResponseEntity.ok(status);
    }

    @GetMapping("/progress")
    public ResponseEntity<DpuProgressDto> getProgress() {
        return ResponseEntity.ok(progressTracker.getProgress());
    }

    @GetMapping("/history")
    public ResponseEntity<List<DpuImportSummaryDto>> getImportHistory() {
        return ResponseEntity.ok(importService.getImportHistory());
    }

    @GetMapping("/config")
    public ResponseEntity<DpuConfigDto> getConfig() {
        return ResponseEntity.ok(new DpuConfigDto(
                networkConfig.isEnabled(),
                networkConfig.getHost(),
                networkConfig.getPort(),
                networkConfig.getConnectionTimeout(),
                networkConfig.getReadTimeout(),
                networkConfig.getRetryCount(),
                networkConfig.isAutoSync()
        ));
    }

    @PutMapping("/config")
    public ResponseEntity<DpuConfigDto> updateConfig(@RequestBody DpuConfigDto newConfig) {
        if (newConfig.getHost() != null && !newConfig.getHost().isEmpty()) {
            networkConfig.setHost(newConfig.getHost());
        }
        if (newConfig.getPort() > 0) {
            networkConfig.setPort(newConfig.getPort());
        }
        if (newConfig.getConnectionTimeout() > 0) {
            networkConfig.setConnectionTimeout(newConfig.getConnectionTimeout());
        }
        if (newConfig.getReadTimeout() > 0) {
            networkConfig.setReadTimeout(newConfig.getReadTimeout());
        }
        if (newConfig.getRetryCount() > 0) {
            networkConfig.setRetryCount(newConfig.getRetryCount());
        }
        networkConfig.setEnabled(newConfig.isEnabled());
        networkConfig.setAutoSync(newConfig.isAutoSync());

        log.info("DPU Network configuration updated: Host={}, Port={}", networkConfig.getHost(), networkConfig.getPort());

        return ResponseEntity.ok(new DpuConfigDto(
                networkConfig.isEnabled(),
                networkConfig.getHost(),
                networkConfig.getPort(),
                networkConfig.getConnectionTimeout(),
                networkConfig.getReadTimeout(),
                networkConfig.getRetryCount(),
                networkConfig.isAutoSync()
        ));
    }
}
