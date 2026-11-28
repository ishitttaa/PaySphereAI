package com.paysphere.merchant;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paysphere.BaseIntegrationTest;
import com.paysphere.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * N9: only a PLATFORM_ADMIN can suspend or reactivate a merchant, every change is audited with the
 * admin's identity, and suspending really does lock the merchant out (login and new orders).
 *
 * POST action endpoints (like risk-flags/{id}/dismiss) are used on purpose: no request body to parse,
 * and the CORS allow-list only has GET, POST and OPTIONS.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "payment.gateway=simulator")
class MerchantSuspendEndpointIntegrationTest extends BaseIntegrationTest {

    private static final String PASSWORD = "Correct-Horse-Battery-9";
    private static final String ADMIN_EMAIL = "platform-admin@example.com";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtService jwtService;

    // A private client address, so failed logins here do not use up another test's per-IP limit.
    private final String clientIp = "10.88." + (int) (Math.random() * 250) + "." + (int) (Math.random() * 250);

    // ── helpers ──────────────────────────────────────────────────────────────

    private String shortId() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private UUID createMerchant() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into merchants (id, name) values (?, ?)", id, "Suspend endpoint test " + id);
        return id;
    }

    private String platformAdminToken() {
        return jwtService.createToken(UUID.randomUUID(), ADMIN_EMAIL, List.of("PLATFORM_ADMIN"));
    }

    private String tokenWithRole(String role) {
        return jwtService.createToken(UUID.randomUUID(), "someone@example.com", List.of(role));
    }

    private MvcResult post(String path, String token) throws Exception {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.post(path);
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        return mockMvc.perform(request).andReturn();
    }

    private MvcResult suspend(UUID merchantId, String token) throws Exception {
        return post("/api/v1/merchants/" + merchantId + "/suspend", token);
    }

    private MvcResult reactivate(UUID merchantId, String token) throws Exception {
        return post("/api/v1/merchants/" + merchantId + "/reactivate", token);
    }

    private String statusInDb(UUID merchantId) {
        return jdbc.queryForObject("select status from merchants where id = ?", String.class, merchantId);
    }

    private int auditCount(String action, UUID merchantId) {
        return jdbc.queryForObject("select count(*) from audit_logs where action = ? and entity_id = ?",
                Integer.class, action, merchantId);
    }

    private String statusInResponse(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString())
                .get("data").get("status").asText();
    }

    private String createMerchantAdmin(UUID merchantId) throws Exception {
        String email = "owner-" + shortId() + "@example.com";
        MvcResult result = mockMvc.perform(MockMvcRequestBuilders
                .post("/api/v1/merchants/" + merchantId + "/admins")
                .header("Authorization", "Bearer " + platformAdminToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"fullName\":\"Shop Owner\",\"password\":\""
                        + PASSWORD + "\"}")).andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(201);
        return email;
    }

    private int loginStatus(String email) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.post("/api/v1/auth/login")
                .with(request -> {
                    request.setRemoteAddr(clientIp);
                    return request;
                })
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    private String createProduct(UUID merchantId) {
        String code = "SUSPEP-" + shortId();
        jdbc.update("insert into products (id, product_code, name, price_paise, merchant_id) "
                + "values (?, ?, 'Suspend endpoint product', 5000, ?)", UUID.randomUUID(), code, merchantId);
        return code;
    }

    private int orderStatus(String productCode) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.post("/api/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"productCode\":\"" + productCode + "\",\"customerName\":\"Buyer\","
                        + "\"customerEmail\":\"buyer@example.com\",\"customerPhone\":\"9999999999\"}"))
                .andReturn().getResponse().getStatus();
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    void aPlatformAdminSuspendsAMerchantAndItIsAudited() throws Exception {
        UUID merchantId = createMerchant();

        MvcResult result = suspend(merchantId, platformAdminToken());

        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        assertThat(statusInResponse(result)).isEqualTo("SUSPENDED");
        assertThat(statusInDb(merchantId)).isEqualTo("SUSPENDED");
        assertThat(auditCount("MERCHANT_SUSPENDED", merchantId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select actor_email from audit_logs where action = "
                + "'MERCHANT_SUSPENDED' and entity_id = ?", String.class, merchantId)).isEqualTo(ADMIN_EMAIL);
    }

    @Test
    void aPlatformAdminReactivatesAMerchantAndItIsAudited() throws Exception {
        UUID merchantId = createMerchant();
        jdbc.update("update merchants set status = 'SUSPENDED' where id = ?", merchantId);

        MvcResult result = reactivate(merchantId, platformAdminToken());

        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        assertThat(statusInResponse(result)).isEqualTo("ACTIVE");
        assertThat(statusInDb(merchantId)).isEqualTo("ACTIVE");
        assertThat(auditCount("MERCHANT_REACTIVATED", merchantId)).isEqualTo(1);
    }

    @Test
    void doingItTwiceIsHarmlessAndAuditedOnlyOnce() throws Exception {
        UUID merchantId = createMerchant();
        String token = platformAdminToken();

        assertThat(suspend(merchantId, token).getResponse().getStatus()).isEqualTo(200);
        assertThat(suspend(merchantId, token).getResponse().getStatus()).isEqualTo(200);
        assertThat(auditCount("MERCHANT_SUSPENDED", merchantId)).isEqualTo(1);

        assertThat(reactivate(merchantId, token).getResponse().getStatus()).isEqualTo(200);
        assertThat(reactivate(merchantId, token).getResponse().getStatus()).isEqualTo(200);
        assertThat(auditCount("MERCHANT_REACTIVATED", merchantId)).isEqualTo(1);
    }

    @Test
    void anUnknownMerchantIsNotFound() throws Exception {
        String token = platformAdminToken();

        assertThat(suspend(UUID.randomUUID(), token).getResponse().getStatus()).isEqualTo(404);
        assertThat(reactivate(UUID.randomUUID(), token).getResponse().getStatus()).isEqualTo(404);
    }

    @Test
    void onlyAPlatformAdminMaySuspendOrReactivate() throws Exception {
        UUID merchantId = createMerchant();

        // Positive control: the same calls work for a platform admin, so the 403s below mean something.
        assertThat(suspend(merchantId, platformAdminToken()).getResponse().getStatus()).isEqualTo(200);
        assertThat(reactivate(merchantId, platformAdminToken()).getResponse().getStatus()).isEqualTo(200);

        for (String role : List.of("PLATFORM_OPERATOR", "MERCHANT_ADMIN")) {
            assertThat(suspend(merchantId, tokenWithRole(role)).getResponse().getStatus()).isEqualTo(403);
            assertThat(reactivate(merchantId, tokenWithRole(role)).getResponse().getStatus()).isEqualTo(403);
        }
        assertThat(suspend(merchantId, null).getResponse().getStatus()).isEqualTo(401);
        assertThat(reactivate(merchantId, null).getResponse().getStatus()).isEqualTo(401);

        assertThat(statusInDb(merchantId)).isEqualTo("ACTIVE");
    }

    @Test
    void suspendingLocksTheMerchantOutAndReactivatingLetsItBackIn() throws Exception {
        UUID merchantId = createMerchant();
        String email = createMerchantAdmin(merchantId);
        String productCode = createProduct(merchantId);
        String token = platformAdminToken();

        assertThat(loginStatus(email)).isEqualTo(200);
        assertThat(orderStatus(productCode)).isLessThan(300);

        assertThat(suspend(merchantId, token).getResponse().getStatus()).isEqualTo(200);
        assertThat(loginStatus(email)).isEqualTo(401);
        assertThat(orderStatus(productCode)).isEqualTo(404);

        assertThat(reactivate(merchantId, token).getResponse().getStatus()).isEqualTo(200);
        assertThat(loginStatus(email)).isEqualTo(200);
        assertThat(orderStatus(productCode)).isLessThan(300);
    }

    @Test
    void suspensionBlocksPreviouslyIssuedMerchantJwtOnTheNextRequest() throws Exception {
        UUID merchantId = createMerchant();
        UUID otherMerchant = createMerchant();
        String merchant = jwtService.createToken(UUID.randomUUID(), "suspended@example.com",
                List.of("MERCHANT_OPERATOR"), merchantId);
        String other = jwtService.createToken(UUID.randomUUID(), "other@example.com",
                List.of("MERCHANT_ADMIN"), otherMerchant);
        String platform = platformAdminToken();

        assertThat(readOrders(merchant)).isEqualTo(200);
        assertThat(suspend(merchantId, platform).getResponse().getStatus()).isEqualTo(200);
        assertThat(readOrders(merchant)).isEqualTo(401);
        assertThat(readOrders(other)).isEqualTo(200);
        assertThat(readOrders(platform)).isEqualTo(200);
        assertThat(reactivate(merchantId, platform).getResponse().getStatus()).isEqualTo(200);
        assertThat(readOrders(merchant)).isEqualTo(200);
    }

    private int readOrders(String token) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.get("/api/v1/orders")
                        .header("Authorization", "Bearer " + token))
                .andReturn().getResponse().getStatus();
    }
}
