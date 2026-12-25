ALTER TABLE Supplier
 ADD COLUMN invoiceFormat ENUM('UNSPECIFIED','PDF','ELECTRONIC') NOT NULL DEFAULT 'UNSPECIFIED',
 ADD COLUMN invoiceEmail VARCHAR(254) NOT NULL DEFAULT '',
 ADD COLUMN electronicAddress VARCHAR(150) NOT NULL DEFAULT '',
 ADD COLUMN invoiceReference VARCHAR(150) NOT NULL DEFAULT '',
 ADD COLUMN requiresPoNumber BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN updatedAt DATETIME(3) NULL,
 ADD COLUMN updatedById INTEGER NULL,
 ADD CONSTRAINT Supplier_updatedById_fkey FOREIGN KEY (updatedById) REFERENCES User(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only attribute earlier edits where the audit event matches the current version.
UPDATE Supplier s JOIN AuditLog a
 ON a.action IN ('SUPPLIER_CREATE','SUPPLIER_EDIT','SUPPLIER_DEACTIVATE','SUPPLIER_REACTIVATE')
 AND JSON_EXTRACT(a.detail,'$.supplierId') = s.id
 AND JSON_EXTRACT(a.detail,'$.version') = s.version
 SET s.updatedAt = a.createdAt, s.updatedById = a.actorId;
