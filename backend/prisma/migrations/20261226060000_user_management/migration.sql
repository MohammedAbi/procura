ALTER TABLE `User` ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1;

INSERT INTO `Permission` (`code`) VALUES ('users.manage');
INSERT INTO `RolePermission` (`roleId`, `permissionId`)
SELECT r.id, p.id FROM `Role` r CROSS JOIN `Permission` p
WHERE r.name = 'ADMINISTRATOR' AND p.code = 'users.manage';
