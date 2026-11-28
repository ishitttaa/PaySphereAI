package com.paysphere.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

@Component
public class ClientIpResolver {

    private final List<IpAddressMatcher> trustedProxies;

    public ClientIpResolver(@Value("${TRUSTED_PROXY_CIDRS:}") String configuredProxies) {
        trustedProxies = Arrays.stream(configuredProxies.split(","))
                .map(String::trim)
                .filter(value -> !value.isEmpty())
                .map(ClientIpResolver::proxyMatcher)
                .toList();
    }

    public String resolve(HttpServletRequest request) {
        String peer = request.getRemoteAddr();
        if (trustedProxies.isEmpty() || !isTrusted(peer)) {
            return peer;
        }
        String chain = String.join(",", Collections.list(request.getHeaders("X-Forwarded-For")));
        if (chain.isBlank() || chain.length() > 2048) {
            return peer;
        }
        List<String> hops = Arrays.stream(chain.split(",", -1))
                .map(String::trim).map(ClientIpResolver::normalize).toList();
        if (hops.size() > 32 || hops.stream().anyMatch(Objects::isNull)) {
            return peer;
        }
        for (String hop : hops.reversed()) {
            if (!isTrusted(hop)) {
                return hop;
            }
        }
        return hops.getFirst();
    }

    private boolean isTrusted(String address) {
        return trustedProxies.stream().anyMatch(proxy -> proxy.matches(address));
    }

    private static IpAddressMatcher proxyMatcher(String specification) {
        String address = specification.split("/", -1)[0];
        if (normalize(address) == null) {
            throw new IllegalArgumentException("Trusted proxies must be numeric IP addresses or CIDR blocks");
        }
        return new IpAddressMatcher(specification);
    }

    private static String normalize(String address) {
        if (!address.matches("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}|[0-9a-fA-F:.]*:[0-9a-fA-F:.]*")) {
            return null;
        }
        try {
            return InetAddress.getByName(address).getHostAddress();
        } catch (UnknownHostException e) {
            return null;
        }
    }
}
