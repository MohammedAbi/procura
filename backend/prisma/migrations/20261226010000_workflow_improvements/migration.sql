-- AlterTable
ALTER TABLE `Shipment` ADD COLUMN `purpose` VARCHAR(40) NOT NULL DEFAULT 'Other';

-- CreateTable
CREATE TABLE `ApprovalPolicy` (
    `departmentId` INTEGER NOT NULL,
    `primaryId` INTEGER NOT NULL,
    `alternateId` INTEGER NULL,
    `delegateId` INTEGER NULL,
    `until` DATE NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `active` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`departmentId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderFile` (
    `id` CHAR(36) NOT NULL,
    `orderId` INTEGER NOT NULL,
    `uploadedById` INTEGER NOT NULL,
    `category` VARCHAR(40) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `size` INTEGER NOT NULL,
    `content` MEDIUMBLOB NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deletedAt` DATETIME(3) NULL,

    INDEX `OrderFile_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ApprovalPolicy` ADD CONSTRAINT `ApprovalPolicy_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalPolicy` ADD CONSTRAINT `ApprovalPolicy_primaryId_fkey` FOREIGN KEY (`primaryId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalPolicy` ADD CONSTRAINT `ApprovalPolicy_alternateId_fkey` FOREIGN KEY (`alternateId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalPolicy` ADD CONSTRAINT `ApprovalPolicy_delegateId_fkey` FOREIGN KEY (`delegateId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderFile` ADD CONSTRAINT `OrderFile_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderFile` ADD CONSTRAINT `OrderFile_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

