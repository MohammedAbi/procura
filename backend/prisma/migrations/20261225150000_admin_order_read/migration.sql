INSERT INTO `Permission` (`code`) VALUES ('orders.read.all');

INSERT INTO `RolePermission` (`roleId`, `permissionId`)
SELECT r.id, p.id
FROM `Role` r CROSS JOIN `Permission` p
WHERE r.name = 'ADMINISTRATOR' AND p.code = 'orders.read.all';
