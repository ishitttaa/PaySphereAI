package com.paysphere.product.dto;

import com.paysphere.product.entity.Product;

import java.time.Instant;
import java.util.UUID;

public record ProductResponse(
        UUID id,
        UUID merchantId,
        String productCode,
        String name,
        String description,
        Long pricePaise,
        String currency,
        Boolean active,
        Instant createdAt,
        Instant updatedAt
) {
    public static ProductResponse from(Product value) {
        return new ProductResponse(
                value.getId(),
                value.getMerchantId(),
                value.getProductCode(),
                value.getName(),
                value.getDescription(),
                value.getPricePaise(),
                value.getCurrency(),
                value.getActive(),
                value.getCreatedAt(),
                value.getUpdatedAt());
    }
}
