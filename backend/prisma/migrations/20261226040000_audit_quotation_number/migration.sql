ALTER TABLE `AuditLog` ADD COLUMN `quotationNumber` VARCHAR(24) NULL;

-- Preserve the historical event payload and its original revision number.
UPDATE `AuditLog`
SET `quotationNumber` = JSON_UNQUOTE(JSON_EXTRACT(`detail`, '$.number'))
WHERE LEFT(`action`, 10) = 'QUOTATION_'
  AND `orderId` IS NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(`detail`, '$.number')) REGEXP '^QT[0-9]{1,10}$';

CREATE INDEX `AuditLog_quotationNumber_createdAt_idx` ON `AuditLog`(`quotationNumber`, `createdAt`);
