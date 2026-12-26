ALTER TABLE `User`
  ADD COLUMN `recoveryDigest` BINARY(32) NULL,
  ADD COLUMN `recoveryExpires` DATETIME(3) NULL,
  ADD UNIQUE INDEX `User_recoveryDigest_key` (`recoveryDigest`);
