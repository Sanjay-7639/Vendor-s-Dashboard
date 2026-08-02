package com.milkflow.mcu.validation;

import java.util.regex.Pattern;

public class IfscValidationUtil {

    private static final String IFSC_REGEX = "^[A-Z]{4}0[A-Z0-9]{6}$";
    private static final Pattern IFSC_PATTERN = Pattern.compile(IFSC_REGEX);

    private IfscValidationUtil() {
        // Utility class
    }

    /**
     * Sanitizes and validates an IFSC code string according to standard Indian banking rules:
     * - Length: 11 characters
     * - First 4 characters: Alphabetic (Bank Code)
     * - 5th character: Control character '0'
     * - Last 6 characters: Alphanumeric (Branch Code)
     *
     * @param ifsc Raw IFSC string input
     * @return true if format is valid, false otherwise
     */
    public static boolean isValidFormat(String ifsc) {
        if (ifsc == null) {
            return false;
        }
        String cleanIfsc = ifsc.trim().toUpperCase();
        return IFSC_PATTERN.matcher(cleanIfsc).matches();
    }

    /**
     * Clean and format an IFSC string to uppercase and trimmed format.
     */
    public static String sanitize(String ifsc) {
        return ifsc == null ? "" : ifsc.trim().toUpperCase();
    }
}
