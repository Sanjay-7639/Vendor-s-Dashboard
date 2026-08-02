package com.milkflow.mcu.validation;

import com.milkflow.mcu.model.dto.DpuRecordDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
public class DpuValidationEngine {

    private static final Logger log = LoggerFactory.getLogger(DpuValidationEngine.class);

    public void validateRecords(List<DpuRecordDto> records, Set<String> existingMachineRecordIds) {
        Set<String> batchRecordIds = new HashSet<>();

        for (DpuRecordDto r : records) {
            StringBuilder err = new StringBuilder();

            if (r.getVendorId() == null || r.getVendorId().trim().isEmpty()) {
                err.append("Missing Vendor ID; ");
            }

            if (r.getQuantity() <= 0) {
                err.append("Quantity must be > 0 (found ").append(r.getQuantity()).append("); ");
            }

            if (r.getFat() < 0) {
                err.append("FAT cannot be negative (found ").append(r.getFat()).append("); ");
            }

            if (r.getSnf() < 0) {
                err.append("SNF cannot be negative (found ").append(r.getSnf()).append("); ");
            }

            if (r.getRate() <= 0) {
                err.append("Rate must be > 0 (found ").append(r.getRate()).append("); ");
            }

            if (r.getTimestamp() != null && r.getTimestamp().isAfter(LocalDateTime.now().plusDays(1))) {
                err.append("Future timestamp is invalid; ");
            }

            if (r.getShift() == null || (!r.getShift().equals("MORNING") && !r.getShift().equals("EVENING"))) {
                err.append("Shift must be MORNING or EVENING; ");
            }

            // Duplicate machine record ID check within database or current batch
            if (r.getMachineRecordId() != null) {
                if (existingMachineRecordIds.contains(r.getMachineRecordId())) {
                    err.append("Duplicate Machine Record ID (already imported: ").append(r.getMachineRecordId()).append("); ");
                } else if (batchRecordIds.contains(r.getMachineRecordId())) {
                    err.append("Duplicate Machine Record ID within batch (").append(r.getMachineRecordId()).append("); ");
                } else {
                    batchRecordIds.add(r.getMachineRecordId());
                }
            }

            if (err.length() > 0) {
                r.setValid(false);
                r.setValidationError(err.toString().trim());
                log.warn("Validation failed for record [MachineId={} Vendor={}]: {}", 
                        r.getMachineRecordId(), r.getVendorId(), r.getValidationError());
            } else {
                r.setValid(true);
            }
        }
    }
}
