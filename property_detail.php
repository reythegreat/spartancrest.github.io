<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

function h($value): string { return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function money($value): string { return '₱' . number_format((float)$value, 0); }

$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT) ?: 0;
if ($id < 1) { http_response_code(400); $property = null; }
else {
    $stmt = $conn->prepare('SELECT * FROM properties WHERE id = ?');
    $stmt->bind_param('i', $id); $stmt->execute();
    $property = $stmt->get_result()->fetch_assoc();
    if (!$property) http_response_code(404);
}

$images = [];
$imagesUnavailable = false;
if ($property) {
    try {
        $imageStmt = $conn->prepare('SELECT image_path, alt_text, is_primary FROM property_images WHERE property_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC');
        $imageStmt->bind_param('i', $id); $imageStmt->execute();
        $imageResult = $imageStmt->get_result();
        while ($image = $imageResult->fetch_assoc()) $images[] = $image;
    } catch (mysqli_sql_exception $error) {
        $imagesUnavailable = true;
    }
}
$inquiryStatus = $_GET['inquiry'] ?? '';
$typeLabel = $property ? ucwords((string)$property['property_type']) : 'Property';
$pricePerSqm = $property && $property['price_per_sqm'] !== null ? (float)$property['price_per_sqm'] : (($property && (float)$property['land_area'] > 0) ? (float)$property['selling_price'] / (float)$property['land_area'] : null);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#11100f">
  <title><?= $property ? h($property['property_title']) . ' | SPARTAN CREST Realty and Appraisal' : 'Property Details | SPARTAN CREST Realty and Appraisal' ?></title>
  <link rel="stylesheet" href="style.css">
  <style>
    .nav-link.active{color:var(--gold);background:#211b19;border-left-color:var(--gold)}main{min-height:100vh}.detail-hero{min-height:230px}.detail-hero .hero-content{padding:54px 70px}.detail-hero h2{font-size:clamp(38px,4.5vw,58px);margin-bottom:12px}.detail-hero .hero-text{font-size:16px}.detail-section{background:var(--beige);padding-top:48px}.back-link{display:inline-block;color:var(--maroon);font-weight:700;text-decoration:none;margin-bottom:20px}.detail-layout{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(290px,.8fr);gap:28px;align-items:start}.detail-panel,.inquiry-panel{background:var(--white);border:1px solid var(--line);box-shadow:0 12px 35px rgba(40,25,15,.07)}.gallery-main{height:390px;background:linear-gradient(135deg,var(--maroon),#2b1718);color:var(--gold);display:grid;place-items:center;overflow:hidden;font:600 23px "Playfair Display"}.gallery-main img{width:100%;height:100%;object-fit:cover;display:block}.gallery-thumbs{display:flex;gap:10px;padding:12px;overflow-x:auto}.gallery-thumb{width:88px;height:68px;flex:0 0 88px;padding:0;border:2px solid transparent;background:#eee5d8;cursor:pointer}.gallery-thumb.active{border-color:var(--gold)}.gallery-thumb img{width:100%;height:100%;object-fit:cover}.detail-copy{padding:26px}.detail-tag{font-size:11px;letter-spacing:2px;color:var(--deep-gold);font-weight:800;text-transform:uppercase}.detail-title{font:600 clamp(29px,3vw,40px)/1.18 "Playfair Display",serif;margin:10px 0}.detail-location{color:var(--muted);margin:0 0 19px}.detail-price{font-size:29px;color:var(--maroon);font-weight:800}.detail-price small{display:block;color:var(--muted);font-size:13px;font-weight:500;margin-top:4px}.spec-grid{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line);border-left:1px solid var(--line);margin:22px 0}.spec{padding:14px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}.spec span{display:block;color:var(--muted);font-size:12px;margin-bottom:5px}.spec strong{font-size:15px}.description{color:#625b53;line-height:1.75;white-space:pre-line}.inquiry-panel{border-top:4px solid var(--maroon);padding:26px;position:sticky;top:22px}.inquiry-panel h3{font:600 25px "Playfair Display",serif;margin:0 0 6px}.inquiry-intro{font-size:13px;color:var(--muted);line-height:1.6;margin:0 0 20px}.inquiry-form{display:grid;gap:13px}.inquiry-form label{font-size:12px;font-weight:700}.inquiry-form input,.inquiry-form textarea{display:block;width:100%;margin-top:6px;border:1px solid var(--line);background:#fff;padding:12px;font:14px "DM Sans",sans-serif;color:var(--black)}.inquiry-form textarea{min-height:115px;resize:vertical}.inquiry-form input:focus,.inquiry-form textarea:focus{outline:2px solid #d6a72c66;border-color:var(--deep-gold)}.inquiry-submit{width:100%;text-align:center}.inquiry-message{padding:12px;margin:0 0 14px;font-size:13px;line-height:1.5}.inquiry-message.success{background:#edf4e8;color:#315b45}.inquiry-message.error{background:#f9e9e6;color:#641a27}.honeypot{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}.photos-warning{background:#fff8e8;color:#766034;padding:12px 15px;margin:0 0 18px;font-size:13px}.not-found{max-width:800px;margin:0 auto;background:var(--white);padding:35px;border-top:4px solid var(--maroon)}
    @media(max-width:900px){.detail-layout{grid-template-columns:1fr}.inquiry-panel{position:static}.detail-hero .hero-content{padding:70px 28px}}
    @media(max-width:560px){.detail-hero .hero-content{padding:76px 24px 38px}.detail-section{padding:35px 18px}.gallery-main{height:270px}.detail-copy,.inquiry-panel{padding:20px}.detail-title{font-size:29px}}
  </style>
</head>
<body>
  <button class="menu-btn" id="menuBtn" aria-label="Open navigation" aria-expanded="false">☰</button>
  <aside class="sidebar" id="sidebar">
    <div class="brand"><div class="brand-mark"><img src="Brand%20Icon.png" alt="SPARTAN CREST Realty and Appraisal logo" width="45" height="45"></div><div><h1>SPARTAN CREST</h1><span>Realty and Appraisal</span></div></div>
    <nav aria-label="Main navigation">
      <a href="homepage.html" class="nav-link">⌂ <span>Home</span></a>
      <a href="about_us.html" class="nav-link">◈ <span>About Us</span></a>
      <a href="services.html" class="nav-link">◆ <span>Services</span></a>
      <a href="properties.html" class="nav-link active" aria-current="page">▦ <span>Properties</span></a>
      <a href="contact.html" class="nav-link">✉ <span>Contact</span></a>
      <a href="image_upload.html" class="nav-link">↥ <span>Upload Photos</span></a>
    </nav>
    <div class="sidebar-footer"><p>“we help build empires,<br>one property at a time”</p></div>
  </aside>
  <main>
    <section class="hero detail-hero"><div class="hero-content"><p class="eyebrow">SPARTAN CREST REALTY AND APPRAISAL</p><h2>Every Property.<br><em>A New Possibility.</em></h2><p class="hero-text">Discover the details and connect with our team about a property you love.</p></div></section>
    <section class="section detail-section">
      <?php if (!$property): ?>
        <div class="not-found"><p class="eyebrow">PROPERTY NOT FOUND</p><h2>We couldn't find that listing.</h2><p>It may have been removed or the link may be incomplete.</p><a class="btn btn-gold" href="properties.html">Back to Properties</a></div>
      <?php else: ?>
        <a class="back-link" href="properties.html">← Back to Properties</a>
        <?php if ($imagesUnavailable): ?><p class="photos-warning">The photo gallery table isn’t set up yet. Import <code>property_images.sql</code> to show listing photos.</p><?php endif; ?>
        <div class="detail-layout">
          <article class="detail-panel">
            <div class="gallery-main" id="galleryMain">
              <?php if ($images): ?><img src="<?= h($images[0]['image_path']) ?>" alt="<?= h($images[0]['alt_text'] ?: $property['property_title']) ?>" id="mainPhoto">
              <?php else: ?>Property photos coming soon<?php endif; ?>
            </div>
            <?php if (count($images) > 1): ?><div class="gallery-thumbs" aria-label="Property photos"><?php foreach ($images as $index => $image): ?><button class="gallery-thumb<?= $index === 0 ? ' active' : '' ?>" type="button" data-src="<?= h($image['image_path']) ?>" data-alt="<?= h($image['alt_text'] ?: $property['property_title']) ?>" aria-label="Show photo <?= $index + 1 ?>"><img src="<?= h($image['image_path']) ?>" alt=""></button><?php endforeach; ?></div><?php endif; ?>
            <div class="detail-copy">
              <span class="detail-tag"><?= h($typeLabel) ?></span>
              <h1 class="detail-title"><?= h($property['property_title']) ?></h1>
              <p class="detail-location">⌖ <?= h($property['location']) ?></p>
              <div class="detail-price"><?= money($property['selling_price']) ?><?php if ($pricePerSqm !== null): ?><small><?= money($pricePerSqm) ?> per sqm</small><?php endif; ?></div>
              <div class="spec-grid"><div class="spec"><span>Land area</span><strong><?= $property['land_area'] !== null ? h(number_format((float)$property['land_area'], 2)) . ' sqm' : 'Not specified' ?></strong></div><div class="spec"><span>Building floor area</span><strong><?= $property['building_floor_area'] !== null ? h(number_format((float)$property['building_floor_area'], 2)) . ' sqm' : 'Not specified' ?></strong></div></div>
              <?php if (trim((string)$property['description']) !== ''): ?><h2>About this property</h2><p class="description"><?= h($property['description']) ?></p><?php endif; ?>
            </div>
          </article>
          <aside class="inquiry-panel" id="contact-broker">
            <h3>Interested in this property?</h3>
            <p class="inquiry-intro">Send an inquiry to SPARTAN CREST Realty and Appraisal team. Include your preferred contact number and we’ll follow up about this listing.</p>
            <?php if ($inquiryStatus === 'sent'): ?><p class="inquiry-message success">Thank you. Your inquiry was saved and the broker can follow up with you.</p><?php elseif ($inquiryStatus === 'invalid'): ?><p class="inquiry-message error">Please check your name, email, and message, then try again.</p><?php elseif ($inquiryStatus === 'error'): ?><p class="inquiry-message error">We couldn’t save your inquiry. Please try again or contact us directly.</p><?php endif; ?>
            <form class="inquiry-form" action="submit_inquiry.php" method="post">
              <input type="hidden" name="property_id" value="<?= (int)$property['id'] ?>">
              <label>Your name<input name="visitor_name" type="text" maxlength="120" required autocomplete="name"></label>
              <label>Email address<input name="email" type="email" maxlength="190" required autocomplete="email"></label>
              <label>Phone number <span style="font-weight:400;color:var(--muted)">(optional)</span><input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>
              <label>Message<textarea name="message" maxlength="3000" required>Hi, I’m interested in <?= h($property['property_title']) ?>. Please contact me with more information.</textarea></label>
              <label class="honeypot" aria-hidden="true">Leave this field empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
              <button class="btn btn-gold inquiry-submit" type="submit">Contact the Broker</button>
            </form>
            <p class="upload-note">Your inquiry is saved with this property so the website admin can follow up.</p>
          </aside>
        </div>
      <?php endif; ?>
    </section>
    <footer><div><strong>SPARTAN CREST Realty and Appraisal</strong><br><small>we help build empires, one property at a time</small></div><small>© <?= date('Y') ?> SPARTAN CREST Realty and Appraisal. All rights reserved.</small></footer>
  </main>
  <script>
    const menuBtn=document.querySelector('#menuBtn'),sidebar=document.querySelector('#sidebar');menuBtn.addEventListener('click',()=>{const open=sidebar.classList.toggle('open');menuBtn.setAttribute('aria-expanded',String(open));});sidebar.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{sidebar.classList.remove('open');menuBtn.setAttribute('aria-expanded','false');}));
    document.querySelectorAll('.gallery-thumb').forEach(button=>button.addEventListener('click',()=>{document.querySelector('#mainPhoto').src=button.dataset.src;document.querySelector('#mainPhoto').alt=button.dataset.alt;document.querySelectorAll('.gallery-thumb').forEach(thumb=>thumb.classList.remove('active'));button.classList.add('active');}));
  </script>
</body>
</html>
