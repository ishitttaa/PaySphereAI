package com.paysphere.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

class ClientIpResolverTest {

    @Test
    void defaultAndUntrustedProxiesCannotOverrideThePeerAddress() {
        var request = request("198.51.100.20", "203.0.113.15");
        assertThat(new ClientIpResolver("").resolve(request)).isEqualTo("198.51.100.20");
        assertThat(new ClientIpResolver("10.0.0.0/24").resolve(request)).isEqualTo("198.51.100.20");
    }

    @Test
    void trustedProxiesArePeeledOffRightToLeft() {
        var request = request("10.0.0.9", "203.0.113.15, 198.51.100.20, 10.0.0.8");
        assertThat(new ClientIpResolver("10.0.0.0/24").resolve(request)).isEqualTo("198.51.100.20");
    }

    @Test
    void malformedForwardingChainFallsBackToTheConnectionAddress() {
        var request = request("10.0.0.9", "example.com, 10.0.0.8");
        assertThat(new ClientIpResolver("10.0.0.0/24").resolve(request)).isEqualTo("10.0.0.9");
    }

    private static MockHttpServletRequest request(String peer, String chain) {
        var request = new MockHttpServletRequest();
        request.setRemoteAddr(peer);
        request.addHeader("X-Forwarded-For", chain);
        return request;
    }
}
