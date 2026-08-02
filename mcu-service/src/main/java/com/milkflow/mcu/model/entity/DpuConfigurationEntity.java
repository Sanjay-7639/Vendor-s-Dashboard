package com.milkflow.mcu.model.entity;

import java.time.LocalDateTime;

public class DpuConfigurationEntity {

    private String id;
    private String name = "Everest DPU";
    private String ipAddress = "192.168.1.100";
    private int port = 5000;
    private String protocol = "TCP";
    private boolean autoSyncEnabled = false;
    private int syncIntervalMinutes = 5;
    private String morningShiftStart = "06:00";
    private String morningShiftEnd = "09:00";
    private String eveningShiftStart = "16:00";
    private String eveningShiftEnd = "19:00";
    private LocalDateTime lastSuccessfulSync;
    private LocalDateTime lastRecordTimestamp;
    private String lastRecordId;
    private String status = "IDLE";

    public DpuConfigurationEntity() {}

    // Getters and Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getIpAddress() { return ipAddress; }
    public void setIpAddress(String ipAddress) { this.ipAddress = ipAddress; }

    public int getPort() { return port; }
    public void setPort(int port) { this.port = port; }

    public String getProtocol() { return protocol; }
    public void setProtocol(String protocol) { this.protocol = protocol; }

    public boolean isAutoSyncEnabled() { return autoSyncEnabled; }
    public void setAutoSyncEnabled(boolean autoSyncEnabled) { this.autoSyncEnabled = autoSyncEnabled; }

    public int getSyncIntervalMinutes() { return syncIntervalMinutes; }
    public void setSyncIntervalMinutes(int syncIntervalMinutes) { this.syncIntervalMinutes = syncIntervalMinutes; }

    public String getMorningShiftStart() { return morningShiftStart; }
    public void setMorningShiftStart(String morningShiftStart) { this.morningShiftStart = morningShiftStart; }

    public String getMorningShiftEnd() { return morningShiftEnd; }
    public void setMorningShiftEnd(String morningShiftEnd) { this.morningShiftEnd = morningShiftEnd; }

    public String getEveningShiftStart() { return eveningShiftStart; }
    public void setEveningShiftStart(String eveningShiftStart) { this.eveningShiftStart = eveningShiftStart; }

    public String getEveningShiftEnd() { return eveningShiftEnd; }
    public void setEveningShiftEnd(String eveningShiftEnd) { this.eveningShiftEnd = eveningShiftEnd; }

    public LocalDateTime getLastSuccessfulSync() { return lastSuccessfulSync; }
    public void setLastSuccessfulSync(LocalDateTime lastSuccessfulSync) { this.lastSuccessfulSync = lastSuccessfulSync; }

    public LocalDateTime getLastRecordTimestamp() { return lastRecordTimestamp; }
    public void setLastRecordTimestamp(LocalDateTime lastRecordTimestamp) { this.lastRecordTimestamp = lastRecordTimestamp; }

    public String getLastRecordId() { return lastRecordId; }
    public void setLastRecordId(String lastRecordId) { this.lastRecordId = lastRecordId; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
