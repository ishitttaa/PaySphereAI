package com.paysphere.product.repository;

import com.paysphere.product.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProductRepository extends JpaRepository<Product, UUID> {

    String SELLABLE_PRODUCTS = "select p from Product p where p.active = true "
            + "and exists (select m.id from Merchant m where m.id = p.merchantId "
            + "and m.status = com.paysphere.merchant.MerchantStatus.ACTIVE)";

    @Query(SELLABLE_PRODUCTS)
    List<Product> findAllSellable();

    @Query(SELLABLE_PRODUCTS + " and p.productCode = :productCode")
    Optional<Product> findSellableByProductCode(@Param("productCode") String productCode);

    boolean existsByProductCode(String productCode);
}
