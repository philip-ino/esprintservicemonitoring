<?php
require_once 'config.php';
requireAuth();

// Run the exact same query as the list endpoint with date filters
$date_from = '2026-06-15';
$date_to   = '2026-06-18';

// Test 1: date_received filter
$where1 = "WHERE 1=1 AND t.`DATE` >= ? AND t.`DATE` <= ?";
$s1 = $conn->prepare("SELECT t.ID, t.`DATE`, t.JT, t.BRANCH, t.status FROM tickets t $where1 ORDER BY t.ID DESC");
$s1->bind_param("ss", $date_from, $date_to);
$s1->execute();
$result1 = $s1->get_result()->fetch_all(MYSQLI_ASSOC);

// Test 2: report_date filter
$where2 = "WHERE 1=1 AND EXISTS (SELECT 1 FROM reports r WHERE r.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)) AND DATE(r.report_date) >= ?) AND EXISTS (SELECT 1 FROM reports r WHERE r.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)) AND DATE(r.report_date) <= ?)";
$s2 = $conn->prepare("SELECT t.ID, t.`DATE`, t.JT, t.BRANCH, t.status FROM tickets t $where2 ORDER BY t.ID DESC");
$s2->bind_param("ss", $date_from, $date_to);
$s2->execute();
$result2 = $s2->get_result()->fetch_all(MYSQLI_ASSOC);

// Test 3: check all reports
$r3 = $conn->query("SELECT id, JT, report_date, DATE(report_date) as report_day FROM reports");
$result3 = $r3->fetch_all(MYSQLI_ASSOC);

// Test 4: check prepare error on backtick DATE
$test4 = $conn->prepare("SELECT COUNT(*) FROM tickets t WHERE t.`DATE` >= ?");
$test4_error = $test4 ? "OK" : $conn->error;

respond([
    "date_received_filter" => $result1,
    "report_date_filter"   => $result2,
    "all_reports"          => $result3,
    "prepare_test"         => $test4_error,
]);
