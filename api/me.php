<?php
require_once 'config.php';
requireAuth();
respond([
    "id"       => $_SESSION['user_id'],
    "username" => $_SESSION['username'],
    "role"     => $_SESSION['role'],
    "branch"   => $_SESSION['branch'],
    "fullname" => $_SESSION['fullname'] ?? $_SESSION['username']
]);
