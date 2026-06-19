<?php
header("Access-Control-Allow-Origin: http://localhost:5173");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Content-Type: application/json");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

session_start();

$conn = new mysqli("localhost", "root", "", "monitoring_db");
if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(["error" => "DB connection failed"]);
    exit;
}

// ── Auto-migrate: add missing columns to tickets table ────────────
// This runs on every request so columns are always present.
$migrations = [
    "date_done"            => "ALTER TABLE `tickets` ADD COLUMN `date_done` DATE NULL DEFAULT NULL",
    "JT"                   => "ALTER TABLE `tickets` ADD COLUMN `JT` VARCHAR(100) NULL DEFAULT NULL",
    "TIME_RECEIVED"        => "ALTER TABLE `tickets` ADD COLUMN `TIME_RECEIVED` VARCHAR(50) NULL DEFAULT NULL",
    "RECEIVED_BY"          => "ALTER TABLE `tickets` ADD COLUMN `RECEIVED_BY` VARCHAR(100) NULL DEFAULT NULL",
    "ASSISTED_BY"          => "ALTER TABLE `tickets` ADD COLUMN `ASSISTED_BY` VARCHAR(100) NULL DEFAULT NULL",
    "STATUS_L1L2L3"        => "ALTER TABLE `tickets` ADD COLUMN `STATUS_L1L2L3` VARCHAR(100) NULL DEFAULT NULL",
    "TIME_START"           => "ALTER TABLE `tickets` ADD COLUMN `TIME_START` VARCHAR(50) NULL DEFAULT NULL",
    "TIME_COMPLETED"       => "ALTER TABLE `tickets` ADD COLUMN `TIME_COMPLETED` VARCHAR(50) NULL DEFAULT NULL",
    "LOCATION"             => "ALTER TABLE `tickets` ADD COLUMN `LOCATION` VARCHAR(200) NULL DEFAULT NULL",
    "CLIENT_CONTACT_NAME"  => "ALTER TABLE `tickets` ADD COLUMN `CLIENT_CONTACT_NAME` VARCHAR(100) NULL DEFAULT NULL",
    "CONTACT_NUMBER"       => "ALTER TABLE `tickets` ADD COLUMN `CONTACT_NUMBER` VARCHAR(50) NULL DEFAULT NULL",
    "ACUMATICA"            => "ALTER TABLE `tickets` ADD COLUMN `ACUMATICA` VARCHAR(100) NULL DEFAULT NULL",
    "NETSUITE"             => "ALTER TABLE `tickets` ADD COLUMN `NETSUITE` VARCHAR(100) NULL DEFAULT NULL",
    "SR_NUMBER"            => "ALTER TABLE `tickets` ADD COLUMN `SR_NUMBER` VARCHAR(100) NULL DEFAULT NULL",
    "SERVICE_REPAIR_HOURS" => "ALTER TABLE `tickets` ADD COLUMN `SERVICE_REPAIR_HOURS` VARCHAR(50) NULL DEFAULT NULL",
    "TIME_DISPATCH"        => "ALTER TABLE `tickets` ADD COLUMN `TIME_DISPATCH` VARCHAR(50) NULL DEFAULT NULL",
    "TIME_STARTED"         => "ALTER TABLE `tickets` ADD COLUMN `TIME_STARTED` VARCHAR(50) NULL DEFAULT NULL",
    "TIME_ENDED"           => "ALTER TABLE `tickets` ADD COLUMN `TIME_ENDED` VARCHAR(50) NULL DEFAULT NULL",
    "RECEIVE_THRU"         => "ALTER TABLE `tickets` ADD COLUMN `RECEIVE_THRU` VARCHAR(100) NULL DEFAULT NULL",
    "NOT_TEXTED"           => "ALTER TABLE `tickets` ADD COLUMN `NOT_TEXTED` VARCHAR(200) NULL DEFAULT NULL",
    "TEXTED"               => "ALTER TABLE `tickets` ADD COLUMN `TEXTED` VARCHAR(200) NULL DEFAULT NULL",
    "SURRENDERED_SR"       => "ALTER TABLE `tickets` ADD COLUMN `SURRENDERED_SR` VARCHAR(100) NULL DEFAULT NULL",
    "REMARKS"              => "ALTER TABLE `tickets` ADD COLUMN `REMARKS` TEXT NULL DEFAULT NULL",
    "FEEDBACK_CHANNEL"     => "ALTER TABLE `tickets` ADD COLUMN `FEEDBACK_CHANNEL` VARCHAR(100) NULL DEFAULT NULL",
];
foreach ($migrations as $col => $sql) {
    $check = $conn->query("SHOW COLUMNS FROM `tickets` LIKE '$col'");
    if ($check && $check->num_rows === 0) {
        $conn->query($sql);
    }
}

function respond($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

function requireAuth() {
    if (!isset($_SESSION['user_id'])) {
        respond(["error" => "Unauthorized"], 401);
    }
}

function requireAdmin() {
    requireAuth();
    if ($_SESSION['role'] !== 'ADMIN') {
        respond(["error" => "Forbidden"], 403);
    }
}
