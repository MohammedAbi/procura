-- CreateTable
CREATE TABLE `Quotation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(24) NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `current` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('DRAFT', 'SENT', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `creatorId` INTEGER NOT NULL,
    `customerId` INTEGER NOT NULL,
    `customerName` VARCHAR(150) NOT NULL,
    `departmentId` INTEGER NOT NULL,
    `contact` VARCHAR(150) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `address` VARCHAR(500) NOT NULL,
    `reference` VARCHAR(150) NOT NULL,
    `issued` DATE NOT NULL,
    `validUntil` DATE NOT NULL,
    `turnaround` VARCHAR(120) NOT NULL,
    `terms` VARCHAR(120) NOT NULL,
    `currency` ENUM('NOK', 'GBP', 'USD', 'EUR', 'DKK', 'SEK') NOT NULL,
    `description` TEXT NOT NULL,
    `comments` TEXT NOT NULL,
    `reason` TEXT NOT NULL,
    `total` DECIMAL(24, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Quotation_current_status_validUntil_idx`(`current`, `status`, `validUntil`),
    UNIQUE INDEX `Quotation_number_revision_key`(`number`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QuotationLine` (
    `quotationId` INTEGER NOT NULL,
    `position` INTEGER NOT NULL,
    `code` VARCHAR(80) NOT NULL,
    `analysis` VARCHAR(200) NOT NULL,
    `method` VARCHAR(150) NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `quantity` DECIMAL(13, 3) NOT NULL,
    `unit` VARCHAR(40) NOT NULL,
    `price` DECIMAL(12, 2) NOT NULL,
    `discount` DECIMAL(5, 2) NOT NULL,
    `total` DECIMAL(24, 2) NOT NULL,

    PRIMARY KEY (`quotationId`, `position`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QuotationDocument` (
    `quotationId` INTEGER NOT NULL,
    `version` INTEGER NOT NULL,
    `content` LONGBLOB NOT NULL,
    `preview` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`quotationId`, `version`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_creatorId_fkey` FOREIGN KEY (`creatorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuotationLine` ADD CONSTRAINT `QuotationLine_quotationId_fkey` FOREIGN KEY (`quotationId`) REFERENCES `Quotation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuotationDocument` ADD CONSTRAINT `QuotationDocument_quotationId_fkey` FOREIGN KEY (`quotationId`) REFERENCES `Quotation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO DocumentSequence (documentType,value) VALUES ('QT',0);
