package com.paysphere.merchant;

import com.paysphere.common.response.ApiResponse;
import com.paysphere.merchant.MerchantApiKeyService.Created;
import com.paysphere.merchant.MerchantApiKeyService.Metadata;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/merchant-api-keys")
@RequiredArgsConstructor
public class MerchantApiKeyController {

    private final MerchantApiKeyService service;

    @PostMapping
    public ResponseEntity<ApiResponse<Created>> create() {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(service.create()));
    }

    @GetMapping
    public ApiResponse<List<Metadata>> list() {
        return ApiResponse.success(service.list());
    }

    @PostMapping("/{id}/revoke")
    public ApiResponse<Metadata> revoke(@PathVariable UUID id) {
        return ApiResponse.success(service.revoke(id));
    }
}
