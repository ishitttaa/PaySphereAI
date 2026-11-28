package com.paysphere.product.repository;

import com.paysphere.product.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProductRepository extends JpaRepository<Product, UUID> {

    Optional<Product> findByProductCodeAndActiveTrue(String productCode);
        /** An active product whose merchant is ACTIVE. Used by the storefront; suspended merchants sell nothing new. */
    @Query("select p from Product p where p.productCode = :productCode and p.active = true "
            + "and exists (select m.id from Merchant m where m.id = p.merchantId "
            + "and m.status = com.paysphere.merchant.MerchantStatus.ACTIVE)")
    Optional<Product> findSellableByProductCode(@Param("productCode") String productCode);
    boolean existsByProductCode(String productCode);
}
