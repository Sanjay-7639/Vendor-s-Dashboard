package com.milkflow.mcu.service;

import com.milkflow.mcu.model.dto.DpuProgressDto;
import org.springframework.stereotype.Service;

import java.util.concurrent.atomic.AtomicReference;

@Service
public class DpuProgressTracker {

    private final AtomicReference<DpuProgressDto> progress = new AtomicReference<>(new DpuProgressDto());

    public DpuProgressDto getProgress() {
        return progress.get();
    }

    public void updateProgress(String stage, int current, int total, String statusMessage) {
        progress.set(new DpuProgressDto(stage, current, total, statusMessage));
    }

    public void reset() {
        progress.set(new DpuProgressDto());
    }
}
