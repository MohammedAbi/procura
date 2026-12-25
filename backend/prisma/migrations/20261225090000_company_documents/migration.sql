CREATE TABLE ApplicationSetting (
  section VARCHAR(32) NOT NULL PRIMARY KEY,
  value JSON NOT NULL,
  version INT NOT NULL DEFAULT 1,
  updatedAt DATETIME(3) NULL,
  updatedById INT NULL,
  CONSTRAINT ApplicationSetting_updatedById_fkey FOREIGN KEY (updatedById) REFERENCES User(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO ApplicationSetting(section,value) VALUES
('company', JSON_OBJECT(
  'name','Fjordvik Laboratory Services AS','organization','','vatNumber','',
  'address','Prøveveien 12','postalCode','4021','city','Stavanger','country','Norway',
  'email','','telephone','','website','','logo',NULL,
  'locations',JSON_ARRAY(JSON_OBJECT('label','Receiving dock','address','Prøveveien 12, Gate B, 4021 Stavanger, Norway'))
)),
('documents', JSON_OBJECT(
  'language','nb',
  'en',JSON_OBJECT('title','Purchase Order','message','Please confirm receipt and expected delivery date.','footer','','subject','Purchase order','body','Please find our purchase order attached.'),
  'nb',JSON_OBJECT('title','Innkjøpsordre','message','Vennligst bekreft mottak og forventet leveringsdato.','footer','','subject','Innkjøpsordre','body','Vedlagt finner dere vår innkjøpsordre.')
));
INSERT INTO Permission(code) VALUES ('settings.manage');
INSERT INTO RolePermission(roleId,permissionId)
 SELECT r.id,p.id FROM `Role` r CROSS JOIN Permission p
 WHERE r.name='ADMINISTRATOR' AND p.code='settings.manage';
