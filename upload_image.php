<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
require_once __DIR__ . '/config.php';

function reply(bool $success, string $message, $data = null, int $status = 200): void {
    http_response_code($status);
    echo json_encode(['success' => $success, 'message' => $message, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reply(false, 'Use POST to upload an image.', null, 405);
}

if (!isset($adminToken) || strlen($adminToken) < 24) reply(false, 'Admin uploads are disabled. Set a private token in config.php.', null, 503);
$headers = function_exists('getallheaders') ? getallheaders() : [];
$authorization = $headers['Authorization'] ?? $headers['authorization'] ?? '';
$provided = str_starts_with($authorization, 'Bearer ') ? substr($authorization, 7) : '';
if (!hash_equals($adminToken, $provided)) reply(false, 'Valid admin bearer token required.', null, 401);

$propertyId = filter_var($_POST['property_id'] ?? null, FILTER_VALIDATE_INT);
if (!$propertyId || $propertyId < 1) reply(false, 'Enter a valid property ID.', null, 400);
if (!isset($_FILES['image']) || !is_array($_FILES['image'])) reply(false, 'Choose an image file to upload.', null, 400);
$file = $_FILES['image'];
if ($file['error'] !== UPLOAD_ERR_OK) {
    $messages = [UPLOAD_ERR_INI_SIZE => 'The image is larger than the server upload limit.', UPLOAD_ERR_FORM_SIZE => 'The image is too large.', UPLOAD_ERR_PARTIAL => 'The image upload was incomplete.', UPLOAD_ERR_NO_FILE => 'Choose an image file to upload.'];
    reply(false, $messages[$file['error']] ?? 'The image could not be uploaded.', null, 400);
}
if (!is_uploaded_file($file['tmp_name'])) reply(false, 'The uploaded file is invalid.', null, 400);
if ($file['size'] < 1 || $file['size'] > 100 * 1024 * 1024) reply(false, 'Images must be no larger than 100 MB.', null, 400);

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($file['tmp_name']);
$extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
if (!isset($extensions[$mime]) || @getimagesize($file['tmp_name']) === false) reply(false, 'Use a valid JPG, PNG, or WebP image.', null, 400);

$check = $conn->prepare('SELECT id FROM properties WHERE id = ?');
$check->bind_param('i', $propertyId);
$check->execute();
if (!$check->get_result()->fetch_assoc()) reply(false, 'That property ID does not exist.', null, 404);

$relativeDir = 'uploads/properties';
$uploadDir = __DIR__ . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'properties';
if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) reply(false, 'Could not create the image upload folder.', null, 500);
$filename = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
$destination = $uploadDir . DIRECTORY_SEPARATOR . $filename;
$relativePath = $relativeDir . '/' . $filename;

if (!move_uploaded_file($file['tmp_name'], $destination)) reply(false, 'Could not save the uploaded image. Check that Apache can write to the uploads folder.', null, 500);
try {
    $isPrimary = isset($_POST['is_primary']) && $_POST['is_primary'] === '1' ? 1 : 0;
    if ($isPrimary === 1) {
        $clear = $conn->prepare('UPDATE property_images SET is_primary = 0 WHERE property_id = ?');
        $clear->bind_param('i', $propertyId);
        $clear->execute();
    }
    $altText = trim((string)($_POST['alt_text'] ?? ''));
    $stmt = $conn->prepare('INSERT INTO property_images (property_id, image_path, alt_text, is_primary) VALUES (?, ?, ?, ?)');
    $stmt->bind_param('issi', $propertyId, $relativePath, $altText, $isPrimary);
    $stmt->execute();
} catch (Throwable $error) {
    @unlink($destination);
    error_log('Property image database insert failed: ' . $error->getMessage());
    reply(false, 'The image could not be linked to the property. Confirm that the property_images table exists.', null, 500);
}

reply(true, 'Image uploaded and linked to the property.', ['id' => $stmt->insert_id, 'property_id' => $propertyId, 'image_path' => $relativePath, 'url' => '/' . basename(dirname(__FILE__)) . '/' . $relativePath, 'is_primary' => (bool)$isPrimary], 201);
