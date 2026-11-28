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
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * N9: a user of a SUSPENDED merchant cannot log in, and gets the same answer as a wrong password.
 * (A token issued before the suspension stays valid until it expires, at most 15 minutes.)
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "payment.gateway=simulator")
class MerchantSuspensionLoginIntegrationTest extends BaseIntegrationTest {

    private static final String PASSWORD = "Correct-Horse-Battery-9";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtService jwtService;

    // A private client address, so these failed logins do not use up the shared per-IP limit of other tests.
    private final String clientIp = "10.77." + (int) (Math.random() * 250) + "." + (int) (Math.random() * 250);

    // ── helpers ──────────────────────────────────────────────────────────────

    private String shortId() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private UUID createMerchant() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into merchants (id, name) values (?, ?)", id, "Suspension test " + id);
        return id;
    }

    /** Creates a merchant admin the way production does: through the platform admin API. */
    private String createAdmin(UUID merchantId) throws Exception {
        String email = "owner-" + shortId() + "@example.com";
        String platformToken = jwtService.createToken(UUID.randomUUID(), "staff@example.com",
                List.of("PLATFORM_ADMIN"));
        MvcResult result = mockMvc.perform(MockMvcRequestBuilders
                .post("/api/v1/merchants/" + merchantId + "/admins")
                .header("Authorization", "Bearer " + platformToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"fullName\":\"Shop Owner\",\"password\":\""
                        + PASSWORD + "\"}")).andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(201);
        return email;
    }

    private MvcResult login(String email, String password) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.post("/api/v1/auth/login")
                .with(request -> {
                    request.setRemoteAddr(clientIp);
                    return request;
                })
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}")).andReturn();
    }

    private void setMerchantStatus(UUID merchantId, String status) {
        jdbc.update("update merchants set status = ? where id = ?", status, merchantId);
    }
    private String errorOf(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("error").asText();
    }
    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    void anActiveMerchantsAdminCanLogIn() throws Exception {
        String email = createAdmin(createMerchant());

        MvcResult result = login(email, PASSWORD);

        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        assertThat(objectMapper.readTree(result.getResponse().getContentAsString())
                .get("data").get("accessToken").asText()).isNotBlank();
    }

    @Test
    void aSuspendedMerchantsAdminCannotLogInEvenWithTheCorrectPassword() throws Exception {
        UUID merchantId = createMerchant();
        String email = createAdmin(merchantId);
        setMerchantStatus(merchantId, "SUSPENDED");

        assertThat(login(email, PASSWORD).getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void aSuspendedMerchantLooksExactlyLikeAWrongPassword() throws Exception {
        UUID merchantId = createMerchant();
        String email = createAdmin(merchantId);
        setMerchantStatus(merchantId, "SUSPENDED");

        MvcResult suspended = login(email, PASSWORD);
        MvcResult wrongPassword = login(email, "Not-The-Password-1");

        assertThat(suspended.getResponse().getStatus()).isEqualTo(wrongPassword.getResponse().getStatus());
        assertThat(errorOf(suspended)).isEqualTo(errorOf(wrongPassword));
        assertThat(errorOf(suspended)).isEqualTo("Invalid email or password");
    }

    @Test
    void reactivatingTheMerchantRestoresLogin() throws Exception {
        UUID merchantId = createMerchant();
        String email = createAdmin(merchantId);

        setMerchantStatus(merchantId, "SUSPENDED");
        assertThat(login(email, PASSWORD).getResponse().getStatus()).isEqualTo(401);

        setMerchantStatus(merchantId, "ACTIVE");
        assertThat(login(email, PASSWORD).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void suspendingOneMerchantDoesNotAffectAnotherMerchantsAdmin() throws Exception {
        UUID suspendedMerchant = createMerchant();
        UUID otherMerchant = createMerchant();
        String suspendedAdmin = createAdmin(suspendedMerchant);
        String otherAdmin = createAdmin(otherMerchant);
        setMerchantStatus(suspendedMerchant, "SUSPENDED");

        assertThat(login(suspendedAdmin, PASSWORD).getResponse().getStatus()).isEqualTo(401);
        assertThat(login(otherAdmin, PASSWORD).getResponse().getStatus()).isEqualTo(200);
    }
}