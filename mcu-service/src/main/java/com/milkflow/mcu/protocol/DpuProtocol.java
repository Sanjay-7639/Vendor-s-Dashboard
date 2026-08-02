package com.milkflow.mcu.protocol;

import com.milkflow.mcu.model.dto.DpuRecordDto;

import java.util.List;

public interface DpuProtocol {

    String getProtocolName();
    String buildFetchCommand();
    String buildPingCommand();
    List<DpuRecordDto> parseResponse(String rawResponse);
}
