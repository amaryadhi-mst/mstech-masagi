-- =============================================================================
-- RANCANGAN DATABASE — Langganan & Akses Pembelajaran MSTech Masagi
-- Versi        : 1.0 (rancangan, BELUM dijalankan di database aktif)
-- Tanggal      : 22 Desember 2026
-- Dialek       : MySQL 8 / MariaDB (InnoDB, utf8mb4)
-- Sifat        : ADDITIVE — hanya membuat tabel baru, tidak mengubah tabel lama.
--
-- Catatan konvensi:
--   * Nama tabel snake_case, nama kolom camelCase (mengikuti drizzle/schema.ts).
--   * Semua ID memakai INT signed agar cocok dengan users.id dan tabel konten.
--   * Semua nilai uang adalah rupiah bulat (INT), tanpa desimal.
--   * TIMESTAMP disimpan dalam UTC oleh MySQL; tampilan menggunakan Asia/Jakarta.
--   * `NULL` pada accessDurationDays/expiresAt berarti PERMANEN.
--   * resourceId = 0 dipakai sentinel untuk resourceType = 'all'.
--   * resourceType/resourceId bersifat polimorfik (tidak bisa FK ke banyak tabel);
--     validasi keberadaan resource dilakukan di application layer.
-- =============================================================================

-- 1) Katalog produk ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS `products` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `code` VARCHAR(64) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `slug` VARCHAR(180) NOT NULL,
  `description` TEXT NULL,
  `productType` ENUM('single', 'bundle', 'all_access') NOT NULL DEFAULT 'single',
  `price` INT NOT NULL DEFAULT 0,
  `accessDurationDays` INT NULL COMMENT 'NULL = permanen',
  `isActive` BOOLEAN NOT NULL DEFAULT TRUE,
  `isPublic` BOOLEAN NOT NULL DEFAULT TRUE,
  `sortOrder` INT NOT NULL DEFAULT 0,
  `createdBy` INT NULL,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `products_code_unique` (`code`),
  UNIQUE KEY `products_slug_unique` (`slug`),
  KEY `idx_products_catalog` (`isActive`, `isPublic`, `productType`, `sortOrder`),
  CONSTRAINT `fk_products_created_by` FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2) Cakupan yang didapat pembeli produk --------------------------------------
CREATE TABLE IF NOT EXISTS `product_grants` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `productId` INT NOT NULL,
  `resourceType` ENUM(
    'all', 'level', 'lesson', 'assessment', 'video', 'material',
    'extra_exercise', 'other_subject', 'teacher_exercise'
  ) NOT NULL,
  `resourceId` INT NOT NULL DEFAULT 0,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_product_grants_resource` (`productId`, `resourceType`, `resourceId`),
  KEY `idx_product_grants_lookup` (`resourceType`, `resourceId`),
  CONSTRAINT `fk_product_grants_product` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3) Rekening bank tujuan transfer manual -------------------------------------
CREATE TABLE IF NOT EXISTS `bank_accounts` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `bankName` VARCHAR(100) NOT NULL,
  `accountNumber` VARCHAR(50) NOT NULL,
  `accountHolder` VARCHAR(150) NOT NULL,
  `branch` VARCHAR(150) NULL,
  `notes` VARCHAR(255) NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT TRUE,
  `sortOrder` INT NOT NULL DEFAULT 0,
  `createdBy` INT NULL,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bank_accounts_bank_number_unique` (`bankName`, `accountNumber`),
  KEY `idx_bank_accounts_active` (`isActive`, `sortOrder`),
  CONSTRAINT `fk_bank_accounts_created_by` FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4) Pesanan ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `orderNo` VARCHAR(32) NOT NULL,
  `userId` INT NOT NULL,
  `status` ENUM(
    'pending_payment', 'payment_review', 'rejected', 'approved', 'cancelled', 'expired'
  ) NOT NULL DEFAULT 'pending_payment',
  `subtotal` INT NOT NULL,
  `discountTotal` INT NOT NULL DEFAULT 0,
  `total` INT NOT NULL,
  `buyerNote` VARCHAR(500) NULL,
  `expiresAt` TIMESTAMP NULL,
  `paymentSubmittedAt` TIMESTAMP NULL,
  `reviewedAt` TIMESTAMP NULL,
  `reviewedBy` INT NULL,
  `rejectionReason` VARCHAR(500) NULL,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `orders_orderNo_unique` (`orderNo`),
  KEY `idx_orders_user_created` (`userId`, `createdAt`),
  KEY `idx_orders_status_submitted` (`status`, `paymentSubmittedAt`),
  KEY `idx_orders_status_expires` (`status`, `expiresAt`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_orders_reviewer` FOREIGN KEY (`reviewedBy`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5) Item pesanan + snapshot produk saat dibeli -------------------------------
CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `orderId` INT NOT NULL,
  `productId` INT NOT NULL,
  `productName` VARCHAR(150) NOT NULL,
  `productType` ENUM('single', 'bundle', 'all_access') NOT NULL,
  `unitPrice` INT NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `lineTotal` INT NOT NULL,
  `accessDurationDays` INT NULL COMMENT 'Snapshot durasi; NULL = permanen',
  `grantSnapshot` JSON NOT NULL COMMENT 'Salinan cakupan saat checkout: [{"resourceType":"level","resourceId":1}] atau [{"resourceType":"all","resourceId":0}]',
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_items_order` (`orderId`),
  KEY `idx_order_items_product` (`productId`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_items_product` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6) Bukti pembayaran yang diunggah pengguna (disimpan privat) ----------------
CREATE TABLE IF NOT EXISTS `payment_proofs` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `orderId` INT NOT NULL,
  `uploadedBy` INT NOT NULL,
  `storageKey` VARCHAR(500) NOT NULL COMMENT 'Object key di storage privat; JANGAN simpan URL publik',
  `originalName` VARCHAR(255) NOT NULL,
  `mimeType` VARCHAR(100) NOT NULL,
  `fileSize` INT NOT NULL,
  `checksumSha256` CHAR(64) NULL,
  `senderName` VARCHAR(150) NULL,
  `note` VARCHAR(500) NULL,
  `uploadedAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_payment_proofs_order_time` (`orderId`, `uploadedAt`),
  KEY `idx_payment_proofs_uploader` (`uploadedBy`),
  CONSTRAINT `fk_payment_proofs_order` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_payment_proofs_uploader` FOREIGN KEY (`uploadedBy`) REFERENCES `users`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7) Jejak audit semua perubahan status pesanan -------------------------------
CREATE TABLE IF NOT EXISTS `order_events` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `orderId` INT NOT NULL,
  `fromStatus` VARCHAR(32) NULL,
  `toStatus` VARCHAR(32) NOT NULL,
  `actorRole` ENUM('user', 'admin', 'system') NOT NULL,
  `actorId` INT NULL,
  `proofId` INT NULL,
  `note` VARCHAR(500) NULL,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_events_order_time` (`orderId`, `createdAt`),
  KEY `idx_order_events_actor` (`actorId`),
  CONSTRAINT `fk_order_events_order` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_events_actor` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_order_events_proof` FOREIGN KEY (`proofId`) REFERENCES `payment_proofs`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8) Enrollment: pemberian akses ke satu pengguna -----------------------------
--    Header enrollment; rincian cakupan ada di enrollment_grants (snapshot).
CREATE TABLE IF NOT EXISTS `enrollments` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `userId` INT NOT NULL,
  `productId` INT NULL COMMENT 'Diisi jika berasal dari produk; NULL untuk grant konten langsung',
  `orderItemId` INT NULL COMMENT 'Diisi jika berasal dari pembelian yang disetujui',
  `source` ENUM('purchase', 'admin_grant', 'migration', 'promo') NOT NULL,
  `grantedBy` INT NULL COMMENT 'Admin pemberi untuk source admin_grant/promo',
  `startsAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expiresAt` TIMESTAMP NULL COMMENT 'NULL = permanen',
  `revokedAt` TIMESTAMP NULL,
  `revokedBy` INT NULL,
  `revokeReason` VARCHAR(500) NULL,
  `note` VARCHAR(500) NULL COMMENT 'Catatan internal admin / referensi migrasi',
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `enrollments_orderItem_unique` (`orderItemId`),
  KEY `idx_enrollments_user_active` (`userId`, `revokedAt`, `startsAt`, `expiresAt`),
  KEY `idx_enrollments_product` (`productId`),
  KEY `idx_enrollments_source` (`source`),
  CONSTRAINT `fk_enrollments_user` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_enrollments_product` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_enrollments_order_item` FOREIGN KEY (`orderItemId`) REFERENCES `order_items`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_enrollments_granted_by` FOREIGN KEY (`grantedBy`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_enrollments_revoked_by` FOREIGN KEY (`revokedBy`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9) Snapshot cakupan milik setiap enrollment ---------------------------------
--    Disalin dari product_grants saat enrollment dibuat, sehingga perubahan
--    katalog setelahnya TIDAK mengubah hak pengguna yang sudah ada.
CREATE TABLE IF NOT EXISTS `enrollment_grants` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `enrollmentId` INT NOT NULL,
  `resourceType` ENUM(
    'all', 'level', 'lesson', 'assessment', 'video', 'material',
    'extra_exercise', 'other_subject', 'teacher_exercise'
  ) NOT NULL,
  `resourceId` INT NOT NULL DEFAULT 0,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_enrollment_grants_resource` (`enrollmentId`, `resourceType`, `resourceId`),
  KEY `idx_enrollment_grants_lookup` (`resourceType`, `resourceId`),
  CONSTRAINT `fk_enrollment_grants_enrollment` FOREIGN KEY (`enrollmentId`) REFERENCES `enrollments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- CONTOH SEED (opsional — jalankan setelah admin & ID nyata tersedia)
-- =============================================================================
-- Rekening tujuan (ganti nomor dengan data resmi):
-- INSERT INTO `bank_accounts` (`bankName`, `accountNumber`, `accountHolder`, `notes`, `sortOrder`)
-- VALUES ('BCA', '0000000000', 'PT Menara Sains dan Teknologi', 'Cantumkan nomor pesanan di berita transfer', 1);
--
-- Produk all-access 30 hari:
-- INSERT INTO `products` (`code`, `name`, `slug`, `description`, `productType`, `price`, `accessDurationDays`, `sortOrder`)
-- VALUES ('all-access-30d', 'All-Access 30 Hari', 'all-access-30-hari', 'Akses semua level, latihan, ujian, video, dan materi selama 30 hari.', 'all_access', 49000, 30, 1);
-- SET @allAccessId = LAST_INSERT_ID();
-- INSERT INTO `product_grants` (`productId`, `resourceType`, `resourceId`) VALUES (@allAccessId, 'all', 0);
--
-- Produk satu level (ganti @levelId dengan ID dari tabel levels):
-- INSERT INTO `products` (`code`, `name`, `slug`, `productType`, `price`, `accessDurationDays`)
-- VALUES ('level-tk1-permanent', 'Level TK1 - Mengenal Angka', 'level-tk1', 'single', 25000, NULL);
-- SET @levelProductId = LAST_INSERT_ID();
-- INSERT INTO `product_grants` (`productId`, `resourceType`, `resourceId`) VALUES (@levelProductId, 'level', @levelId);
