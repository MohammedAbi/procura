CREATE TABLE Product (
 id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 code VARCHAR(80) NOT NULL,
 name VARCHAR(150) NOT NULL,
 description VARCHAR(1000) NOT NULL DEFAULT '',
 type ENUM('PRODUCT','SERVICE','LABORATORY_ANALYSIS','SHIPPING','OTHER') NOT NULL,
 category VARCHAR(120) NOT NULL,
 unit VARCHAR(40) NOT NULL,
 method VARCHAR(150) NOT NULL DEFAULT '',
 active BOOLEAN NOT NULL DEFAULT TRUE,
 version INT NOT NULL DEFAULT 1,
 createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updatedAt DATETIME(3) NOT NULL,
 UNIQUE INDEX Product_code_key (code)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE SupplierProduct (
 supplierId INT NOT NULL,
 productId INT NOT NULL,
 supplierCode VARCHAR(80) NULL,
 PRIMARY KEY(supplierId,productId),
 UNIQUE INDEX SupplierProduct_supplierId_supplierCode_key (supplierId,supplierCode),
 INDEX SupplierProduct_productId_idx (productId),
 CONSTRAINT SupplierProduct_productId_fkey FOREIGN KEY(productId) REFERENCES Product(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT SupplierProduct_supplierId_fkey FOREIGN KEY(supplierId) REFERENCES Supplier(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO Permission (code) VALUES ('products.manage');
INSERT INTO RolePermission(roleId,permissionId)
 SELECT r.id,p.id FROM `Role` r CROSS JOIN Permission p
 WHERE r.name IN ('ADMINISTRATOR','PURCHASING_MANAGER') AND p.code='products.manage';
