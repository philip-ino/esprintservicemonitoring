<?php
require_once 'config.php';
requireAuth();

$method = $_SERVER['REQUEST_METHOD'];

// Helper: get the report key — JT if set, otherwise "T-{ticket_id}"
function reportKey($ticket) {
    return !empty($ticket['JT']) ? $ticket['JT'] : 'T-' . $ticket['ID'];
}

if ($method === 'GET') {
    $ticket_id = (int)($_GET['ticket_id'] ?? 0);
    if (!$ticket_id) respond(["error" => "ticket_id required"], 400);

    $ts = $conn->prepare("SELECT * FROM tickets WHERE ID=?");
    $ts->bind_param("i", $ticket_id);
    $ts->execute();
    $ticket = $ts->get_result()->fetch_assoc();
    if (!$ticket) respond(["error" => "Ticket not found"], 404);

    $reports = [];
    $tableCheck = $conn->query("SHOW TABLES LIKE 'reports'");
    if ($tableCheck->num_rows > 0) {
        $key = reportKey($ticket);
        $rs = $conn->prepare("SELECT id, day_number, report_details, report_date FROM reports WHERE JT=? ORDER BY day_number ASC");
        $rs->bind_param("s", $key);
        $rs->execute();
        $reports = $rs->get_result()->fetch_all(MYSQLI_ASSOC);
    }

    respond(["ticket" => $ticket, "reports" => $reports]);
}

if ($method === 'POST') {
    $b          = json_decode(file_get_contents("php://input"), true);
    $ticket_id  = (int)($b['ticket_id'] ?? 0);
    $details    = trim($b['report_details'] ?? '');

    if (!$ticket_id || !$details) respond(["error" => "ticket_id and report_details required"], 400);

    // Fetch ticket to get the correct key
    $ts = $conn->prepare("SELECT ID, JT FROM tickets WHERE ID=?");
    $ts->bind_param("i", $ticket_id);
    $ts->execute();
    $ticket = $ts->get_result()->fetch_assoc();
    if (!$ticket) respond(["error" => "Ticket not found"], 404);

    $key = reportKey($ticket);

    // Ensure reports table exists
    $tableCheck = $conn->query("SHOW TABLES LIKE 'reports'");
    if ($tableCheck->num_rows === 0) {
        $conn->query("CREATE TABLE reports (
            id INT AUTO_INCREMENT PRIMARY KEY,
            JT VARCHAR(100) NOT NULL,
            day_number INT NOT NULL DEFAULT 1,
            report_details TEXT NOT NULL,
            report_date DATETIME DEFAULT CURRENT_TIMESTAMP
        )");
    }

    $dayQ = $conn->prepare("SELECT IFNULL(MAX(day_number),0)+1 AS next_day FROM reports WHERE JT=?");
    $dayQ->bind_param("s", $key);
    $dayQ->execute();
    $next_day = $dayQ->get_result()->fetch_assoc()['next_day'];

    $stmt = $conn->prepare("INSERT INTO reports (JT, day_number, report_details, report_date) VALUES (?,?,?,NOW())");
    $stmt->bind_param("sis", $key, $next_day, $details);
    $stmt->execute();
    respond(["success" => true, "id" => $conn->insert_id]);
}

if ($method === 'PATCH') {
    $b           = json_decode(file_get_contents("php://input"), true);
    $report_id   = (int)($b['id'] ?? 0);
    $report_date = trim($b['report_date'] ?? '');

    if (!$report_id || !$report_date) respond(["error" => "id and report_date required"], 400);

    $dt = date('Y-m-d H:i:s', strtotime($report_date));
    if (!$dt || $dt === '1970-01-01 00:00:00') respond(["error" => "Invalid date format"], 400);

    $stmt = $conn->prepare("UPDATE reports SET report_date=? WHERE id=?");
    $stmt->bind_param("si", $dt, $report_id);
    $stmt->execute();
    respond(["success" => true]);
}

respond(["error" => "Method not allowed"], 405);
