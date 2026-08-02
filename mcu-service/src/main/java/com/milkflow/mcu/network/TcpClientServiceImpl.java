package com.milkflow.mcu.network;

import com.milkflow.mcu.config.DpuNetworkConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.*;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

@Service
public class TcpClientServiceImpl implements TcpClientService {

    private static final Logger log = LoggerFactory.getLogger(TcpClientServiceImpl.class);

    private final DpuNetworkConfig config;
    private Socket socket;
    private BufferedReader reader;
    private PrintWriter writer;
    private InputStream inputStream;

    public TcpClientServiceImpl(DpuNetworkConfig config) {
        this.config = config;
    }

    @Override
    public synchronized void connect() throws IOException {
        if (isConnected()) {
            log.info("Already connected to DPU at {}:{}", config.getHost(), config.getPort());
            return;
        }

        int maxRetries = config.getRetryCount();
        IOException lastException = null;

        for (int attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                log.info("Connecting to Everest DPU at {}:{} (Attempt {}/{})", 
                        config.getHost(), config.getPort(), attempt, maxRetries);

                socket = new Socket();
                socket.setSoTimeout(config.getReadTimeout());
                socket.connect(new InetSocketAddress(config.getHost(), config.getPort()), config.getConnectionTimeout());

                inputStream = socket.getInputStream();
                reader = new BufferedReader(new InputStreamReader(inputStream, StandardCharsets.UTF_8));
                writer = new PrintWriter(new OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8), true);

                log.info("Successfully connected to Everest DPU at {}:{}", config.getHost(), config.getPort());
                return;
            } catch (IOException e) {
                lastException = e;
                log.warn("Failed connection attempt {} to {}:{}: {}", attempt, config.getHost(), config.getPort(), e.getMessage());
                disconnect();
                if (attempt < maxRetries) {
                    try {
                        Thread.sleep(1000L * attempt); // Exponential backoff delay
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        throw new IOException("Connection process interrupted", ie);
                    }
                }
            }
        }

        throw new IOException("Could not connect to Everest DPU after " + maxRetries + " attempts: " + 
                (lastException != null ? lastException.getMessage() : "Unknown error"));
    }

    @Override
    public synchronized void disconnect() {
        try {
            if (writer != null) writer.close();
            if (reader != null) reader.close();
            if (inputStream != null) inputStream.close();
            if (socket != null && !socket.isClosed()) socket.close();
        } catch (IOException e) {
            log.warn("Error closing TCP socket resources: {}", e.getMessage());
        } finally {
            writer = null;
            reader = null;
            inputStream = null;
            socket = null;
            log.info("Disconnected from Everest DPU");
        }
    }

    @Override
    public synchronized void reconnect() throws IOException {
        disconnect();
        connect();
    }

    @Override
    public boolean isConnected() {
        return socket != null && socket.isConnected() && !socket.isClosed() && !socket.isInputShutdown() && !socket.isOutputShutdown();
    }

    @Override
    public synchronized void sendCommand(String command) throws IOException {
        if (!isConnected()) {
            connect();
        }
        log.info("Sending command to DPU: {}", command.trim());
        writer.println(command);
        writer.flush();
    }

    @Override
    public synchronized String receiveResponse() throws IOException {
        if (!isConnected()) {
            throw new IOException("Cannot receive response: TCP socket is disconnected");
        }
        String line = reader.readLine();
        if (line != null) {
            log.debug("Received line from DPU: {} bytes", line.length());
        }
        return line;
    }

    @Override
    public synchronized byte[] receiveRawResponse() throws IOException {
        if (!isConnected()) {
            throw new IOException("Cannot receive raw response: TCP socket is disconnected");
        }
        byte[] buffer = new byte[4096];
        int bytesRead = inputStream.read(buffer);
        if (bytesRead == -1) {
            return new byte[0];
        }
        byte[] result = new byte[bytesRead];
        System.arraycopy(buffer, 0, result, 0, bytesRead);
        log.debug("Received raw response: {} bytes", bytesRead);
        return result;
    }
}
