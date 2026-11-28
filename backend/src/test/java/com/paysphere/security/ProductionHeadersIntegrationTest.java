package com.paysphere.security;

import com.paysphere.BaseIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@TestPropertySource(properties = {"SECURITY_MODE=strict", "APP_ENV=production", "payment.gateway=razorpay"})
class ProductionHeadersIntegrationTest extends BaseIntegrationTest {

    @Autowired private MockMvc mvc;

    @Test
    void hstsIsSentForSecureProductionResponsesAndGatewayToolsAreClosed() throws Exception {
        mvc.perform(get("/api/v1/health").secure(true)).andExpect(status().isOk())
                .andExpect(header().exists("Strict-Transport-Security"));
        mvc.perform(get("/api/v1/health")).andExpect(status().isOk())
                .andExpect(header().doesNotExist("Strict-Transport-Security"));
        mvc.perform(get("/api-docs")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/simulator/pay")).andExpect(status().isUnauthorized());
    }
}
