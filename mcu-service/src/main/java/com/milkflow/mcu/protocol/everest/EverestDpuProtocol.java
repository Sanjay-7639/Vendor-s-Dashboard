package com.milkflow.mcu.protocol.everest;

import com.milkflow.mcu.model.dto.DpuRecordDto;
import com.milkflow.mcu.protocol.DpuProtocol;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Component
public class EverestDpuProtocol implements DpuProtocol {

    private static final Logger log = LoggerFactory.getLogger(EverestDpuProtocol.class);
    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Override
    public String getProtocolName() {
        return "Everest-DPU-v1";
    }

    @Override
    public String buildFetchCommand() {
        return "READ_ALL_RECORDS";
    }

    @Override
    public String buildPingCommand() {
        return "PING";
    }

    @Override
    public List<DpuRecordDto> parseResponse(String rawResponse) {
        List<DpuRecordDto> records = new ArrayList<>();
        if (rawResponse == null || rawResponse.trim().isEmpty()) {
            return records;
        }

        String[] lines = rawResponse.split("\n");
        for (String line : lines) {
            line = line.trim();
            if (line.isEmpty() || line.startsWith("#") || line.equalsIgnoreCase("OK") || line.equalsIgnoreCase("END")) {
                continue;
            }

            try {
                // Support comma (,) or pipe (|) separated formats
                String[] parts = line.contains("|") ? line.split("\\|") : line.split(",");
                if (parts.length >= 8) {
                    DpuRecordDto record = new DpuRecordDto();
                    record.setRawPayload(line);

                    // Frame format: REC, MachineRecordId, VendorUserId, Timestamp, Shift, Qty, Fat, SNF, Rate, Amount
                    int idx = parts[0].equalsIgnoreCase("REC") ? 1 : 0;

                    record.setMachineRecordId(parts[idx].trim());
                    record.setVendorId(parts[idx + 1].trim());
                    
                    try {
                        record.setTimestamp(LocalDateTime.parse(parts[idx + 2].trim(), DATE_FORMATTER));
                    } catch (Exception e) {
                        record.setTimestamp(LocalDateTime.now());
                    }

                    record.setShift(parts[idx + 3].trim().toUpperCase());
                    record.setQuantity(Double.parseDouble(parts[idx + 4].trim()));
                    record.setFat(Double.parseDouble(parts[idx + 5].trim()));
                    record.setSnf(Double.parseDouble(parts[idx + 6].trim()));
                    
                    if (parts.length > idx + 7) {
                        record.setRate(Double.parseDouble(parts[idx + 7].trim()));
                    } else {
                        record.setRate(record.getFat() * 8.5); // Default fallback rate calculation
                    }

                    if (parts.length > idx + 8) {
                        record.setAmount(Double.parseDouble(parts[idx + 8].trim()));
                    } else {
                        record.setAmount(record.getQuantity() * record.getRate());
                    }

                    records.add(record);
                }
            } catch (Exception e) {
                log.error("Failed to parse Everest DPU line '{}': {}", line, e.getMessage());
            }
        }

        log.info("Parsed {} records from Everest DPU payload", records.size());
        return records;
    }
}
