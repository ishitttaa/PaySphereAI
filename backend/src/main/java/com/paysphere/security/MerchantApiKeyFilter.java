package com.paysphere.security;

import com.paysphere.merchant.MerchantApiKeyService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@RequiredArgsConstructor
public class MerchantApiKeyFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-API-Key";
    public static final String ROLE = "MERCHANT_API_KEY";

    private final MerchantApiKeyService keys;
    private final RequestMatcher merchantReads;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getHeader(HEADER) == null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        if (!merchantReads.matches(request)) {
            reject(response, 403, "Not allowed for your role");
            return;
        }
        var values = request.getHeaders(HEADER);
        String key = values.nextElement();
        if (values.hasMoreElements() || request.getHeader("Authorization") != null) {
            reject(response, 401, "Authentication required");
            return;
        }
        var merchant = keys.authenticate(key);
        if (merchant.isEmpty()) {
            reject(response, 401, "Authentication required");
            return;
        }
        var authentication = new MerchantAuthenticationToken("MERCHANT_API_KEY",
                List.of(new SimpleGrantedAuthority("ROLE_" + ROLE)), merchant.get());
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        chain.doFilter(request, response);
    }

    private static void reject(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"success\":false,\"error\":\"" + message + "\"}");
    }
}
