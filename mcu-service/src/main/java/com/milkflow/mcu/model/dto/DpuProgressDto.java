package com.milkflow.mcu.model.dto;

public class DpuProgressDto {

    private String stage; // DISCONNECTED, CONNECTING, CONNECTED, DOWNLOADING, PARSING, VALIDATING, SAVING, COMPLETED, ERROR
    private int current;
    private int total;
    private int percent;
    private String statusMessage;

    public DpuProgressDto() {
        this.stage = "DISCONNECTED";
        this.current = 0;
        this.total = 0;
        this.percent = 0;
        this.statusMessage = "Idle";
    }

    public DpuProgressDto(String stage, int current, int total, String statusMessage) {
        this.stage = stage;
        this.current = current;
        this.total = total;
        this.percent = total > 0 ? (int) Math.round(((double) current / total) * 100) : 0;
        this.statusMessage = statusMessage;
    }

    public String getStage() { return stage; }
    public void setStage(String stage) { this.stage = stage; }

    public int getCurrent() { return current; }
    public void setCurrent(int current) { this.current = current; }

    public int getTotal() { return total; }
    public void setTotal(int total) { this.total = total; }

    public int getPercent() { return percent; }
    public void setPercent(int percent) { this.percent = percent; }

    public String getStatusMessage() { return statusMessage; }
    public void setStatusMessage(String statusMessage) { this.statusMessage = statusMessage; }
}
