package com.paysphere.merchant;

import com.paysphere.audit.service.AuditService;
import com.paysphere.common.exception.ResourceNotFoundException;
import com.paysphere.security.MerchantScope;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class MerchantApiKeyService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pattern KEY_FORMAT = Pattern.compile("psk_([0-9a-f]{16})\\.[A-Za-z0-9_-]{43}");
    private static final byte[] UNKNOWN_KEY_HASH = new byte[32];
    private static final String FIELDS = "id, prefix, created_at, last_used_at, revoked_at";
    private static final RowMapper<Metadata> METADATA = (rs, row) -> new Metadata(
            rs.getObject("id", UUID.class), rs.getString("prefix"), instant(rs.getTimestamp("created_at")),
            instant(rs.getTimestamp("last_used_at")), instant(rs.getTimestamp("revoked_at")));

    private final JdbcTemplate jdbc;
    private final MerchantRepository merchants;
    private final AuditService audit;

    public record Metadata(UUID id, String prefix, Instant createdAt, Instant lastUsedAt, Instant revokedAt) {}
    public record Created(Metadata metadata, String key) {}
    private record Candidate(UUID id, UUID merchantId, byte[] hash) {}

    @Transactional
    public Created create() {
        UUID merchant = activeMerchant();
        String prefix = HexFormat.of().formatHex(randomBytes(8));
        String secret = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes(32));
        String key = "psk_" + prefix + "." + secret;
        Metadata metadata = jdbc.queryForObject(
                "insert into merchant_api_keys (merchant_id, prefix, key_hash) values (?, ?, ?) returning " + FIELDS,
                METADATA, merchant, prefix, hash(key));
        audit.record("MERCHANT_API_KEY_CREATED", "MerchantApiKey", metadata.id(), "Merchant API key created", "SYSTEM");
        return new Created(metadata, key);
    }

    @Transactional(readOnly = true)
    public List<Metadata> list() {
        return jdbc.query("select " + FIELDS + " from merchant_api_keys where merchant_id = ? order by created_at desc",
                METADATA, activeMerchant());
    }

    @Transactional
    public Metadata revoke(UUID id) {
        UUID merchant = activeMerchant();
        List<Metadata> revoked = jdbc.query("update merchant_api_keys set revoked_at = current_timestamp "
                + "where id = ? and merchant_id = ? and revoked_at is null returning " + FIELDS, METADATA, id, merchant);
        if (!revoked.isEmpty()) {
            audit.record("MERCHANT_API_KEY_REVOKED", "MerchantApiKey", id, "Merchant API key revoked", "SYSTEM");
            return revoked.getFirst();
        }
        return jdbc.query("select " + FIELDS + " from merchant_api_keys where id = ? and merchant_id = ?",
                        METADATA, id, merchant).stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Merchant API key", id));
    }

    @Transactional
    public Optional<UUID> authenticate(String key) {
        var match = KEY_FORMAT.matcher(key);
        if (!match.matches()) {
            return Optional.empty();
        }
        Candidate candidate = jdbc.query("select id, merchant_id, key_hash from merchant_api_keys where prefix = ?",
                (rs, row) -> new Candidate(rs.getObject("id", UUID.class),
                        rs.getObject("merchant_id", UUID.class), rs.getBytes("key_hash")), match.group(1))
                .stream().findFirst().orElse(null);
        byte[] expected = candidate == null ? UNKNOWN_KEY_HASH : candidate.hash();
        if (!MessageDigest.isEqual(expected, hash(key)) || candidate == null) {
            return Optional.empty();
        }

        int updated = jdbc.update("""
                update merchant_api_keys k set last_used_at = clock_timestamp()
                where k.id = ? and k.revoked_at is null
                  and exists (select 1 from merchants m where m.id = k.merchant_id and m.status = 'ACTIVE')
                """, candidate.id());
        return updated == 1 ? Optional.of(candidate.merchantId()) : Optional.empty();
    }

    private UUID activeMerchant() {
        return MerchantScope.current()
                .filter(id -> merchants.existsByIdAndStatus(id, MerchantStatus.ACTIVE))
                .orElseThrow(() -> new ResourceNotFoundException("Active merchant not found"));
    }

    private static byte[] hash(String key) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.US_ASCII));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is unavailable", e);
        }
    }

    private static byte[] randomBytes(int size) {
        byte[] bytes = new byte[size];
        RANDOM.nextBytes(bytes);
        return bytes;
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }
}
