package com.paysphere.merchant;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paysphere.BaseIntegrationTest;
import com.paysphere.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@TestPropertySource(properties = "payment.gateway=simulator")
class MerchantApiKeyIntegrationTest extends BaseIntegrationTest {

    private static final String KEYS = "/api/v1/merchant-api-keys";

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtService jwt;

    private String owner;
    private String other;
    private UUID merchant;
    private UUID orderId;
    private UUID otherOrderId;

    @BeforeEach
    void setUp() {
        merchant = createMerchant();
        UUID otherMerchant = createMerchant();
        owner = merchantAdmin(merchant);
        other = merchantAdmin(otherMerchant);
        orderId = createOrder(merchant);
        otherOrderId = createOrder(otherMerchant);
    }

    @Test
    void validKeyIsShownOnceAndReadsOnlyItsMerchant() throws Exception {
        Key key = createKey();
        assertThat(jdbc.queryForObject("select octet_length(key_hash) from merchant_api_keys where id = ?",
                Integer.class, key.id())).isEqualTo(32);
        assertThat(jdbc.queryForObject("select last_used_at::text from merchant_api_keys where id = ?",
                String.class, key.id())).isNull();
        readOrder(key.secret(), orderId).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(orderId.toString()));
        readOrder(key.secret(), otherOrderId).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select last_used_at::text from merchant_api_keys where id = ?",
                String.class, key.id())).isNotBlank();
        mvc.perform(get(KEYS).header("Authorization", owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(key.id().toString()))
                .andExpect(jsonPath("$.data[0].lastUsedAt").isNotEmpty())
                .andExpect(jsonPath("$.data[0].key").doesNotExist())
                .andExpect(jsonPath("$.data[0].keyHash").doesNotExist());
        mvc.perform(get(KEYS).header("Authorization", other)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isEmpty());
        mvc.perform(post("/api/v1/orders").header("X-API-Key", key.secret()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/audit-logs").header("X-API-Key", key.secret()))
                .andExpect(status().isForbidden());
        mvc.perform(get(KEYS).header("X-API-Key", key.secret())).andExpect(status().isForbidden());
    }

    @Test
    void aKeyCanBeRevokedOnlyByItsMerchantAndEachChangeIsAuditedOnce() throws Exception {
        Key key = createKey();
        String revokePath = KEYS + "/" + key.id() + "/revoke";
        mvc.perform(post(revokePath).header("Authorization", other)).andExpect(status().isNotFound());
        mvc.perform(post(revokePath).header("Authorization", owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.revokedAt").isNotEmpty());
        mvc.perform(post(revokePath).header("Authorization", owner)).andExpect(status().isOk());
        readOrder(key.secret(), orderId).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForList("select action from audit_logs where entity_type = 'MerchantApiKey' and entity_id = ?",
                String.class, key.id())).containsExactlyInAnyOrder("MERCHANT_API_KEY_CREATED", "MERCHANT_API_KEY_REVOKED");
    }

    @Test
    void aMalformedKeyAndAKeyWithTheRightPrefixButWrongSecretAreRejected() throws Exception {
        Key key = createKey();
        int secretIndex = key.secret().indexOf('.') + 1;
        char replacement = key.secret().charAt(secretIndex) == 'a' ? 'b' : 'a';
        String wrong = key.secret().substring(0, secretIndex) + replacement + key.secret().substring(secretIndex + 1);
        readOrder("invalid-key", orderId).andExpect(status().isUnauthorized());
        readOrder(wrong, orderId).andExpect(status().isUnauthorized());
    }

    @Test
    void suspensionImmediatelyDisablesExistingApiKeys() throws Exception {
        Key key = createKey();
        readOrder(key.secret(), orderId).andExpect(status().isOk());
        jdbc.update("update merchants set status = 'SUSPENDED' where id = ?", merchant);
        readOrder(key.secret(), orderId).andExpect(status().isUnauthorized());
    }

    private Key createKey() throws Exception {
        var response = mvc.perform(post(KEYS).header("Authorization", owner))
                .andExpect(status().isCreated()).andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse();
        var body = json.readTree(response.getContentAsString()).path("data");
        return new Key(UUID.fromString(body.path("metadata").path("id").asText()), body.path("key").asText());
    }

    private ResultActions readOrder(String key, UUID id) throws Exception {
        return mvc.perform(get("/api/v1/orders/{id}", id).header("X-API-Key", key));
    }

    private UUID createMerchant() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into merchants (id, name) values (?, ?)", id, "API key merchant " + id);
        return id;
    }

    private UUID createOrder(UUID merchantId) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into business_orders (id, merchant_id, order_reference, product_id, product_name, "
                + "amount_paise, status) values (?, ?, ?, 'KEY-TEST', 'Test order', 500, 'PAYMENT_INITIATED')",
                id, merchantId, "KEY-" + id);
        return id;
    }

    private String merchantAdmin(UUID merchantId) {
        return "Bearer " + jwt.createToken(UUID.randomUUID(), "key-owner@example.com",
                List.of("MERCHANT_ADMIN"), merchantId);
    }

    private record Key(UUID id, String secret) {}
}
