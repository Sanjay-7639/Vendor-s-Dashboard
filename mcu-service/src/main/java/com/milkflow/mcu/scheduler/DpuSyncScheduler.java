package com.milkflow.mcu.scheduler;

import com.milkflow.mcu.config.DpuNetworkConfig;
import com.milkflow.mcu.model.entity.DpuConfigurationEntity;
import com.milkflow.mcu.service.DpuImportService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Component
public class DpuSyncScheduler {

    private static final Logger log = LoggerFactory.getLogger(DpuSyncScheduler.class);

    private final DpuNetworkConfig networkConfig;
    private final DpuImportService importService;
    private final Map<String, AtomicBoolean> dpuSyncLocks = new ConcurrentHashMap<>();

    public DpuSyncScheduler(DpuNetworkConfig networkConfig, DpuImportService importService) {
        this.networkConfig = networkConfig;
        this.importService = importService;
    }

    // Runs every 60 seconds to evaluate dynamic per-DPU sync intervals
    @Scheduled(fixedRate = 60000)
    public void evaluateAndRunAutoSync() {
        if (!networkConfig.isEnabled()) {
            return;
        }

        // Mock multi-DPU active configurations list
        List<DpuConfigurationEntity> activeDpus = getActiveDpuConfigurations();

        for (DpuConfigurationEntity dpu : activeDpus) {
            if (!dpu.isAutoSyncEnabled()) {
                continue;
            }

            String dpuId = dpu.getId() != null ? dpu.getId() : "default-dpu";
            AtomicBoolean lock = dpuSyncLocks.computeIfAbsent(dpuId, id -> new AtomicBoolean(false));

            if (!lock.compareAndSet(false, true)) {
                log.warn("Auto-sync skipped for DPU '{}' ({}): Previous sync job is still executing.", dpu.getName(), dpu.getIpAddress());
                continue;
            }

            // Execute DPU sync in isolated try-catch so one failure doesn't affect other DPUs
            try {
                log.info("Starting automatic background sync for DPU '{}' [{}:{}] (Interval: {}m)", 
                        dpu.getName(), dpu.getIpAddress(), dpu.getPort(), dpu.getSyncIntervalMinutes());

                importService.executeImport();
                dpu.setStatus("IDLE");
            } catch (Exception e) {
                dpu.setStatus("ERROR");
                log.error("Automatic sync failed for DPU '{}' [{}]: {}", dpu.getName(), dpu.getIpAddress(), e.getMessage());
            } finally {
                lock.set(false);
            }
        }
    }

    private List<DpuConfigurationEntity> getActiveDpuConfigurations() {
        List<DpuConfigurationEntity> list = new ArrayList<>();
        DpuConfigurationEntity defaultDpu = new DpuConfigurationEntity();
        defaultDpu.setId("dpu-primary-01");
        defaultDpu.setName("Everest DPU Main");
        defaultDpu.setIpAddress(networkConfig.getHost());
        defaultDpu.setPort(networkConfig.getPort());
        defaultDpu.setAutoSyncEnabled(networkConfig.isAutoSync());
        list.add(defaultDpu);
        return list;
    }
}
