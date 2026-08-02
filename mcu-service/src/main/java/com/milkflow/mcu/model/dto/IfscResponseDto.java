package com.milkflow.mcu.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public class IfscResponseDto {

    private boolean valid;
    private String ifsc;
    private String bank;
    private String branch;
    private String district;
    private String state;
    private String message;

    public IfscResponseDto() {
    }

    public static IfscResponseDto valid(String ifsc, String bank, String branch, String district, String state) {
        IfscResponseDto dto = new IfscResponseDto();
        dto.setValid(true);
        dto.setIfsc(ifsc);
        dto.setBank(bank);
        dto.setBranch(branch);
        dto.setDistrict(district);
        dto.setState(state);
        return dto;
    }

    public static IfscResponseDto invalid(String message) {
        IfscResponseDto dto = new IfscResponseDto();
        dto.setValid(false);
        dto.setMessage(message);
        return dto;
    }

    public boolean isValid() {
        return valid;
    }

    public void setValid(boolean valid) {
        this.valid = valid;
    }

    public String getIfsc() {
        return ifsc;
    }

    public void setIfsc(String ifsc) {
        this.ifsc = ifsc;
    }

    public String getBank() {
        return bank;
    }

    public void setBank(String bank) {
        this.bank = bank;
    }

    public String getBranch() {
        return branch;
    }

    public void setBranch(String branch) {
        this.branch = branch;
    }

    public String getDistrict() {
        return district;
    }

    public void setDistrict(String district) {
        this.district = district;
    }

    public String getState() {
        return state;
    }

    public void setState(String state) {
        this.state = state;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
