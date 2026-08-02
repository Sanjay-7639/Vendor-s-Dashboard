package com.milkflow.mcu.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "dpu")
public class DpuNetworkConfig {

    private boolean enabled = true;
    private String host = "192.168.1.100";
    private int port = 5000;
    private int connectionTimeout = 5000;
    private int readTimeout = 10000;
    private int retryCount = 3;
    private boolean autoSync = false;
    private String cronSchedule = "0 0 * * * *";

    // Getters and Setters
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

    public String getCronSchedule() { return cronSchedule; }
    public void setCronSchedule(String cronSchedule) { this.cronSchedule = cronSchedule; }
}
