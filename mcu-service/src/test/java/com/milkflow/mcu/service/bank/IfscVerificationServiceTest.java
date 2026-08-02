package com.milkflow.mcu.service.bank;

import com.milkflow.mcu.model.dto.IfscResponseDto;
import com.milkflow.mcu.validation.IfscValidationUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class IfscVerificationServiceTest {

    private IfscLookupProvider mockProvider;
    private IfscVerificationService verificationService;

    @BeforeEach
    void setUp() {
        mockProvider = mock(IfscLookupProvider.class);
        when(mockProvider.getProviderName()).thenReturn("MockProvider");
        verificationService = new IfscVerificationService(Collections.singletonList(mockProvider));
    }

    @Test
    void testFormatValidationRules() {
        assertTrue(IfscValidationUtil.isValidFormat("SBIN0005943"));
        assertTrue(IfscValidationUtil.isValidFormat("HDFC0001234"));
        assertTrue(IfscValidationUtil.isValidFormat("ICIC0005678"));

        assertFalse(IfscValidationUtil.isValidFormat("SBI123456"));
        assertFalse(IfscValidationUtil.isValidFormat("12345678901"));
        assertFalse(IfscValidationUtil.isValidFormat("ABCDE123456"));
        assertFalse(IfscValidationUtil.isValidFormat(null));
        assertFalse(IfscValidationUtil.isValidFormat(""));
    }

    @Test
    void testInvalidFormatFailsFastWithoutCallingProvider() {
        IfscResponseDto response = verificationService.verifyAndFetch("INVALID_FORMAT", "127.0.0.1");

        assertFalse(response.isValid());
        assertNotNull(response.getMessage());
        verifyNoInteractions(mockProvider);
    }

    @Test
    void testValidIfscQueriesProviderAndCachesResult() {
        String ifsc = "SBIN0005943";
        IfscResponseDto expectedDto = IfscResponseDto.valid(ifsc, "State Bank of India", "Perambalur", "Perambalur", "Tamil Nadu");

        when(mockProvider.lookup(ifsc)).thenReturn(Optional.of(expectedDto));

        // First call - should query provider
        IfscResponseDto firstResult = verificationService.verifyAndFetch(ifsc, "127.0.0.1");
        assertTrue(firstResult.isValid());
        assertEquals("State Bank of India", firstResult.getBank());
        assertEquals("Perambalur", firstResult.getBranch());
        verify(mockProvider, times(1)).lookup(ifsc);

        // Second call - should hit cache and NOT query provider again
        IfscResponseDto secondResult = verificationService.verifyAndFetch(ifsc, "127.0.0.1");
        assertTrue(secondResult.isValid());
        assertEquals("State Bank of India", secondResult.getBank());
        verify(mockProvider, times(1)).lookup(ifsc);
    }

    @Test
    void testProviderFailureReturnsInvalidResponse() {
        String ifsc = "SBIN0009999";
        when(mockProvider.lookup(ifsc)).thenReturn(Optional.empty());

        IfscResponseDto result = verificationService.verifyAndFetch(ifsc, "127.0.0.1");

        assertFalse(result.isValid());
        assertNotNull(result.getMessage());
        verify(mockProvider, times(1)).lookup(ifsc);
    }
}
