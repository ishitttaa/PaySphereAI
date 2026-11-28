package com.paysphere;

import com.paysphere.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@TestPropertySource(properties = "payment.gateway=simulator")
class ResponseSerializationIntegrationTest extends BaseIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void catalogueSerializesProductsInBothResponses() throws Exception {
        mvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].productCode", hasItem("PAYSPHERE-BASIC")));
        mvc.perform(get("/api/v1/products/PAYSPHERE-BASIC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pricePaise").isNumber())
                .andExpect(jsonPath("$.data.active").value(true));
    }

    @Test
    void chartOfAccountsSerializesScalarFields() throws Exception {
        read("/api/v1/ledger/accounts")
                .andExpect(jsonPath("$.data[?(@.code == 'REVENUE')].accountType", hasItem("REVENUE")));
    }

    @Test
    void auditLogSerializesEntityAndActorInBothResponses() throws Exception {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into audit_logs (entity_type, entity_id, action, actor_email) values (?, ?, ?, ?)",
                "Payment", id, "PAYMENT_CAPTURED", "serializer@example.com");
        read("/api/v1/audit-logs?size=200")
                .andExpect(jsonPath("$.data.content[?(@.entityId == '" + id + "')].action",
                        hasItem("PAYMENT_CAPTURED")));
        read("/api/v1/audit-logs/entity/Payment/" + id)
                .andExpect(jsonPath("$.data.content[0].entityId").value(id.toString()))
                .andExpect(jsonPath("$.data.content[0].actorEmail").value("serializer@example.com"));
    }

    @Test
    void riskFlagsSerializeStatusAndSeverityInBothResponses() throws Exception {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into risk_flags (entity_type, entity_id, rule_code, severity, description) "
                + "values ('Payment', ?, 'SERIALIZATION_TEST', 'HIGH', 'Test flag')", id);
        read("/api/v1/risk-flags?size=100")
                .andExpect(jsonPath("$.data.content[?(@.entityId == '" + id + "')].severity", hasItem("HIGH")));
        read("/api/v1/risk-flags/entity/Payment/" + id)
                .andExpect(jsonPath("$.data[0].status").value("OPEN"))
                .andExpect(jsonPath("$.data[0].entityId").value(id.toString()));
    }

    @Test
    void settlementsSerializeIntegerPaiseInCreateAndListResponses() throws Exception {
        String gatewayId = "setl_serial_" + UUID.randomUUID();
        mvc.perform(post("/api/v1/settlements/record").header("Authorization", admin())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"razorpaySettlementId":"%s","amountPaise":500,"feesPaise":10,"taxPaise":0}
                                """.formatted(gatewayId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.amountPaise").value(500))
                .andExpect(jsonPath("$.data.currency").value("INR"));
        read("/api/v1/settlements?size=100")
                .andExpect(jsonPath("$.data.content[?(@.razorpaySettlementId == '" + gatewayId + "')].feesPaise",
                        hasItem(10)));
    }

    private ResultActions read(String path) throws Exception {
        return mvc.perform(get(path).header("Authorization", admin())).andExpect(status().isOk());
    }

    private String admin() {
        return "Bearer " + jwtService.createToken(UUID.randomUUID(), "serializer@example.com",
                List.of("PLATFORM_ADMIN"));
    }
}
