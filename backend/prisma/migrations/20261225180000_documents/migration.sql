-- AlterTable
ALTER TABLE `Quotation` ADD COLUMN `language` CHAR(2) NOT NULL DEFAULT 'en';

-- AlterTable
ALTER TABLE `Shipment` ADD COLUMN `language` CHAR(2) NOT NULL DEFAULT 'en';

-- CreateTable
CREATE TABLE `OrderEmailPreview` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pdfId` CHAR(36) NOT NULL,
    `actorId` INTEGER NOT NULL,
    `recipient` VARCHAR(254) NOT NULL,
    `subject` VARCHAR(255) NOT NULL,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderEmailPreview_pdfId_idx`(`pdfId`),
    INDEX `OrderEmailPreview_actorId_idx`(`actorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShipmentDocument` (
    `shipmentId` INTEGER NOT NULL,
    `version` INTEGER NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `language` CHAR(2) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `content` MEDIUMBLOB NOT NULL,
    `generatedById` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ShipmentDocument_generatedById_idx`(`generatedById`),
    PRIMARY KEY (`shipmentId`, `version`, `kind`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `OrderEmailPreview` ADD CONSTRAINT `OrderEmailPreview_pdfId_fkey` FOREIGN KEY (`pdfId`) REFERENCES `PurchaseOrderPdf`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderEmailPreview` ADD CONSTRAINT `OrderEmailPreview_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShipmentDocument` ADD CONSTRAINT `ShipmentDocument_shipmentId_fkey` FOREIGN KEY (`shipmentId`) REFERENCES `Shipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShipmentDocument` ADD CONSTRAINT `ShipmentDocument_generatedById_fkey` FOREIGN KEY (`generatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

