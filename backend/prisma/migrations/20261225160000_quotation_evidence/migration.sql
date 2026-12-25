ALTER TABLE Quotation
 ADD COLUMN acceptanceDate DATE NULL,
 ADD COLUMN confirmationReference VARCHAR(150) NULL;

CREATE TABLE QuotationAttachment (
 id CHAR(36) NOT NULL PRIMARY KEY,
 quotationId INTEGER NOT NULL,
 uploadedById INTEGER NOT NULL,
 name VARCHAR(180) NOT NULL,
 size INTEGER NOT NULL,
 content MEDIUMBLOB NOT NULL,
 createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX QuotationAttachment_quotationId_idx(quotationId),
 INDEX QuotationAttachment_uploadedById_idx(uploadedById),
 CONSTRAINT QuotationAttachment_quotationId_fkey FOREIGN KEY(quotationId) REFERENCES Quotation(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT QuotationAttachment_uploadedById_fkey FOREIGN KEY(uploadedById) REFERENCES User(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
