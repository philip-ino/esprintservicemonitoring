<?php
require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(["error" => "Method not allowed"], 405);
}

$body = json_decode(file_get_contents("php://input"), true);
$username = trim($body['username'] ?? '');
$password = $body['password'] ?? '';

if (!$username || !$password) {
    respond(["error" => "Username and password required"], 400);
}

// Try users table (admin)
$stmt = $conn->prepare("SELECT id, username, password, role, branch, fullname FROM users WHERE TRIM(username) = TRIM(?)");
$stmt->bind_param("s", $username);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows === 1) {
    $user = $result->fetch_assoc();
    if ($password === $user['password'] || password_verify($password, $user['password'])) {
        session_regenerate_id(true);
        $_SESSION['user_id']  = $user['id'];
        $_SESSION['username'] = $user['username'];
        $_SESSION['role']     = $user['role'];
        $_SESSION['branch']   = $user['branch'];
        $_SESSION['fullname'] = $user['fullname'] ?? $user['username'];
        respond([
            "success" => true,
            "user" => [
                "id"       => $user['id'],
                "username" => $user['username'],
                "role"     => $user['role'],
                "branch"   => $user['branch'],
                "fullname" => $user['fullname'] ?? $user['username']
            ]
        ]);
    }
}

// Try branch_managers table
$stmt = $conn->prepare("SELECT id, username, password, branch, fullname FROM branch_managers WHERE TRIM(username) = TRIM(?)");
$stmt->bind_param("s", $username);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows === 1) {
    $user = $result->fetch_assoc();
    if ($password === $user['password'] || password_verify($password, $user['password'])) {
        session_regenerate_id(true);
        $_SESSION['user_id']  = $user['id'];
        $_SESSION['username'] = $user['username'];
        $_SESSION['role']     = 'BRANCH_MANAGER';
        $_SESSION['branch']   = $user['branch'];
        $_SESSION['fullname'] = $user['fullname'];
        respond([
            "success" => true,
            "user" => [
                "id"       => $user['id'],
                "username" => $user['username'],
                "role"     => "BRANCH_MANAGER",
                "branch"   => $user['branch'],
                "fullname" => $user['fullname']
            ]
        ]);
    }
}

respond(["error" => "Invalid username or password"], 401);
