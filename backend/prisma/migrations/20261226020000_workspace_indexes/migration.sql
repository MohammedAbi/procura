CREATE INDEX `Quotation_current_status_number_idx` ON `Quotation`(`current`, `status`, `number`);

CREATE INDEX `Shipment_status_id_idx` ON `Shipment`(`status`, `id`);
