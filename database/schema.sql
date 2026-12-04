CREATE DATABASE IF NOT EXISTS `sakpore_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `sakpore_db`;

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `username` VARCHAR(80) NOT NULL UNIQUE,
  `alias` VARCHAR(40) NULL,
  `name` VARCHAR(100) NOT NULL,
  `role` ENUM('admin', 'super_admin') NOT NULL DEFAULT 'admin',
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_sessions` (
  `token` VARCHAR(80) NOT NULL PRIMARY KEY,
  `admin_id` VARCHAR(32) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_admin_sessions_user` FOREIGN KEY (`admin_id`) REFERENCES `admin_users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_login_attempts` (
  `attempt_key` VARCHAR(120) NOT NULL PRIMARY KEY,
  `failed_attempts` INT NOT NULL DEFAULT 0,
  `locked_until` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `products` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `slug` VARCHAR(160) NOT NULL UNIQUE,
  `sku` VARCHAR(40) NOT NULL UNIQUE,
  `category` VARCHAR(40) NOT NULL,
  `category_label` VARCHAR(60) NOT NULL,
  `price` INT NOT NULL,
  `is_flash_sale` TINYINT(1) NOT NULL DEFAULT 0,
  `flash_sale_price` INT NULL,
  `flash_sale_ends_offset_hours` INT NOT NULL DEFAULT 5,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_preorder` TINYINT(1) NOT NULL DEFAULT 0,
  `is_mitra` TINYINT(1) NOT NULL DEFAULT 0,
  `partner_name` VARCHAR(120) NULL,
  `stock` INT NOT NULL DEFAULT 0,
  `emoji` VARCHAR(16) NOT NULL DEFAULT '🛍️',
  `image_url` VARCHAR(255) NULL,
  `badge_color` VARCHAR(16) NOT NULL DEFAULT '#014530',
  `description` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_variants` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `price_delta` INT NOT NULL DEFAULT 0,
  `stock` INT NOT NULL DEFAULT 0,
  CONSTRAINT `fk_variants_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupons` (
  `code` VARCHAR(32) NOT NULL PRIMARY KEY,
  `type` ENUM('percent', 'fixed') NOT NULL DEFAULT 'percent',
  `value` INT NOT NULL,
  `max_discount` INT NOT NULL DEFAULT 0,
  `min_order` INT NOT NULL DEFAULT 0,
  `label` VARCHAR(160) NOT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `store_settings` (
  `id` TINYINT NOT NULL PRIMARY KEY,
  `brand_name` VARCHAR(40) NOT NULL,
  `full_name` VARCHAR(160) NOT NULL,
  `school_name` VARCHAR(120) NOT NULL,
  `acronym_meaning` TEXT NOT NULL,
  `tagline` TEXT NOT NULL,
  `address` TEXT NOT NULL,
  `phone` VARCHAR(40) NOT NULL,
  `wa_admin` VARCHAR(30) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `website` VARCHAR(160) NOT NULL,
  `operating_hours` VARCHAR(160) NOT NULL,
  `qris_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `qris_mode` ENUM('DYNAMIC_EMV', 'STATIC_IMAGE') NOT NULL DEFAULT 'DYNAMIC_EMV',
  `base_static_qris` TEXT NOT NULL,
  `qris_merchant_name` VARCHAR(40) NOT NULL,
  `qris_merchant_city` VARCHAR(40) NOT NULL,
  `qris_nmid` VARCHAR(40) NOT NULL,
  `qris_acquirer` VARCHAR(60) NOT NULL,
  `qris_postal_code` VARCHAR(10) NOT NULL,
  `qris_expiry_minutes` INT NOT NULL DEFAULT 15,
  `qris_static_image_url` VARCHAR(255) NULL,
  `cod_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `cod_max_order_total` INT NOT NULL DEFAULT 1000000,
  `cod_max_cash_nominal` INT NOT NULL DEFAULT 5000000,
  `courier_fee_pekalongan` INT NOT NULL DEFAULT 5000,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `order_code` VARCHAR(32) NOT NULL UNIQUE,
  `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  `payment_status` VARCHAR(32) NOT NULL DEFAULT 'UNPAID',
  `customer_name` VARCHAR(100) NOT NULL,
  `customer_phone` VARCHAR(24) NOT NULL,
  `fulfillment_type` VARCHAR(32) NOT NULL,
  `fulfillment_label` VARCHAR(80) NOT NULL,
  `destination_detail` VARCHAR(255) NOT NULL,
  `customer_notes` VARCHAR(255) NOT NULL DEFAULT '',
  `payment_method` ENUM('QRIS', 'COD') NOT NULL,
  `payment_method_label` VARCHAR(80) NOT NULL,
  `cash_nominal` INT NULL,
  `change_amount` INT NOT NULL DEFAULT 0,
  `qris_payload` TEXT NULL,
  `qris_ref_code` VARCHAR(40) NOT NULL DEFAULT '',
  `qris_proof_data_url` VARCHAR(255) NULL,
  `coupon_code` VARCHAR(32) NULL,
  `subtotal` INT NOT NULL,
  `discount_amount` INT NOT NULL DEFAULT 0,
  `shipping_fee` INT NOT NULL DEFAULT 0,
  `total_amount` INT NOT NULL,
  `cancel_reason` VARCHAR(255) NULL,
  `timeline_json` LONGTEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `variant_id` VARCHAR(64) NULL,
  `name` VARCHAR(120) NOT NULL,
  `variant_name` VARCHAR(80) NULL,
  `emoji` VARCHAR(16) NOT NULL DEFAULT '🛍️',
  `unit_price` INT NOT NULL,
  `quantity` INT NOT NULL,
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
