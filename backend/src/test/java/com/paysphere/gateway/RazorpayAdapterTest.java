package com.paysphere.gateway;

import com.paysphere.config.RazorpayConfig;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.LinkedBlockingQueue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RazorpayAdapterTest {

    private final LinkedBlockingQueue<String> refundKeys = new LinkedBlockingQueue<>();
    private HttpServer server;
    private RazorpayAdapter gateway;

    @BeforeEach
    void configureGatewayStub() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/orders", exchange -> respond(exchange, 400, "upstream error detail"));
        server.createContext("/payments/pay_missing", exchange -> respond(exchange, 503, "upstream error detail"));
        server.createContext("/payments/pay_invalid", exchange -> respond(exchange, 200, "{}"));
        server.createContext("/payments/pay_demo/refund", exchange -> {
            String header = exchange.getRequestHeaders().getFirst("X-Refund-Idempotency");
            refundKeys.add(header == null ? "" : header);
            respond(exchange, 200, "{\"id\":\"rfnd_fixture\",\"amount\":100,\"payment_id\":\"pay_demo\"}");
        });
        server.start();

        RazorpayConfig config = new RazorpayConfig();
        config.setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
        config.setKeyId("fixture");
        config.setKeySecret("fixture");
        gateway = new RazorpayAdapter(config);
    }

    @AfterEach
    void stopGatewayStub() {
        server.stop(0);
    }

    @Test
    void orderCreationPreservesTypedRejectionWithoutLeakingTheResponseBody() {
        assertThatThrownBy(() -> gateway.createOrder(100, "INR", "ORD-1", "order-key"))
                .isInstanceOfSatisfying(GatewayException.class, error -> {
                    assertThat(error.isDefinitiveRejection()).isTrue();
                    assertThat(error.getHttpStatus()).isEqualTo(400);
                    assertThat(error.getMessage()).doesNotContain("upstream error detail");
                });
    }

    @Test
    void fetchPreservesUncertaintyForHttpFailuresAndUnreadableSuccessResponses() {
        assertThatThrownBy(() -> gateway.fetchPayment("pay_missing"))
                .isInstanceOfSatisfying(GatewayException.class, error -> {
                    assertThat(error.getOutcome()).isEqualTo(GatewayException.Outcome.UNKNOWN);
                    assertThat(error.getHttpStatus()).isEqualTo(503);
                });
        assertThatThrownBy(() -> gateway.fetchPayment("pay_invalid"))
                .isInstanceOfSatisfying(GatewayException.class, error -> {
                    assertThat(error.getOutcome()).isEqualTo(GatewayException.Outcome.UNKNOWN);
                    assertThat(error.getHttpStatus()).isNull();
                });
    }

    @Test
    void theDocumentedRefundHeaderUsesAStableVendorKeyEvenForAnEightCharacterClientKey() {
        gateway.createRefund("pay_demo", 100, null, "12345678");
        gateway.createRefund("pay_demo", 100, null, "12345678");
        gateway.createRefund("pay_demo", 100, null, "12345679");

        String first = refundKeys.remove();
        assertThat(first).matches("[A-Za-z0-9_-]{10,}");
        assertThat(refundKeys.remove()).isEqualTo(first);
        assertThat(refundKeys.remove()).isNotEqualTo(first);
    }

    private static void respond(HttpExchange exchange, int status, String body) throws IOException {
        try (exchange) {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
        }
    }
}
