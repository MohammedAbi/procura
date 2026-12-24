-- Procura local test database. Connect to 127.0.0.1 on port 33316.
SELECT @@port AS server_port, CURRENT_USER() AS connected_as;

SELECT (SELECT COUNT(*) FROM procura_test.User) AS users,
       (SELECT COUNT(*) FROM procura_test.Department) AS departments,
       (SELECT COUNT(*) FROM procura_test.Role) AS roles;

SELECT u.username, u.displayName, d.name AS department,
       GROUP_CONCAT(r.name ORDER BY r.name SEPARATOR ', ') AS assigned_roles
FROM procura_test.User u
JOIN procura_test.Department d ON d.id = u.departmentId
JOIN procura_test.UserRole ur ON ur.userId = u.id
JOIN procura_test.Role r ON r.id = ur.roleId
GROUP BY u.id, u.username, u.displayName, d.name
ORDER BY u.username;

SELECT a.createdAt, u.username, a.action
FROM procura_test.AuditLog a
LEFT JOIN procura_test.User u ON u.id = a.actorId
ORDER BY a.id DESC
LIMIT 10;

-- Phase 7. Test orders in numeric PO order.
SELECT po.orderNumber, po.status, u.username AS creator,
       s.name AS supplier, po.description, po.total, po.currency, po.nok, po.version
FROM procura_test.PurchaseOrder po
JOIN procura_test.User u ON u.id = po.creatorId
LEFT JOIN procura_test.Supplier s ON s.id = po.supplierId
ORDER BY po.sequence;

SELECT po.orderNumber, l.number, l.description, l.quantity, l.received,
       IF(l.cancelled, 0, l.quantity - l.received) AS remaining,
       l.cancelled, l.price, l.discount, l.total
FROM procura_test.PurchaseOrderLine l
JOIN procura_test.PurchaseOrder po ON po.id = l.orderId
ORDER BY po.sequence, l.number;

SELECT po.orderNumber, l.number, r.id AS receiptId, r.date, r.quantity,
       COALESCE(SUM(v.quantity), 0) AS reversedQuantity,
       r.quantity - COALESCE(SUM(v.quantity), 0) AS netReceived
FROM procura_test.PurchaseOrderReceipt r
JOIN procura_test.PurchaseOrderLine l ON l.id = r.lineId
JOIN procura_test.PurchaseOrder po ON po.id = l.orderId
LEFT JOIN procura_test.PurchaseOrderReceiptReversal v ON v.receiptId = r.id
GROUP BY po.sequence, po.orderNumber, l.number, r.id, r.date, r.quantity
ORDER BY po.sequence, l.number, r.id;

SELECT po.orderNumber, a.action, a.status, u.username, a.createdAt, a.detail
FROM procura_test.AuditLog a
JOIN procura_test.PurchaseOrder po ON po.id = a.orderId
JOIN procura_test.User u ON u.id = a.actorId
ORDER BY po.sequence, a.id;
