CREATE TABLE PurchaseOrderPdf (
  id CHAR(36) NOT NULL PRIMARY KEY,
  orderId INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  language CHAR(2) NOT NULL,
  sourceHash CHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  size INTEGER NOT NULL,
  content MEDIUMBLOB NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  generatedById INTEGER NOT NULL,
  UNIQUE INDEX PurchaseOrderPdf_orderId_revision_key(orderId,revision),
  INDEX PurchaseOrderPdf_generatedById_idx(generatedById),
  CONSTRAINT PurchaseOrderPdf_orderId_fkey FOREIGN KEY (orderId) REFERENCES PurchaseOrder(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT PurchaseOrderPdf_generatedById_fkey FOREIGN KEY (generatedById) REFERENCES User(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
