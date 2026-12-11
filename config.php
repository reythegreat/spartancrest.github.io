<?php
declare(strict_types=1);

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
$host = '127.0.0.1';
$port = 3306;
$user = 'root';
$password = '';
$database = 'property_browser';

// Set this to a private random string of at least 24 characters to enable write actions.
// Keep this file on the server; never put the token in browser JavaScript.
$adminToken = '';

try {
    $conn = new mysqli($host, $user, $password, $database, $port);
    $conn->set_charset('utf8mb4');
} 
catch (mysqli_sql_exception $error) {
    error_log('Property browser database connection failed: ' . $error->getMessage());
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'message' => 'Database connection failed. Check config.php and import the SQL schema.']);
    exit;
}
