CREATE TABLE SupplierPrice (
 id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 supplierId INT NOT NULL,
 productId INT NOT NULL,
 supplierCode VARCHAR(80) NULL,
 unit VARCHAR(40) NOT NULL,
 price DECIMAL(12,2) NOT NULL,
 discount DECIMAL(5,2) NOT NULL DEFAULT 0,
 currency ENUM('NOK','GBP','USD','EUR','DKK','SEK') NOT NULL,
 validFrom DATE NOT NULL,
 validUntil DATE NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 version INT NOT NULL DEFAULT 1,
 replacesId INT NULL,
 createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updatedAt DATETIME(3) NOT NULL,
 UNIQUE INDEX SupplierPrice_replacesId_key(replacesId),
 INDEX SupplierPrice_supplierId_productId_currency_active_validFrom_idx(supplierId,productId,currency,active,validFrom),
 INDEX SupplierPrice_productId_idx(productId),
 CONSTRAINT SupplierPrice_supplierId_fkey FOREIGN KEY(supplierId) REFERENCES Supplier(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT SupplierPrice_productId_fkey FOREIGN KEY(productId) REFERENCES Product(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT SupplierPrice_replacesId_fkey FOREIGN KEY(replacesId) REFERENCES SupplierPrice(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO Permission(code) VALUES ('prices.manage');
INSERT INTO RolePermission(roleId,permissionId)
 SELECT r.id,p.id FROM `Role` r CROSS JOIN Permission p
 WHERE r.name IN ('ADMINISTRATOR','PURCHASING_MANAGER') AND p.code='prices.manage';
