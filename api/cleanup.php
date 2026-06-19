<?php
require_once 'config.php';
requireAuth();
requireAdmin();

$conn->query("SET FOREIGN_KEY_CHECKS = 0");
$conn->query("TRUNCATE TABLE tickets");
$conn->query("TRUNCATE TABLE reports");
$conn->query("SET FOREIGN_KEY_CHECKS = 1");

respond(["success" => true, "message" => "Done. All data cleared."]);
