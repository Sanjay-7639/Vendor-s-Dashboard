package com.milkflow.mcu.service.bank;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.milkflow.mcu.model.dto.IfscResponseDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.Optional;

@Component
public class RazorpayIfscLookupProvider implements IfscLookupProvider {

    private static final Logger log = LoggerFactory.getLogger(RazorpayIfscLookupProvider.class);
    private static final String RAZORPAY_IFSC_URL = "https://ifsc.razorpay.com/";

    private final RestTemplate restTemplate;

    public RazorpayIfscLookupProvider() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(3000);
        this.restTemplate = new RestTemplate(factory);
    }

    // Constructor injection for unit testing
    public RazorpayIfscLookupProvider(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    @Override
    public String getProviderName() {
        return "Razorpay-IFSC-API";
    }

    @Override
    public Optional<IfscResponseDto> lookup(String ifsc) {
        String url = RAZORPAY_IFSC_URL + ifsc;
        log.info("Executing external IFSC lookup via [{}] for code [{}]", getProviderName(), ifsc);

        try {
            ResponseEntity<RazorpayIfscResponse> response = restTemplate.getForEntity(url, RazorpayIfscResponse.class);
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                RazorpayIfscResponse body = response.getBody();
                if (body == null) return Optional.empty(); // guard for static analysis
                IfscResponseDto dto = IfscResponseDto.valid(
                        ifsc,
                        body.getBank(),
                        body.getBranch(),
                        body.getDistrict(),
                        body.getState()
                );
                log.info("Successfully resolved IFSC [{}] to Bank [{}] Branch [{}]", ifsc, body.getBank(), body.getBranch());
                return Optional.of(dto);
            }
        } catch (HttpClientErrorException.NotFound e) {
            log.warn("IFSC code [{}] not found in [{}] (HTTP 404)", ifsc, getProviderName());
        } catch (RestClientException e) {
            log.error("Network or service failure when querying [{}] for IFSC [{}]: {}", getProviderName(), ifsc, e.getMessage());
        } catch (Exception e) {
            log.error("Unexpected error querying [{}] for IFSC [{}]: {}", getProviderName(), ifsc, e.getMessage());
        }

        return Optional.empty();
    }

    // Inner DTO for deserializing Razorpay JSON response
    private static class RazorpayIfscResponse {
        @JsonProperty("BANK")
        private String bank;

        @JsonProperty("BRANCH")
        private String branch;

        @JsonProperty("DISTRICT")
        private String district;

        @JsonProperty("STATE")
        private String state;

        public String getBank() {
            return bank;
        }

        public String getBranch() {
            return branch;
        }

        public String getDistrict() {
            return district;
        }

        public String getState() {
            return state;
        }
    }
}
