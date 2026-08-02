package com.milkflow.mcu.service;

import com.milkflow.mcu.model.dto.*;
import com.milkflow.mcu.network.TcpClientService;
import com.milkflow.mcu.protocol.DpuProtocol;
import com.milkflow.mcu.validation.DpuValidationEngine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class DpuImportService {

    private static final Logger log = LoggerFactory.getLogger(DpuImportService.class);

    private final TcpClientService tcpClient;
    private final DpuProtocol dpuProtocol;
    private final DpuValidationEngine validationEngine;
    private final DpuProgressTracker progressTracker;

    // InMemory store of imported Machine Record IDs for deduplication
    private final Set<String> importedMachineRecordIds = Collections.synchronizedSet(new HashSet<>());
    private final List<DpuImportSummaryDto> importHistory = Collections.synchronizedList(new ArrayList<>());

    public DpuImportService(TcpClientService tcpClient, DpuProtocol dpuProtocol, 
                            DpuValidationEngine validationEngine, DpuProgressTracker progressTracker) {
        this.tcpClient = tcpClient;
        this.dpuProtocol = dpuProtocol;
        this.validationEngine = validationEngine;
        this.progressTracker = progressTracker;
    }

    public synchronized DpuImportSummaryDto executeImport() {
        long startTime = System.currentTimeMillis();
        DpuImportSummaryDto summary = new DpuImportSummaryDto();

        try {
            // Stage 1: Connect
            progressTracker.updateProgress("CONNECTING", 0, 100, "Connecting to Everest DPU...");
            tcpClient.connect();
            progressTracker.updateProgress("CONNECTED", 10, 100, "Connected to Everest DPU TCP Socket");

            // Stage 2: Send Request & Receive Payload
            progressTracker.updateProgress("DOWNLOADING", 25, 100, "Downloading collection payload...");
            tcpClient.sendCommand(dpuProtocol.buildFetchCommand());

            StringBuilder rawResponseBuilder = new StringBuilder();
            String line;
            while ((line = tcpClient.receiveResponse()) != null) {
                if (line.equalsIgnoreCase("END")) break;
                rawResponseBuilder.append(line).append("\n");
            }
            String rawPayload = rawResponseBuilder.toString();
            progressTracker.updateProgress("PARSING", 50, 100, "Parsing DPU payload...");

            // Stage 3: Parse Payload
            List<DpuRecordDto> records = dpuProtocol.parseResponse(rawPayload);
            summary.setTotalFetched(records.size());

            // Stage 4: Validate Records
            progressTracker.updateProgress("VALIDATING", 75, 100, "Validating " + records.size() + " records...");
            validationEngine.validateRecords(records, importedMachineRecordIds);

            // Stage 5: Deduplicate and Persist
            progressTracker.updateProgress("SAVING", 90, 100, "Persisting valid records...");
            int saved = 0;
            int rejected = 0;
            int duplicates = 0;

            for (DpuRecordDto r : records) {
                if (!r.isValid()) {
                    rejected++;
                    if (r.getValidationError() != null && r.getValidationError().contains("Duplicate")) {
                        duplicates++;
                    }
                    summary.addError("Record [MachineId=" + r.getMachineRecordId() + "]: " + r.getValidationError());
                } else {
                    saved++;
                    if (r.getMachineRecordId() != null) {
                        importedMachineRecordIds.add(r.getMachineRecordId());
                    }
                }
            }

            summary.setImportedCount(saved);
            summary.setRejectedCount(rejected);
            summary.setDuplicateCount(duplicates);
            summary.setDurationMs(System.currentTimeMillis() - startTime);

            progressTracker.updateProgress("COMPLETED", 100, 100, 
                    "Import completed. Saved: " + saved + ", Rejected: " + rejected);
            log.info("DPU Import completed in {} ms. Saved: {}, Rejected: {}, Duplicates: {}", 
                    summary.getDurationMs(), saved, rejected, duplicates);

            importHistory.add(summary);

        } catch (Exception e) {
            log.error("DPU Import Failed: {}", e.getMessage(), e);
            summary.addError("Import process failed: " + e.getMessage());
            progressTracker.updateProgress("ERROR", 0, 100, "Import failed: " + e.getMessage());
        } finally {
            tcpClient.disconnect();
        }

        return summary;
    }

    public List<DpuImportSummaryDto> getImportHistory() {
        return new ArrayList<>(importHistory);
    }
}
