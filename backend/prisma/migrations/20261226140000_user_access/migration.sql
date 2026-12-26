CREATE TABLE `UserPermission` (
  `userId` INTEGER NOT NULL,
  `permissionId` INTEGER NOT NULL,
  PRIMARY KEY (`userId`, `permissionId`),
  INDEX `UserPermission_permissionId_idx` (`permissionId`),
  CONSTRAINT `UserPermission_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `UserPermission_permissionId_fkey` FOREIGN KEY (`permissionId`) REFERENCES `Permission`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `Permission` (`code`) VALUES ('roles.manage');
INSERT INTO `RolePermission` (`roleId`, `permissionId`)
SELECT r.id, p.id FROM `Role` r CROSS JOIN `Permission` p
WHERE r.name = 'ADMINISTRATOR' AND p.code = 'roles.manage';
