CREATE TABLE `CompanyApproval` (
  `id` INTEGER NOT NULL,
  `version` INTEGER NOT NULL DEFAULT 0,
  `reviewer1` VARCHAR(64) NULL,
  `reviewer2` VARCHAR(64) NULL,
  `reviewer3` VARCHAR(64) NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `company_approval_singleton` CHECK (`id` = 1),
  CONSTRAINT `company_approval_complete` CHECK (
    (`reviewer1` IS NULL AND `reviewer2` IS NULL AND `reviewer3` IS NULL)
    OR (`reviewer1` IS NOT NULL AND `reviewer2` IS NOT NULL AND `reviewer3` IS NOT NULL
      AND `reviewer1` <> `reviewer2` AND `reviewer1` <> `reviewer3` AND `reviewer2` <> `reviewer3`)
  )
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `CompanyApproval` (`id`) VALUES (1);
