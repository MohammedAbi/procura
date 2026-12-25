ALTER TABLE PurchaseOrderLine
 ADD COLUMN vatCode ENUM('VAT25','VAT15','VAT12','ZERO','EXEMPT','REVERSE25') NULL,
 ADD COLUMN vatAmount DECIMAL(24,2) NULL;
ALTER TABLE PurchaseOrder
 ADD COLUMN vatTotal DECIMAL(24,2) NULL,
 ADD COLUMN reverseVat DECIMAL(24,2) NULL,
 ADD COLUMN grossTotal DECIMAL(24,2) NULL;
INSERT INTO ApplicationSetting(section,value) VALUES ('vat',JSON_OBJECT('defaultCode','VAT25'));
UPDATE ApplicationSetting SET value=JSON_SET(value,'$.language','en'), version=version+1
 WHERE section='documents' AND updatedById IS NULL AND version=1;
