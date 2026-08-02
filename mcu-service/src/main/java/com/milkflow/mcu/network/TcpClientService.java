package com.milkflow.mcu.network;

import java.io.IOException;

public interface TcpClientService {

    void connect() throws IOException;
    void disconnect();
    void reconnect() throws IOException;
    boolean isConnected();
    void sendCommand(String command) throws IOException;
    String receiveResponse() throws IOException;
    byte[] receiveRawResponse() throws IOException;
}
