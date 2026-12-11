<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

function goBack(int $propertyId, string $status): void {
    if ($propertyId < 1) { header('Location: properties.html', true, 303); exit; }
    header('Location: property_detail.php?id=' . $propertyId . '&inquiry=' . rawurlencode($status) . '#contact-broker', true, 303);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit('Method not allowed.');
}

$propertyId = filter_var($_POST['property_id'] ?? null, FILTER_VALIDATE_INT);
$propertyId = $propertyId && $propertyId > 0 ? $propertyId : 0;
if ($propertyId < 1) goBack(0, 'invalid');

// Quietly discard obvious bot submissions from the hidden honeypot field.
if (trim((string)($_POST['website'] ?? '')) !== '') goBack($propertyId, 'sent');

$name = trim((string)($_POST['visitor_name'] ?? ''));
$email = trim((string)($_POST['email'] ?? ''));
$phone = trim((string)($_POST['phone'] ?? ''));
$message = trim((string)($_POST['message'] ?? ''));
if ($name === '' || strlen($name) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190 || strlen($phone) > 40 || $message === '' || strlen($message) > 3000) goBack($propertyId, 'invalid');

try {
    $check = $conn->prepare('SELECT id FROM properties WHERE id = ?');
    $check->bind_param('i', $propertyId);
    $check->execute();
    if (!$check->get_result()->fetch_assoc()) goBack(0, 'invalid');

    $stmt = $conn->prepare('INSERT INTO property_inquiries (property_id, visitor_name, email, phone, message) VALUES (?, ?, ?, ?, ?)');
    $stmt->bind_param('issss', $propertyId, $name, $email, $phone, $message);
    $stmt->execute();
} catch (mysqli_sql_exception $error) {
    error_log('Property inquiry could not be saved: ' . $error->getMessage());
    goBack($propertyId, 'error');
}

goBack($propertyId, 'sent');
