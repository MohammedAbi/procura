ALTER TABLE Department ADD COLUMN version INT NOT NULL DEFAULT 1;

CREATE TABLE CostCentre (
 id INTEGER NOT NULL AUTO_INCREMENT PRIMARY KEY,
 departmentId INTEGER NOT NULL,
 code VARCHAR(200) NOT NULL,
 name VARCHAR(150) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT true,
 version INTEGER NOT NULL DEFAULT 1,
 createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updatedAt DATETIME(3) NOT NULL,
 UNIQUE INDEX CostCentre_departmentId_code_key(departmentId,code),
 CONSTRAINT CostCentre_departmentId_fkey FOREIGN KEY (departmentId) REFERENCES Department(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE PurchaseOrder ADD COLUMN costCentreId INT NULL,
 ADD INDEX PurchaseOrder_costCentreId_idx(costCentreId),
 ADD CONSTRAINT PurchaseOrder_costCentreId_fkey FOREIGN KEY (costCentreId) REFERENCES CostCentre(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep the original code snapshot on each order, including unassigned legacy drafts.
INSERT INTO CostCentre (departmentId,code,name,updatedAt)
SELECT DISTINCT departmentId,TRIM(details->>'$.centre'),LEFT(TRIM(details->>'$.centre'),150),UTC_TIMESTAMP(3)
FROM PurchaseOrder WHERE departmentId IS NOT NULL AND JSON_TYPE(details->'$.centre')='STRING'
 AND TRIM(details->>'$.centre') <> '';

UPDATE PurchaseOrder p JOIN CostCentre c ON p.departmentId=c.departmentId
 AND c.code=TRIM(p.details->>'$.centre') COLLATE utf8mb4_unicode_ci
 SET p.costCentreId=c.id;

INSERT INTO Permission (code) VALUES ('departments.manage');
INSERT INTO RolePermission(roleId,permissionId)
 SELECT r.id,p.id FROM `Role` r CROSS JOIN Permission p
 WHERE r.name='ADMINISTRATOR' AND p.code='departments.manage';
