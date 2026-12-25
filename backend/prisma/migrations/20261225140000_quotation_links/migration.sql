-- AlterTable
ALTER TABLE `PurchaseOrder` ADD COLUMN `customerQuotationId` INTEGER NULL;

-- AlterTable
ALTER TABLE `Quotation` ADD COLUMN `limsJobs` TEXT NULL;

-- CreateIndex
CREATE INDEX `PurchaseOrder_customerQuotationId_idx` ON `PurchaseOrder`(`customerQuotationId`);

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_customerQuotationId_fkey` FOREIGN KEY (`customerQuotationId`) REFERENCES `Quotation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

