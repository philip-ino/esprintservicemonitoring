<?php
require_once 'config.php';
requireAuth();

$method = $_SERVER['REQUEST_METHOD'];

// ── GET: list / stats ──────────────────────────────────────────────
if ($method === 'GET') {
    $action = $_GET['action'] ?? 'list';

    if ($action === 'stats') {
        $branchFilter = $_GET['branch'] ?? '';
        if ($_SESSION['role'] === 'BRANCH_MANAGER') $branchFilter = $_SESSION['branch'];

        $where = "WHERE 1=1";
        $params = [];
        $types = "";
        if ($branchFilter) {
            $where .= " AND BRANCH = ?";
            $params[] = $branchFilter;
            $types .= "s";
        }

        $getCount = function($extra) use ($conn, $where, $params, $types) {
            $sql = "SELECT COUNT(*) AS total FROM tickets $where $extra";
            $s = $conn->prepare($sql);
            if ($params) $s->bind_param($types, ...$params);
            $s->execute();
            return $s->get_result()->fetch_assoc()['total'];
        };

        respond([
            "total"       => $getCount(""),
            "done"        => $getCount("AND UPPER(TRIM(status))='DONE'"),
            "for_schedule"=> $getCount("AND UPPER(TRIM(status))='FOR SCHEDULE'"),
            "ongoing"     => $getCount("AND UPPER(TRIM(status))='ONGOING'"),
            "pending"     => $getCount("AND UPPER(TRIM(status))='PENDING'"),
        ]);
    }

    // list
    $branchFilter = $_GET['branch'] ?? '';
    $statusFilter = $_GET['status'] ?? '';
    $search       = $_GET['search'] ?? '';
    $date_from       = $_GET['date_from'] ?? '';
    $date_to         = $_GET['date_to'] ?? '';
    $date_filter_by  = $_GET['filter_by'] ?? 'date_received'; // 'date_received' | 'report_date'
    $page         = max(1, (int)($_GET['page'] ?? 1));
    $limit        = 20;
    $offset       = ($page - 1) * $limit;

    $where  = "WHERE 1=1";
    $params = [];
    $types  = "";

    if ($_SESSION['role'] === 'BRANCH_MANAGER') {
        $where .= " AND t.BRANCH = ?";
        $params[] = $_SESSION['branch'];
        $types .= "s";
    } elseif ($branchFilter) {
        $where .= " AND t.BRANCH = ?";
        $params[] = $branchFilter;
        $types .= "s";
    }

    if ($statusFilter) {
        $where .= " AND UPPER(TRIM(t.status)) = UPPER(TRIM(?))";
        $params[] = $statusFilter;
        $types .= "s";
    }

    if ($search) {
        $where .= " AND (t.CLIENT_NAME LIKE ? OR t.MACHINE_MODEL LIKE ? OR t.FSE_NAME LIKE ? OR t.JT LIKE ?)";
        $s = "%$search%";
        $params[] = $s; $params[] = $s; $params[] = $s; $params[] = $s;
        $types .= "ssss";
    }

    if ($date_from) {
        if ($date_filter_by === 'report_date') {
            $where .= " AND EXISTS (SELECT 1 FROM reports r WHERE r.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)) AND DATE(r.report_date) >= ?)";
        } else {
            $where .= " AND t.`DATE` >= ?";
        }
        $params[] = $date_from;
        $types .= "s";
    }

    if ($date_to) {
        if ($date_filter_by === 'report_date') {
            $where .= " AND EXISTS (SELECT 1 FROM reports r WHERE r.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)) AND DATE(r.report_date) <= ?)";
        } else {
            $where .= " AND t.`DATE` <= ?";
        }
        $params[] = $date_to;
        $types .= "s";
    }

    // count — always use alias t
    $countStmt = $conn->prepare("SELECT COUNT(*) AS total FROM tickets t $where");
    if (!$countStmt) respond(["error" => "Count prepare failed: " . $conn->error], 500);
    if ($params) $countStmt->bind_param($types, ...$params);
    $countStmt->execute();
    $total = $countStmt->get_result()->fetch_assoc()['total'];

    // fetch — always use alias t, always include latest_report_date
    $fetchParams = array_merge($params, [$limit, $offset]);
    $fetchTypes  = $types . "ii";

    // When filtering by report_date with a date range, show the matching report date
    // (closest to date_from). Otherwise show the latest report date.
    if ($date_filter_by === 'report_date' && $date_from) {
        $report_date_subquery = "(SELECT MIN(DATE(r2.report_date)) FROM reports r2
                                  WHERE r2.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID))
                                  AND DATE(r2.report_date) >= '$date_from'"
                                . ($date_to ? " AND DATE(r2.report_date) <= '$date_to'" : "")
                                . ")";
    } else {
        $report_date_subquery = "(SELECT MAX(DATE(r2.report_date)) FROM reports r2
                                  WHERE r2.JT = IFNULL(NULLIF(TRIM(t.JT),''), CONCAT('T-', t.ID)))";
    }

    $sql = "SELECT t.ID as id, t.`DATE`, t.CLIENT_NAME, t.MACHINE_MODEL, t.MACHINE_CONCERN,
                   t.date_done, t.JT, t.FSE_NAME, t.BRANCH, t.SUPPORT_LEVEL, t.status, t.NOTE,
                   t.TIME_RECEIVED, t.RECEIVED_BY, t.ASSISTED_BY, t.STATUS_L1L2L3,
                   t.TIME_START, t.TIME_COMPLETED, t.LOCATION, t.CLIENT_CONTACT_NAME,
                   t.CONTACT_NUMBER, t.ACUMATICA, t.NETSUITE, t.SR_NUMBER,
                   t.SERVICE_REPAIR_HOURS, t.TIME_DISPATCH, t.TIME_STARTED, t.TIME_ENDED,
                   t.RECEIVE_THRU, t.NOT_TEXTED, t.TEXTED, t.SURRENDERED_SR,
                   t.REMARKS, t.FEEDBACK_CHANNEL,
                   $report_date_subquery AS latest_report_date
            FROM tickets t $where ORDER BY t.ID DESC LIMIT ? OFFSET ?";
    $stmt = $conn->prepare($sql);
    if (!$stmt) respond(["error" => "Query prepare failed: " . $conn->error], 500);
    $stmt->bind_param($fetchTypes, ...$fetchParams);
    $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    respond([
        "tickets"     => $rows,
        "total"       => (int)$total,
        "page"        => $page,
        "total_pages" => (int)ceil($total / $limit)
    ]);
}

// ── POST: create ───────────────────────────────────────────────────
if ($method === 'POST') {
    requireAdmin();
    $b = json_decode(file_get_contents("php://input"), true);

    $allFields = ['CLIENT_NAME','MACHINE_MODEL','MACHINE_CONCERN','FSE_NAME','BRANCH','SUPPORT_LEVEL','NOTE',
                  'TIME_RECEIVED','RECEIVED_BY','ASSISTED_BY','STATUS_L1L2L3','TIME_START','TIME_COMPLETED',
                  'LOCATION','CLIENT_CONTACT_NAME','CONTACT_NUMBER','ACUMATICA','NETSUITE','SR_NUMBER',
                  'SERVICE_REPAIR_HOURS','TIME_DISPATCH','TIME_STARTED','TIME_ENDED','RECEIVE_THRU',
                  'NOT_TEXTED','TEXTED','SURRENDERED_SR','REMARKS','FEEDBACK_CHANNEL'];
    foreach ($allFields as $f) {
        if (!isset($b[$f])) $b[$f] = '';
    }

    $cols = implode(',', $allFields) . ',status,date_done,JT';
    $placeholders = implode(',', array_fill(0, count($allFields) + 3, '?'));
    $types = str_repeat('s', count($allFields) + 3);
    $status = trim($b['status'] ?? 'ONGOING');
    if (!$status) $status = 'ONGOING';
    $date_done = trim($b['date_done'] ?? '');
    $jt = trim($b['JT'] ?? '');
    $vals = array_map(fn($f) => $b[$f], $allFields);
    $vals[] = $status;
    $vals[] = $date_done;
    $vals[] = $jt;

    $stmt = $conn->prepare("INSERT INTO tickets ($cols) VALUES ($placeholders)");
    $stmt->bind_param($types, ...$vals);
    $stmt->execute();
    respond(["success" => true, "id" => $conn->insert_id]);
}

// ── PUT: update ────────────────────────────────────────────────────
if ($method === 'PUT') {
    $b  = json_decode(file_get_contents("php://input"), true);
    $id = (int)($b['id'] ?? 0);
    if (!$id) respond(["error" => "ID required"], 400);

    // get old JT
    $old = $conn->prepare("SELECT JT FROM tickets WHERE ID=?");
    $old->bind_param("i", $id);
    $old->execute();
    $oldRow = $old->get_result()->fetch_assoc();
    $old_jt = $oldRow['JT'] ?? '';

    $updatableFields = ['CLIENT_NAME','MACHINE_MODEL','MACHINE_CONCERN','date_done','JT','FSE_NAME',
                        'BRANCH','SUPPORT_LEVEL','status','NOTE','TIME_RECEIVED','RECEIVED_BY','ASSISTED_BY',
                        'STATUS_L1L2L3','TIME_START','TIME_COMPLETED','LOCATION','CLIENT_CONTACT_NAME',
                        'CONTACT_NUMBER','ACUMATICA','NETSUITE','SR_NUMBER','SERVICE_REPAIR_HOURS',
                        'TIME_DISPATCH','TIME_STARTED','TIME_ENDED','RECEIVE_THRU','NOT_TEXTED','TEXTED',
                        'SURRENDERED_SR','REMARKS','FEEDBACK_CHANNEL'];

    $vals = [];
    foreach ($updatableFields as $f) {
        $vals[] = trim($b[$f] ?? '');
    }

    $jt = trim($b['JT'] ?? '');

    // branch manager can only update their own branch
    if ($_SESSION['role'] === 'BRANCH_MANAGER') {
        $check = $conn->prepare("SELECT BRANCH FROM tickets WHERE ID=?");
        $check->bind_param("i", $id);
        $check->execute();
        $row = $check->get_result()->fetch_assoc();
        if ($row['BRANCH'] !== $_SESSION['branch']) respond(["error" => "Forbidden"], 403);
    }

    $conn->begin_transaction();
    try {
        $setClauses = implode('=?,', $updatableFields) . '=?';
        $types = str_repeat('s', count($updatableFields)) . 'i';
        $vals[] = $id;

        $u = $conn->prepare("UPDATE tickets SET $setClauses WHERE ID=?");
        $u->bind_param($types, ...$vals);
        $u->execute();

        if ($old_jt && $old_jt !== $jt) {
            $r = $conn->prepare("UPDATE reports SET JT=? WHERE JT=?");
            $r->bind_param("ss", $jt, $old_jt);
            $r->execute();
        }

        $conn->commit();
        respond(["success" => true]);
    } catch (Exception $e) {
        $conn->rollback();
        respond(["error" => $e->getMessage()], 500);
    }
}

// ── PATCH: status or date_done ─────────────────────────────────────
if ($method === 'PATCH') {
    $b  = json_decode(file_get_contents("php://input"), true);
    $id = (int)($b['id'] ?? 0);
    if (!$id) respond(["error" => "id required"], 400);

    // Patch date_done only (no status provided)
    if (array_key_exists('date_done', $b) && !array_key_exists('status', $b)) {
        $date_done = trim($b['date_done'] ?? '');
        if ($_SESSION['role'] === 'BRANCH_MANAGER') {
            $stmt = $conn->prepare("UPDATE tickets SET date_done=? WHERE ID=? AND BRANCH=?");
            $stmt->bind_param("sis", $date_done, $id, $_SESSION['branch']);
        } else {
            $stmt = $conn->prepare("UPDATE tickets SET date_done=? WHERE ID=?");
            $stmt->bind_param("si", $date_done, $id);
        }
        $stmt->execute();
        respond(["success" => true]);
    }

    // Patch status (optionally with date_done when DONE)
    $status = trim($b['status'] ?? '');
    if (!$status) respond(["error" => "status or date_done required"], 400);

    if (array_key_exists('date_done', $b)) {
        // Update both status and date_done together
        $date_done = trim($b['date_done'] ?? '');
        if ($_SESSION['role'] === 'BRANCH_MANAGER') {
            $stmt = $conn->prepare("UPDATE tickets SET status=?, date_done=? WHERE ID=? AND BRANCH=?");
            if (!$stmt) respond(["error" => "Prepare failed: " . $conn->error], 500);
            $stmt->bind_param("ssis", $status, $date_done, $id, $_SESSION['branch']);
        } else {
            $stmt = $conn->prepare("UPDATE tickets SET status=?, date_done=? WHERE ID=?");
            if (!$stmt) respond(["error" => "Prepare failed: " . $conn->error], 500);
            $stmt->bind_param("ssi", $status, $date_done, $id);
        }
    } else {
        if ($_SESSION['role'] === 'BRANCH_MANAGER') {
            $stmt = $conn->prepare("UPDATE tickets SET status=? WHERE ID=? AND BRANCH=?");
            if (!$stmt) respond(["error" => "Prepare failed: " . $conn->error], 500);
            $stmt->bind_param("sis", $status, $id, $_SESSION['branch']);
        } else {
            $stmt = $conn->prepare("UPDATE tickets SET status=? WHERE ID=?");
            if (!$stmt) respond(["error" => "Prepare failed: " . $conn->error], 500);
            $stmt->bind_param("si", $status, $id);
        }
    }
    if (!$stmt->execute()) respond(["error" => "Execute failed: " . $stmt->error], 500);
    respond(["success" => true, "affected" => $stmt->affected_rows]);
}

// ── DELETE: remove ticket(s) ───────────────────────────────────────
if ($method === 'DELETE') {
    requireAdmin();
    $b   = json_decode(file_get_contents("php://input"), true);
    // Support single id or array of ids
    $ids = [];
    if (isset($b['ids']) && is_array($b['ids'])) {
        $ids = array_map('intval', $b['ids']);
    } elseif (isset($b['id'])) {
        $ids = [(int)$b['id']];
    }
    if (empty($ids)) respond(["error" => "id or ids required"], 400);

    $conn->begin_transaction();
    try {
        foreach ($ids as $id) {
            // Get JT to delete related reports
            $jt_row = $conn->prepare("SELECT JT FROM tickets WHERE ID=?");
            $jt_row->bind_param("i", $id);
            $jt_row->execute();
            $jt_data = $jt_row->get_result()->fetch_assoc();
            $jt = $jt_data['JT'] ?? '';
            if ($jt) {
                $dr = $conn->prepare("DELETE FROM reports WHERE JT=?");
                $dr->bind_param("s", $jt);
                $dr->execute();
            }
            $dt = $conn->prepare("DELETE FROM tickets WHERE ID=?");
            $dt->bind_param("i", $id);
            $dt->execute();
        }
        $conn->commit();
        respond(["success" => true, "deleted" => count($ids)]);
    } catch (Exception $e) {
        $conn->rollback();
        respond(["error" => $e->getMessage()], 500);
    }
}

respond(["error" => "Method not allowed"], 405);