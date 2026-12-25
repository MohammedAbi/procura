ALTER TABLE `PurchaseOrder`
  ADD COLUMN `requestedApproverId` INTEGER NULL,
  ADD INDEX `PurchaseOrder_requestedApproverId_status_idx` (`requestedApproverId`, `status`),
  ADD CONSTRAINT `PurchaseOrder_requestedApproverId_fkey`
    FOREIGN KEY (`requestedApproverId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
