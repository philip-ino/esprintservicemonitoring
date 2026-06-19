<?php
require_once 'config.php';
requireAdmin();

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $result = $conn->query("SELECT id, branch, username, fullname, created_at FROM branch_managers ORDER BY branch ASC");
    respond($result->fetch_all(MYSQLI_ASSOC));
}

if ($method === 'POST') {
    $b = json_decode(file_get_contents("php://input"), true);
    $branch   = trim($b['branch'] ?? '');
    $username = trim($b['username'] ?? '');
    $fullname = trim($b['fullname'] ?? '');
    $password = $b['password'] ?? '';

    if (!$branch || !$username || !$fullname || !$password) {
        respond(["error" => "All fields are required"], 400);
    }

    $check = $conn->prepare("SELECT id FROM branch_managers WHERE branch=? OR username=?");
    $check->bind_param("ss", $branch, $username);
    $check->execute();
    $check->store_result();
    if ($check->num_rows > 0) {
        respond(["error" => "Branch or username already exists"], 409);
    }

    $hashed = password_hash($password, PASSWORD_DEFAULT);
    $stmt = $conn->prepare("INSERT INTO branch_managers (branch, username, fullname, password) VALUES (?,?,?,?)");
    $stmt->bind_param("ssss", $branch, $username, $fullname, $hashed);
    $stmt->execute();
    respond(["success" => true, "id" => $conn->insert_id]);
}

respond(["error" => "Method not allowed"], 405);
