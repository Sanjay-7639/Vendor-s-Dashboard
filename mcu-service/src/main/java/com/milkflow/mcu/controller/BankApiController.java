package com.milkflow.mcu.controller;

import com.milkflow.mcu.model.dto.IfscResponseDto;
import com.milkflow.mcu.service.bank.IfscVerificationService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/bank")
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class BankApiController {

    private static final Logger log = LoggerFactory.getLogger(BankApiController.class);

    private final IfscVerificationService ifscVerificationService;

    public BankApiController(IfscVerificationService ifscVerificationService) {
        this.ifscVerificationService = ifscVerificationService;
    }

    /**
     * Real-time IFSC Verification & Bank Details Lookup Endpoint
     * Endpoint: GET /api/bank/ifsc/{ifscCode}
     *
     * @param ifscCode 11-character Indian Financial System Code
     * @param request HttpServletRequest for extracting client IP for rate limiting
     * @return IfscResponseDto containing validation status and fetched bank/branch metadata
     */
    @GetMapping("/ifsc/{ifscCode}")
    public ResponseEntity<IfscResponseDto> getBankDetailsByIfsc(
            @PathVariable("ifscCode") String ifscCode,
            HttpServletRequest request) {
        
        String clientIp = extractClientIp(request);
        log.info("Received IFSC lookup request for [{}] from IP [{}]", ifscCode, clientIp);

        IfscResponseDto result = ifscVerificationService.verifyAndFetch(ifscCode, clientIp);

        if (!result.isValid()) {
            return ResponseEntity.status(400).body(result);
        }

        return ResponseEntity.ok(result);
    }

    private String extractClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
