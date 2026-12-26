ALTER TABLE `User`
  ADD COLUMN `approvalLimitNok` DECIMAL(14,2) NULL,
  ADD CONSTRAINT `positive_approval_limit` CHECK (`approvalLimitNok` IS NULL OR `approvalLimitNok` > 0);
