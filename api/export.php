<?php
require_once 'config.php';
requireAuth();

$branchFilter   = $_GET['branch'] ?? '';
$statusFilter   = $_GET['status'] ?? '';
$date_from      = $_GET['date_from'] ?? '';
$date_to        = $_GET['date_to'] ?? '';
$date_filter_by = $_GET['filter_by'] ?? 'date_received';

if ($_SESSION['role'] === 'BRANCH_MANAGER') $branchFilter = $_SESSION['branch'];

$where = "WHERE 1=1";
$params = [];
$types = "";

if ($branchFilter) { $where .= " AND t.BRANCH=?"; $params[] = $branchFilter; $types .= "s"; }
if ($statusFilter) { $where .= " AND UPPER(TRIM(t.status))=UPPER(TRIM(?))"; $params[] = $statusFilter; $types .= "s"; }

if ($date_from) {
    if ($date_filter_by === 'report_date') {
        $where .= " AND EXISTS (SELECT 1 FROM reports r WHERE r.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)) AND DATE(r.report_date) >= ?)";
    } else {
        $where .= " AND t.`DATE` >= ?";
    }
    $params[] = $date_from; $types .= "s";
}
if ($date_to) {
    if ($date_filter_by === 'report_date') {
        $where .= " AND EXISTS (SELECT 1 FROM reports r WHERE r.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)) AND DATE(r.report_date) <= ?)";
    } else {
        $where .= " AND t.`DATE` <= ?";
    }
    $params[] = $date_to; $types .= "s";
}

// Override content type for Excel download
header("Content-Type: application/vnd.ms-excel");
header("Content-Disposition: attachment; filename=tickets_export_".date('Y-m-d').".xls");
header("Access-Control-Allow-Origin: http://localhost:5173");
header("Access-Control-Allow-Credentials: true");

$sql = "SELECT t.ID, t.`DATE`, t.CLIENT_NAME, t.MACHINE_MODEL, t.MACHINE_CONCERN, t.date_done, t.JT, t.FSE_NAME, t.BRANCH, t.SUPPORT_LEVEL, t.status, t.NOTE FROM tickets t $where ORDER BY t.ID DESC";
$stmt = $conn->prepare($sql);
if ($params) $stmt->bind_param($types, ...$params);
$stmt->execute();
$result = $stmt->get_result();

echo "<table border='1'>";
echo "<tr><th>ID</th><th>Date Received</th><th>Client</th><th>Machine</th><th>Concern</th><th>Service Date</th><th>Job Ticket</th><th>FSE</th><th>Branch</th><th>Support</th><th>Status</th><th>Note</th></tr>";
while ($row = $result->fetch_assoc()) {
    echo "<tr>";
    foreach (['ID','DATE','CLIENT_NAME','MACHINE_MODEL','MACHINE_CONCERN','date_done','JT','FSE_NAME','BRANCH','SUPPORT_LEVEL','status','NOTE'] as $col) {
        echo "<td>" . htmlspecialchars($row[$col] ?? '') . "</td>";
    }
    echo "</tr>";
}
echo "</table>";
