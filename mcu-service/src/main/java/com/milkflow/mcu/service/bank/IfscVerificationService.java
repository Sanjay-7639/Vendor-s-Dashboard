package com.milkflow.mcu.service.bank;

import com.milkflow.mcu.model.dto.IfscResponseDto;
import com.milkflow.mcu.validation.IfscValidationUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class IfscVerificationService {

    private static final Logger log = LoggerFactory.getLogger(IfscVerificationService.class);
    
    // Simple thread-safe in-memory cache for resolved IFSC entries
    private final Map<String, IfscResponseDto> ifscCache = new ConcurrentHashMap<>();
    
    // Basic rate limiting tracking: client key -> last reset timestamp & count
    private final Map<String, RateLimitBucket> rateLimiters = new ConcurrentHashMap<>();
    private static final int MAX_REQUESTS_PER_MINUTE = 30;

    private final List<IfscLookupProvider> lookupProviders;

    public IfscVerificationService(List<IfscLookupProvider> lookupProviders) {
        this.lookupProviders = lookupProviders;
    }

    /**
     * Primary entry point for verifying and retrieving IFSC details.
     *
     * @param rawIfsc Input IFSC string
     * @param clientIp Client IP for basic rate limiting
     * @return IfscResponseDto containing verification status and bank details
     */
    public IfscResponseDto verifyAndFetch(String rawIfsc, String clientIp) {
        // 1. Basic Rate Limiting Check
        if (!allowRequest(clientIp)) {
            log.warn("Rate limit exceeded for client IP [{}] when querying IFSC", clientIp);
            return IfscResponseDto.invalid("Rate limit exceeded. Please try again in a minute.");
        }

        // 2. Format Validation
        if (!IfscValidationUtil.isValidFormat(rawIfsc)) {
            log.info("Format validation failed for raw IFSC input: [{}]", rawIfsc);
            return IfscResponseDto.invalid("Invalid IFSC Code format. IFSC must be 11 characters (e.g. SBIN0005943).");
        }

        String sanitizedIfsc = IfscValidationUtil.sanitize(rawIfsc);

        // 3. Cache Check
        if (ifscCache.containsKey(sanitizedIfsc)) {
            log.info("IFSC cache hit for [{}]", sanitizedIfsc);
            return ifscCache.get(sanitizedIfsc);
        }

        // 4. Provider Strategy Lookup
        for (IfscLookupProvider provider : lookupProviders) {
            try {
                Optional<IfscResponseDto> result = provider.lookup(sanitizedIfsc);
                if (result.isPresent()) {
                    IfscResponseDto response = result.get();
                    ifscCache.put(sanitizedIfsc, response);
                    return response;
                }
            } catch (Exception e) {
                log.error("Provider [{}] threw error during IFSC [{}] lookup: {}", provider.getProviderName(), sanitizedIfsc, e.getMessage());
            }
        }

        // 5. Not Found / Unresolved fallback
        log.warn("Unable to resolve IFSC [{}] across all configured providers", sanitizedIfsc);
        IfscResponseDto invalidDto = IfscResponseDto.invalid("Invalid IFSC Code or details not found");
        return invalidDto;
    }

    /**
     * Helper method to clear or prime the cache (useful for testing or admin management).
     */
    public void clearCache() {
        ifscCache.clear();
    }

    private boolean allowRequest(String clientKey) {
        if (clientKey == null || clientKey.isBlank()) {
            clientKey = "default";
        }
        long now = Instant.now().getEpochSecond();
        RateLimitBucket bucket = rateLimiters.computeIfAbsent(clientKey, k -> new RateLimitBucket(now));

        synchronized (bucket) {
            if (now - bucket.startTime >= 60) {
                bucket.startTime = now;
                bucket.count = 0;
            }
            if (bucket.count >= MAX_REQUESTS_PER_MINUTE) {
                return false;
            }
            bucket.count++;
            return true;
        }
    }

    private static class RateLimitBucket {
        long startTime;
        int count;

        RateLimitBucket(long startTime) {
            this.startTime = startTime;
            this.count = 0;
        }
    }
}
