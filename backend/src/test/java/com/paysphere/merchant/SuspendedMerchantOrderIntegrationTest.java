package com.paysphere.merchant;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paysphere.BaseIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * N9: once a merchant is SUSPENDED, nobody can start a NEW order for its products.
 * The storefront gets the same "not found" it gets for an inactive product, which reveals nothing.
 * Orders that already exist are not touched here: a payment for an existing order must never be lost.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "payment.gateway=simulator")
class SuspendedMerchantOrderIntegrationTest extends BaseIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;

    private UUID merchantId;
    private String productCode;
    private UUID otherMerchantId;
    private String otherProductCode;

    @BeforeEach
    void setUp() {
        merchantId = createMerchant();
        productCode = createProduct(merchantId);
        otherMerchantId = createMerchant();
        otherProductCode = createProduct(otherMerchantId);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private String shortId() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private UUID createMerchant() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into merchants (id, name) values (?, ?)", id, "Suspended order test " + id);
        return id;
    }

    private String createProduct(UUID merchant) {
        String code = "SUSP-" + shortId();
        jdbc.update("insert into products (id, product_code, name, price_paise, merchant_id) "
                + "values (?, ?, 'Suspension test product', 5000, ?)", UUID.randomUUID(), code, merchant);
        return code;
    }

    private void setMerchantStatus(UUID merchant, String status) {
        jdbc.update("update merchants set status = ? where id = ?", status, merchant);
    }

    private MvcResult order(String code) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.post("/api/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"productCode\":\"" + code + "\",\"customerName\":\"Buyer\","
                        + "\"customerEmail\":\"buyer@example.com\",\"customerPhone\":\"9999999999\"}"))
                .andReturn();
    }

    private int orderCountFor(UUID merchant) {
        return jdbc.queryForObject("select count(*) from business_orders where merchant_id = ?",
                Integer.class, merchant);
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    void anActiveMerchantsProductCanBeOrdered() throws Exception {
        assertThat(order(productCode).getResponse().getStatus()).isLessThan(300);
        assertThat(orderCountFor(merchantId)).isEqualTo(1);
    }

    @Test
    void aSuspendedMerchantsProductCannotBeOrdered() throws Exception {
        setMerchantStatus(merchantId, "SUSPENDED");

        MvcResult result = order(productCode);

        assertThat(result.getResponse().getStatus()).isEqualTo(404);
        assertThat(orderCountFor(merchantId)).isZero();
    }

    @Test
    void aSuspendedMerchantLooksLikeAnUnavailableProduct() throws Exception {
        setMerchantStatus(merchantId, "SUSPENDED");
        jdbc.update("update products set active = false where product_code = ?", otherProductCode);

        MvcResult suspended = order(productCode);
        MvcResult inactive = order(otherProductCode);

        assertThat(suspended.getResponse().getStatus()).isEqualTo(inactive.getResponse().getStatus());
        // Same wording apart from the product code, so the storefront learns nothing about WHY.
        String suspendedError = objectMapper.readTree(suspended.getResponse().getContentAsString())
                .get("error").asText().replace(productCode, "X");
        String inactiveError = objectMapper.readTree(inactive.getResponse().getContentAsString())
                .get("error").asText().replace(otherProductCode, "X");
        assertThat(suspendedError).isEqualTo(inactiveError);
    }

    @Test
    void suspendingOneMerchantDoesNotBlockAnother() throws Exception {
        setMerchantStatus(merchantId, "SUSPENDED");

        assertThat(order(otherProductCode).getResponse().getStatus()).isLessThan(300);
    }

    @Test
    void reactivatingTheMerchantAllowsOrdersAgain() throws Exception {
        setMerchantStatus(merchantId, "SUSPENDED");
        assertThat(order(productCode).getResponse().getStatus()).isEqualTo(404);

        setMerchantStatus(merchantId, "ACTIVE");
        assertThat(order(productCode).getResponse().getStatus()).isLessThan(300);
    }

    @Test
    void thePublicCatalogueHidesSuspendedAndInactiveProducts() throws Exception {
        String inactiveProduct = createProduct(otherMerchantId);
        setMerchantStatus(merchantId, "SUSPENDED");
        jdbc.update("update products set active = false where product_code = ?", inactiveProduct);

        mockMvc.perform(MockMvcRequestBuilders.get("/api/v1/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].productCode", hasItem(otherProductCode)))
                .andExpect(jsonPath("$.data[*].productCode", not(hasItem(productCode))))
                .andExpect(jsonPath("$.data[*].productCode", not(hasItem(inactiveProduct))));
    }

    @Test
    void productLookupReflectsSuspensionWithoutChangingAnExistingOrder() throws Exception {
        MvcResult created = order(productCode);
        assertThat(created.getResponse().getStatus()).isEqualTo(201);
        var order = objectMapper.readTree(created.getResponse().getContentAsString()).get("data");
        UUID orderId = UUID.fromString(order.get("id").asText());
        setMerchantStatus(merchantId, "SUSPENDED");

        mockMvc.perform(MockMvcRequestBuilders.get("/api/v1/products/{code}", productCode))
                .andExpect(status().isNotFound());
        mockMvc.perform(MockMvcRequestBuilders.get("/api/v1/products/{code}", otherProductCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.productCode").value(otherProductCode));
        assertThat(jdbc.queryForObject("select status from business_orders where id = ?",
                String.class, orderId)).isEqualTo(order.get("status").asText());

        setMerchantStatus(merchantId, "ACTIVE");
        mockMvc.perform(MockMvcRequestBuilders.get("/api/v1/products/{code}", productCode))
                .andExpect(status().isOk());
    }
}
