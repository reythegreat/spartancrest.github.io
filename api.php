<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
require_once __DIR__ . '/config.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$action = $_GET['action'] ?? '';
$allowedTypes = ['agricultural', 'house & lot', 'lot only', 'condominium', 'commercial'];

function respond(bool $success, string $message, $data = null, int $status = 200): void {
    http_response_code($status);
    echo json_encode(['success' => $success, 'message' => $message, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function bodyJson(): array {
    $body = json_decode(file_get_contents('php://input'), true);
    if (!is_array($body)) respond(false, 'Send a JSON object in the request body.', null, 400);
    return $body;
}

function adminAuthorized(): bool {
    global $adminToken;
    if (!isset($adminToken) || strlen($adminToken) < 24) {
        respond(false, 'Admin API is disabled. Set a long random admin token in config.php.', null, 503);
    }
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $authorization = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    $provided = str_starts_with($authorization, 'Bearer ') ? substr($authorization, 7) : '';
    if (!hash_equals($adminToken, $provided)) respond(false, 'Valid admin bearer token required.', null, 401);
    return true;
}

function propertyFields(array $input, bool $partial = false): array {
    global $allowedTypes;
    $allowed = ['property_type', 'property_title', 'location', 'land_area', 'building_floor_area', 'selling_price', 'price_per_sqm', 'description'];
    $unknown = array_diff(array_keys($input), $allowed);
    if ($unknown) respond(false, 'Unknown field: ' . implode(', ', $unknown), null, 400);
    $required = ['property_type', 'property_title', 'location', 'selling_price'];
    if (!$partial) foreach ($required as $key) if (!array_key_exists($key, $input)) respond(false, "Missing required field: $key.", null, 400);

    $out = [];
    foreach (['property_type', 'property_title', 'location', 'description'] as $key) {
        if (!array_key_exists($key, $input)) continue;
        if (!is_string($input[$key])) respond(false, "$key must be text.", null, 400);
        $value = trim($input[$key]);
        if (in_array($key, ['property_type', 'property_title', 'location'], true) && $value === '') respond(false, "$key cannot be empty.", null, 400);
        if ($key === 'property_type') {
            $value = strtolower($value);
            if (!in_array($value, $allowedTypes, true)) respond(false, 'Unsupported property type.', null, 400);
        }
        $out[$key] = $value;
    }
    foreach (['land_area', 'building_floor_area', 'selling_price', 'price_per_sqm'] as $key) {
        if (!array_key_exists($key, $input)) continue;
        $raw = $input[$key];
        if ($raw === null || $raw === '') {
            if ($key === 'selling_price') respond(false, 'selling_price is required.', null, 400);
            $out[$key] = null;
            continue;
        }
        if (!is_numeric($raw) || !is_finite((float)$raw)) respond(false, "$key must be a valid number.", null, 400);
        $value = (float)$raw;
        if ($value < 0 || (in_array($key, ['land_area', 'building_floor_area'], true) && $value == 0)) respond(false, "$key must be positive.", null, 400);
        $out[$key] = $value;
    }
    if (!array_key_exists('price_per_sqm', $out) && !$partial) {
        $area = $out['land_area'] ?? null;
        $out['price_per_sqm'] = ($area !== null && $area > 0) ? round($out['selling_price'] / $area, 2) : null;
    }
    return $out;
}

function bindParams(mysqli_stmt $stmt, string $types, array &$params): void {
    $refs = [];
    foreach ($params as $key => &$value) $refs[$key] = &$value;
    $stmt->bind_param($types, ...$refs);
}

if ($method === 'GET' && $action === 'properties') {
    $where = [];
    $params = [];
    $types = '';
    if (isset($_GET['type']) && $_GET['type'] !== '') {
        $type = strtolower(trim((string)$_GET['type']));
        if (!in_array($type, $allowedTypes, true)) respond(false, 'Unsupported property type.', null, 400);
        $where[] = 'property_type = ?'; $params[] = $type; $types .= 's';
    }
    if (isset($_GET['q']) && trim((string)$_GET['q']) !== '') {
        $term = '%' . trim((string)$_GET['q']) . '%';
        $where[] = '(property_title LIKE ? OR location LIKE ?)';
        $params[] = $term; $params[] = $term; $types .= 'ss';
    }
    foreach (['min_price' => '>=', 'max_price' => '<='] as $name => $operator) {
        if (isset($_GET[$name]) && $_GET[$name] !== '') {
            if (!is_numeric($_GET[$name]) || (float)$_GET[$name] < 0) respond(false, "$name must be a non-negative number.", null, 400);
            $where[] = "selling_price $operator ?"; $params[] = (float)$_GET[$name]; $types .= 'd';
        }
    }
    $limit = filter_var($_GET['limit'] ?? 20, FILTER_VALIDATE_INT);
    $offset = filter_var($_GET['offset'] ?? 0, FILTER_VALIDATE_INT);
    if ($limit === false || $limit < 1 || $offset === false || $offset < 0) respond(false, 'limit and offset must be valid non-negative integers.', null, 400);
    $limit = min($limit, 100);
    $filterSql = $where ? ' WHERE ' . implode(' AND ', $where) : '';
    $countStmt = $conn->prepare('SELECT COUNT(*) AS total FROM properties' . $filterSql);
    if ($types !== '') bindParams($countStmt, $types, $params);
    $countStmt->execute();
    $total = (int)$countStmt->get_result()->fetch_assoc()['total'];
    $listParams = $params;
    $listTypes = $types . 'ii';
    $listParams[] = $limit; $listParams[] = $offset;
    $stmt = $conn->prepare('SELECT p.id, p.property_type, p.property_title, p.location, p.land_area, p.building_floor_area, p.selling_price, p.price_per_sqm, p.description, p.created_at, p.updated_at, (SELECT pi.image_path FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS image_path, (SELECT pi.alt_text FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS alt_text FROM properties p' . $filterSql . ' ORDER BY p.id DESC LIMIT ? OFFSET ?');
    bindParams($stmt, $listTypes, $listParams);
    $stmt->execute();
    $result = $stmt->get_result();
    $items = [];
    while ($row = $result->fetch_assoc()) $items[] = $row;
    respond(true, 'Properties retrieved successfully.', ['items' => $items, 'total' => $total, 'limit' => $limit, 'offset' => $offset]);
}

if ($method === 'GET' && $action === 'property') {
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) respond(false, 'Invalid property ID.', null, 400);
    $stmt = $conn->prepare('SELECT * FROM properties WHERE id = ?');
    $stmt->bind_param('i', $id); $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    if (!$row) respond(false, 'Property not found.', null, 404);
    respond(true, 'Property retrieved successfully.', $row);
}

if ($method === 'POST' && $action === 'property') {
    adminAuthorized();
    $data = propertyFields(bodyJson());
    $stmt = $conn->prepare('INSERT INTO properties (property_type, property_title, location, land_area, building_floor_area, selling_price, price_per_sqm, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $params = [$data['property_type'], $data['property_title'], $data['location'], $data['land_area'] ?? null, $data['building_floor_area'] ?? null, $data['selling_price'], $data['price_per_sqm'], $data['description'] ?? ''];
    bindParams($stmt, 'sssdddds', $params); $stmt->execute();
    respond(true, 'Property added successfully.', ['id' => $stmt->insert_id], 201);
}

if ($method === 'PUT' && $action === 'property') {
    adminAuthorized();
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) respond(false, 'Invalid property ID.', null, 400);
    $data = propertyFields(bodyJson());
    $stmt = $conn->prepare('UPDATE properties SET property_type=?, property_title=?, location=?, land_area=?, building_floor_area=?, selling_price=?, price_per_sqm=?, description=? WHERE id=?');
    $params = [$data['property_type'], $data['property_title'], $data['location'], $data['land_area'] ?? null, $data['building_floor_area'] ?? null, $data['selling_price'], $data['price_per_sqm'], $data['description'] ?? '', $id];
    bindParams($stmt, 'sssddddsi', $params); $stmt->execute();
    if ($stmt->affected_rows === 0) {
        $check = $conn->prepare('SELECT id FROM properties WHERE id=?'); $check->bind_param('i', $id); $check->execute();
        if (!$check->get_result()->fetch_assoc()) respond(false, 'Property not found.', null, 404);
    }
    respond(true, 'Property updated successfully.');
}

if ($method === 'DELETE' && $action === 'property') {
    adminAuthorized();
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) respond(false, 'Invalid property ID.', null, 400);
    $stmt = $conn->prepare('DELETE FROM properties WHERE id=?'); $stmt->bind_param('i', $id); $stmt->execute();
    if ($stmt->affected_rows === 0) respond(false, 'Property not found.', null, 404);
    respond(true, 'Property deleted successfully.');
}

if ($method === 'GET' && $action === '') respond(true, 'Property Browser API is running.', ['list' => 'api.php?action=properties', 'detail' => 'api.php?action=property&id=1']);
respond(false, 'Unknown action or unsupported method.', null, 404);
