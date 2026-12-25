CREATE TABLE SupplierQuotationFile (
 id CHAR(36) NOT NULL PRIMARY KEY,
 orderId INTEGER NOT NULL,
 uploadedById INTEGER NOT NULL,
 name VARCHAR(180) NOT NULL,
 size INTEGER NOT NULL,
 content MEDIUMBLOB NOT NULL,
 createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX SupplierQuotationFile_orderId_idx(orderId),
 INDEX SupplierQuotationFile_uploadedById_idx(uploadedById),
 CONSTRAINT SupplierQuotationFile_orderId_fkey FOREIGN KEY(orderId) REFERENCES PurchaseOrder(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT SupplierQuotationFile_uploadedById_fkey FOREIGN KEY(uploadedById) REFERENCES User(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
