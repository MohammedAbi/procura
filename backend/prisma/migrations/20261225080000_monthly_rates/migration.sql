ALTER TABLE ExchangeRate ADD COLUMN updatedById INTEGER NULL,
 ADD COLUMN updatedAt DATETIME(3) NULL,
 ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
 ADD CONSTRAINT ExchangeRate_updatedById_fkey FOREIGN KEY (updatedById) REFERENCES User(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE PurchaseOrder MODIFY rate DECIMAL(12,6) NULL, MODIFY rateDate DATE NULL, MODIFY nok DECIMAL(28,2) NULL;
INSERT INTO Permission(code) VALUES ('rates.manage');
INSERT INTO RolePermission(roleId,permissionId)
 SELECT r.id,p.id FROM `Role` r CROSS JOIN Permission p
 WHERE r.name IN ('ADMINISTRATOR','PURCHASING_MANAGER') AND p.code='rates.manage';
