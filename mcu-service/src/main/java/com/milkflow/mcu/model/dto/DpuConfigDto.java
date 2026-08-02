package com.milkflow.mcu.model.dto;

public class DpuConfigDto {

    private boolean enabled;
    private String host;
    private int port;
    private int connectionTimeout;
    private int readTimeout;
    private int retryCount;
    private boolean autoSync;

    public DpuConfigDto() {}

    public DpuConfigDto(boolean enabled, String host, int port, int connectionTimeout, 
                        int readTimeout, int retryCount, boolean autoSync) {
        this.enabled = enabled;
        this.host = host;
        this.port = port;
        this.connectionTimeout = connectionTimeout;
        this.readTimeout = readTimeout;
        this.retryCount = retryCount;
        this.autoSync = autoSync;
    }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }

    public int getPort() { return port; }
    public void setPort(int port) { this.port = port; }

    public int getConnectionTimeout() { return connectionTimeout; }
    public void setConnectionTimeout(int connectionTimeout) { this.connectionTimeout = connectionTimeout; }

    public int getReadTimeout() { return readTimeout; }
    public void setReadTimeout(int readTimeout) { this.readTimeout = readTimeout; }

    public int getRetryCount() { return retryCount; }
    public void setRetryCount(int retryCount) { this.retryCount = retryCount; }

    public boolean isAutoSync() { return autoSync; }
    public void setAutoSync(boolean autoSync) { this.autoSync = autoSync; }
}
