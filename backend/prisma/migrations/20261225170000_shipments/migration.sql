-- AlterTable
ALTER TABLE `AuditLog` ADD COLUMN `shipmentId` INTEGER NULL;

-- CreateTable
CREATE TABLE `Shipment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(24) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('DRAFT', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `creatorId` INTEGER NOT NULL,
    `departmentId` INTEGER NOT NULL,
    `orderId` INTEGER NULL,
    `sender` VARCHAR(200) NOT NULL,
    `senderAddress` VARCHAR(600) NOT NULL,
    `company` VARCHAR(150) NOT NULL,
    `contact` VARCHAR(150) NOT NULL,
    `address` VARCHAR(300) NOT NULL,
    `postalCode` VARCHAR(24) NOT NULL,
    `city` VARCHAR(100) NOT NULL,
    `country` VARCHAR(100) NOT NULL,
    `telephone` VARCHAR(50) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `carrier` VARCHAR(100) NOT NULL,
    `method` VARCHAR(100) NOT NULL,
    `tracking` VARCHAR(150) NOT NULL,
    `shippingDate` DATE NULL,
    `expected` DATE NULL,
    `delivered` DATE NULL,
    `description` VARCHAR(500) NOT NULL,
    `handling` VARCHAR(500) NOT NULL,
    `lims` VARCHAR(300) NOT NULL,
    `comments` TEXT NOT NULL,
    `reason` VARCHAR(1000) NULL,
    `cost` DECIMAL(14, 2) NULL,
    `currency` ENUM('NOK', 'GBP', 'USD', 'EUR', 'DKK', 'SEK') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Shipment_number_key`(`number`),
    UNIQUE INDEX `Shipment_requestId_key`(`requestId`),
    INDEX `Shipment_status_creatorId_idx`(`status`, `creatorId`),
    INDEX `Shipment_departmentId_idx`(`departmentId`),
    INDEX `Shipment_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShipmentPackage` (
    `shipmentId` INTEGER NOT NULL,
    `position` INTEGER NOT NULL,
    `description` VARCHAR(300) NOT NULL,
    `sampleId` VARCHAR(150) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `length` DECIMAL(8, 2) NULL,
    `width` DECIMAL(8, 2) NULL,
    `height` DECIMAL(8, 2) NULL,
    `weight` DECIMAL(10, 3) NULL,
    `unit` VARCHAR(2) NOT NULL,
    `reference` VARCHAR(100) NOT NULL,

    PRIMARY KEY (`shipmentId`, `position`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShipmentFile` (
    `id` CHAR(36) NOT NULL,
    `shipmentId` INTEGER NOT NULL,
    `uploadedById` INTEGER NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `size` INTEGER NOT NULL,
    `content` MEDIUMBLOB NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ShipmentFile_shipmentId_idx`(`shipmentId`),
    INDEX `ShipmentFile_uploadedById_idx`(`uploadedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `AuditLog_shipmentId_createdAt_idx` ON `AuditLog`(`shipmentId`, `createdAt`);

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_shipmentId_fkey` FOREIGN KEY (`shipmentId`) REFERENCES `Shipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Shipment` ADD CONSTRAINT `Shipment_creatorId_fkey` FOREIGN KEY (`creatorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Shipment` ADD CONSTRAINT `Shipment_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Shipment` ADD CONSTRAINT `Shipment_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShipmentPackage` ADD CONSTRAINT `ShipmentPackage_shipmentId_fkey` FOREIGN KEY (`shipmentId`) REFERENCES `Shipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShipmentFile` ADD CONSTRAINT `ShipmentFile_shipmentId_fkey` FOREIGN KEY (`shipmentId`) REFERENCES `Shipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShipmentFile` ADD CONSTRAINT `ShipmentFile_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO DocumentSequence (documentType,value) VALUES ('SH',0);
