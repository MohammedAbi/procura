-- CreateTable
CREATE TABLE `Customer` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `organization` VARCHAR(50) NULL,
    `limsReference` VARCHAR(100) NULL,
    `address` VARCHAR(300) NOT NULL,
    `postalCode` VARCHAR(20) NOT NULL,
    `city` VARCHAR(100) NOT NULL,
    `country` VARCHAR(100) NOT NULL,
    `telephone` VARCHAR(40) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `website` VARCHAR(500) NOT NULL,
    `vatRegistered` ENUM('UNKNOWN', 'YES', 'NO') NOT NULL,
    `vatNumber` VARCHAR(50) NOT NULL,
    `invoiceFormat` ENUM('UNSPECIFIED', 'PDF', 'ELECTRONIC') NOT NULL,
    `invoiceAddress` VARCHAR(500) NOT NULL,
    `invoiceEmail` VARCHAR(254) NOT NULL,
    `electronicAddress` VARCHAR(150) NOT NULL,
    `invoiceReference` VARCHAR(150) NOT NULL,
    `currency` ENUM('NOK', 'GBP', 'USD', 'EUR', 'DKK', 'SEK') NOT NULL,
    `paymentTerms` VARCHAR(120) NOT NULL,
    `requiresPoNumber` BOOLEAN NOT NULL,
    `contacts` JSON NOT NULL,
    `addresses` JSON NOT NULL,
    `comments` TEXT NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdById` INTEGER NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    `updatedById` INTEGER NOT NULL,

    UNIQUE INDEX `Customer_name_key`(`name`),
    UNIQUE INDEX `Customer_organization_key`(`organization`),
    UNIQUE INDEX `Customer_limsReference_key`(`limsReference`),
    INDEX `Customer_active_name_idx`(`active`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Customer` ADD CONSTRAINT `Customer_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Customer` ADD CONSTRAINT `Customer_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT IGNORE INTO Permission (code) VALUES ('customers.manage');
INSERT IGNORE INTO RolePermission (roleId, permissionId)
SELECT r.id,p.id FROM `Role` r CROSS JOIN Permission p
WHERE r.name IN ('SALES','ADMINISTRATOR') AND p.code='customers.manage';
