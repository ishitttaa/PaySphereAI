package com.paysphere.product.controller;

import com.paysphere.common.exception.ResourceNotFoundException;
import com.paysphere.common.response.ApiResponse;
import com.paysphere.product.dto.ProductResponse;
import com.paysphere.product.repository.ProductRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * ProductController — Exposes the product catalogue.
 *
 * Clients query this endpoint to display available items to purchase.
 * The price returned here is for display; during checkout the client sends
 * only the productCode and the backend reads the price directly from the database.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
@Tag(name = "Products", description = "Product catalogue and pricing")
public class ProductController {

    private final ProductRepository productRepository;

    @Operation(summary = "List all active products in the catalogue")
    @GetMapping
    public ResponseEntity<ApiResponse<List<ProductResponse>>> listActiveProducts() {
        List<ProductResponse> products = productRepository.findAllSellable().stream()
                .map(ProductResponse::from).toList();
        return ResponseEntity.ok(ApiResponse.success(products));
    }

    @Operation(summary = "Get a single product by code")
    @GetMapping("/{productCode}")
    public ResponseEntity<ApiResponse<ProductResponse>> getByProductCode(@PathVariable String productCode) {
        ProductResponse product = productRepository.findSellableByProductCode(productCode)
                .map(ProductResponse::from)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + productCode));
        return ResponseEntity.ok(ApiResponse.success(product));
    }
}
