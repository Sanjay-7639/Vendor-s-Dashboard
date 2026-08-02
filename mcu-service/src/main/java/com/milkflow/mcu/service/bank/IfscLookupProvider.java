package com.milkflow.mcu.service.bank;

import com.milkflow.mcu.model.dto.IfscResponseDto;

import java.util.Optional;

public interface IfscLookupProvider {

    /**
     * Look up bank details for a valid IFSC code.
     *
     * @param ifsc Clean, uppercase 11-character IFSC code
     * @return Optional containing IfscResponseDto if found, empty if not found or lookup fails
     */
    Optional<IfscResponseDto> lookup(String ifsc);

    /**
     * Provider identification name for logging and diagnostic purposes.
     */
    String getProviderName();
}
