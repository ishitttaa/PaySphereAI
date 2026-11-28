package com.paysphere.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

public class PublicRequestRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000;
    private static final int MAX_TRACKED_CLIENTS = 50_000;

    private final ClientIpResolver clientIp;
    private final int orderLimit;
    private final int verifyLimit;
    private final int simulatorLimit;
    private final Map<Client, Window> requests = new HashMap<>();

    public PublicRequestRateLimitFilter(ClientIpResolver clientIp, int orderLimit, int verifyLimit, int simulatorLimit) {
        if (orderLimit < 1 || verifyLimit < 1 || simulatorLimit < 1) {
            throw new IllegalArgumentException("Public request limits must be positive");
        }
        this.clientIp = clientIp;
        this.orderLimit = orderLimit;
        this.verifyLimit = verifyLimit;
        this.simulatorLimit = simulatorLimit;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(request);
        String group = path.startsWith("/api/v1/simulator/") ? "/api/v1/simulator/*" : path;
        int limit = switch (group) {
            case "/api/v1/orders" -> orderLimit;
            case "/api/v1/payments/verify" -> verifyLimit;
            case "/api/v1/simulator/*" -> simulatorLimit;
            default -> 0;
        };
        long retryAfter = "POST".equals(request.getMethod()) && limit > 0
                ? retryAfter(new Client(clientIp.resolve(request), group), limit) : 0;
        if (retryAfter > 0) {
            response.setStatus(429);
            response.setContentType("application/json");
            response.setHeader("Retry-After", Long.toString(retryAfter));
            response.getWriter().write("{\"success\":false,\"error\":\"Too many attempts, try again later\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    private synchronized long retryAfter(Client client, int limit) {
        long now = System.currentTimeMillis();
        Window window = requests.get(client);
        if (window != null && window.endsAt() > now) {
            if (window.count() >= limit) {
                return Math.ceilDiv(window.endsAt() - now, 1000);
            }
            requests.put(client, new Window(window.endsAt(), window.count() + 1));
            return 0;
        }
        if (window == null && requests.size() >= MAX_TRACKED_CLIENTS) {
            requests.values().removeIf(entry -> entry.endsAt() <= now);
            if (requests.size() >= MAX_TRACKED_CLIENTS) {
                return WINDOW_MS / 1000;
            }
        }
        requests.put(client, new Window(now + WINDOW_MS, 1));
        return 0;
    }

    private record Client(String ip, String group) {}
    private record Window(long endsAt, int count) {}
}
