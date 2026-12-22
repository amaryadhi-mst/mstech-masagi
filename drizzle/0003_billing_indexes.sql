CREATE INDEX `idx_bank_accounts_active` ON `bank_accounts` (`isActive`,`sortOrder`);--> statement-breakpoint
CREATE INDEX `idx_enrollment_grants_lookup` ON `enrollment_grants` (`resourceType`,`resourceId`);--> statement-breakpoint
CREATE INDEX `idx_enrollments_user_active` ON `enrollments` (`userId`,`revokedAt`,`startsAt`,`expiresAt`);--> statement-breakpoint
CREATE INDEX `idx_enrollments_product` ON `enrollments` (`productId`);--> statement-breakpoint
CREATE INDEX `idx_enrollments_source` ON `enrollments` (`source`);--> statement-breakpoint
CREATE INDEX `idx_order_events_order_time` ON `order_events` (`orderId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_order_events_actor` ON `order_events` (`actorId`);--> statement-breakpoint
CREATE INDEX `idx_order_items_order` ON `order_items` (`orderId`);--> statement-breakpoint
CREATE INDEX `idx_order_items_product` ON `order_items` (`productId`);--> statement-breakpoint
CREATE INDEX `idx_orders_user_created` ON `orders` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_orders_status_submitted` ON `orders` (`status`,`paymentSubmittedAt`);--> statement-breakpoint
CREATE INDEX `idx_orders_status_expires` ON `orders` (`status`,`expiresAt`);--> statement-breakpoint
CREATE INDEX `idx_payment_proofs_order_time` ON `payment_proofs` (`orderId`,`uploadedAt`);--> statement-breakpoint
CREATE INDEX `idx_payment_proofs_uploader` ON `payment_proofs` (`uploadedBy`);--> statement-breakpoint
CREATE INDEX `idx_product_grants_lookup` ON `product_grants` (`resourceType`,`resourceId`);--> statement-breakpoint
CREATE INDEX `idx_products_catalog` ON `products` (`isActive`,`isPublic`,`productType`,`sortOrder`);