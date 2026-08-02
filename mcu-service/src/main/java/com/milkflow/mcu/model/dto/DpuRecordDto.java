package com.milkflow.mcu.model.dto;

import java.time.LocalDateTime;

public class DpuRecordDto {

    private String machineRecordId;
    private String vendorId;
    private LocalDateTime timestamp;
    private String shift; // MORNING or EVENING
    private double quantity;
    private double fat;
    private double snf;
    private double rate;
    private double amount;
    private String rawPayload;
    private boolean valid = true;
    private String validationError;

    public DpuRecordDto() {}

    public DpuRecordDto(String machineRecordId, String vendorId, LocalDateTime timestamp, 
                        String shift, double quantity, double fat, double snf, 
                        double rate, double amount) {
        this.machineRecordId = machineRecordId;
        this.vendorId = vendorId;
        this.timestamp = timestamp;
        this.shift = shift;
        this.quantity = quantity;
        this.fat = fat;
        this.snf = snf;
        this.rate = rate;
        this.amount = amount;
    }

    // Getters & Setters
    public String getMachineRecordId() { return machineRecordId; }
    public void setMachineRecordId(String machineRecordId) { this.machineRecordId = machineRecordId; }

    public String getVendorId() { return vendorId; }
    public void setVendorId(String vendorId) { this.vendorId = vendorId; }

    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }

    public String getShift() { return shift; }
    public void setShift(String shift) { this.shift = shift; }

    public double getQuantity() { return quantity; }
    public void setQuantity(double quantity) { this.quantity = quantity; }

    public double getFat() { return fat; }
    public void setFat(double fat) { this.fat = fat; }

    public double getSnf() { return snf; }
    public void setSnf(double snf) { this.snf = snf; }

    public double getRate() { return rate; }
    public void setRate(double rate) { this.rate = rate; }

    public double getAmount() { return amount; }
    public void setAmount(double amount) { this.amount = amount; }

    public String getRawPayload() { return rawPayload; }
    public void setRawPayload(String rawPayload) { this.rawPayload = rawPayload; }

    public boolean isValid() { return valid; }
    public void setValid(boolean valid) { this.valid = valid; }

    public String getValidationError() { return validationError; }
    public void setValidationError(String validationError) { this.validationError = validationError; }
}
