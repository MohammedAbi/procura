-- AlterTable
ALTER TABLE `AuditLog` ADD COLUMN `detail` JSON NULL,
    ADD COLUMN `orderId` INTEGER NULL,
    ADD COLUMN `status` ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'RECEIVED', 'CANCELLED') NULL;

-- CreateTable
CREATE TABLE `DocumentSequence` (
    `documentType` VARCHAR(24) NOT NULL,
    `value` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`documentType`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Supplier` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `Supplier_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExchangeRate` (
    `currency` ENUM('NOK', 'GBP', 'USD', 'EUR', 'DKK', 'SEK') NOT NULL,
    `day` DATE NOT NULL,
    `rate` DECIMAL(12, 6) NOT NULL,

    PRIMARY KEY (`currency`, `day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrder` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sequence` INTEGER NOT NULL,
    `orderNumber` VARCHAR(20) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `creatorId` INTEGER NOT NULL,
    `updatedById` INTEGER NOT NULL,
    `approverId` INTEGER NULL,
    `approvedAt` DATETIME(3) NULL,
    `cancellation` TEXT NULL,
    `correction` TEXT NULL,
    `departmentId` INTEGER NULL,
    `supplierId` INTEGER NULL,
    `category` VARCHAR(120) NOT NULL DEFAULT '',
    `description` TEXT NOT NULL,
    `delivery` DATE NULL,
    `details` JSON NOT NULL,
    `currency` ENUM('NOK', 'GBP', 'USD', 'EUR', 'DKK', 'SEK') NOT NULL,
    `rate` DECIMAL(12, 6) NOT NULL,
    `rateDate` DATE NOT NULL,
    `subtotal` DECIMAL(24, 2) NOT NULL,
    `discount` DECIMAL(24, 2) NOT NULL,
    `total` DECIMAL(24, 2) NOT NULL,
    `nok` DECIMAL(28, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PurchaseOrder_sequence_key`(`sequence`),
    UNIQUE INDEX `PurchaseOrder_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `PurchaseOrder_requestId_key`(`requestId`),
    INDEX `PurchaseOrder_status_sequence_idx`(`status`, `sequence`),
    INDEX `PurchaseOrder_creatorId_status_idx`(`creatorId`, `status`),
    INDEX `PurchaseOrder_departmentId_status_idx`(`departmentId`, `status`),
    INDEX `PurchaseOrder_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderJobReference` (
    `orderId` INTEGER NOT NULL,
    `job` VARCHAR(80) NOT NULL,

    INDEX `PurchaseOrderJobReference_job_idx`(`job`),
    PRIMARY KEY (`orderId`, `job`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderLine` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderId` INTEGER NOT NULL,
    `number` INTEGER NOT NULL,
    `code` VARCHAR(80) NOT NULL,
    `description` TEXT NOT NULL,
    `unit` VARCHAR(40) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `price` DECIMAL(14, 2) NOT NULL,
    `discount` DECIMAL(5, 2) NOT NULL,
    `total` DECIMAL(24, 2) NOT NULL,
    `package` VARCHAR(80) NOT NULL,
    `comment` TEXT NOT NULL,
    `received` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `cancelled` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PurchaseOrderLine_orderId_number_key`(`orderId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderReceipt` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `batchId` CHAR(36) NOT NULL,
    `lineId` INTEGER NOT NULL,
    `actorId` INTEGER NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `date` DATE NOT NULL,
    `comment` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PurchaseOrderReceipt_lineId_idx`(`lineId`),
    UNIQUE INDEX `PurchaseOrderReceipt_batchId_lineId_key`(`batchId`, `lineId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderReceiptReversal` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `receiptId` INTEGER NOT NULL,
    `actorId` INTEGER NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `reason` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PurchaseOrderReceiptReversal_receiptId_idx`(`receiptId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `AuditLog_orderId_createdAt_idx` ON `AuditLog`(`orderId`, `createdAt`);

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_creatorId_fkey` FOREIGN KEY (`creatorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_approverId_fkey` FOREIGN KEY (`approverId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrderJobReference` ADD CONSTRAINT `PurchaseOrderJobReference_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrderLine` ADD CONSTRAINT `PurchaseOrderLine_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrderReceipt` ADD CONSTRAINT `PurchaseOrderReceipt_lineId_fkey` FOREIGN KEY (`lineId`) REFERENCES `PurchaseOrderLine`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrderReceipt` ADD CONSTRAINT `PurchaseOrderReceipt_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrderReceiptReversal` ADD CONSTRAINT `PurchaseOrderReceiptReversal_receiptId_fkey` FOREIGN KEY (`receiptId`) REFERENCES `PurchaseOrderReceipt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseOrderReceiptReversal` ADD CONSTRAINT `PurchaseOrderReceiptReversal_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


INSERT INTO `DocumentSequence` (`documentType`, `value`) VALUES ('PO', 0);
ALTER TABLE `PurchaseOrderLine` ADD CONSTRAINT `line_amounts` CHECK (`quantity` > 0 AND `price` >= 0 AND `discount` BETWEEN 0 AND 100 AND `received` BETWEEN 0 AND `quantity`);
ALTER TABLE `PurchaseOrderReceipt` ADD CONSTRAINT `positive_receipt` CHECK (`quantity` > 0);
ALTER TABLE `PurchaseOrderReceiptReversal` ADD CONSTRAINT `positive_reversal` CHECK (`quantity` > 0);
