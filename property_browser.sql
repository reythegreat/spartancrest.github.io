CREATE DATABASE IF NOT EXISTS property_browser
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE property_browser;

CREATE TABLE IF NOT EXISTS properties (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  property_type ENUM('agricultural', 'house & lot', 'lot only', 'condominium', 'commercial') NOT NULL,
  property_title VARCHAR(200) NOT NULL,
  location VARCHAR(255) NOT NULL,
  land_area DECIMAL(12,2) NULL,
  building_floor_area DECIMAL(12,2) NULL,
  selling_price DECIMAL(15,2) NOT NULL,
  price_per_sqm DECIMAL(15,2) NULL,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_properties_type (property_type),
  KEY idx_properties_price (selling_price),
  KEY idx_properties_location (location),
  CONSTRAINT chk_properties_land_area CHECK (land_area IS NULL OR land_area > 0),
  CONSTRAINT chk_properties_building_area CHECK (building_floor_area IS NULL OR building_floor_area > 0),
  CONSTRAINT chk_properties_selling_price CHECK (selling_price >= 0),
  CONSTRAINT chk_properties_price_per_sqm CHECK (price_per_sqm IS NULL OR price_per_sqm >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS property_inquiries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  property_id INT UNSIGNED NOT NULL,
  visitor_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(40) NULL,
  message TEXT NOT NULL,
  status ENUM('new', 'contacted', 'closed') NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_property_inquiries_property (property_id),
  KEY idx_property_inquiries_status (status),
  CONSTRAINT fk_property_inquiries_property
    FOREIGN KEY (property_id) REFERENCES properties(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS property_images (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  property_id INT UNSIGNED NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  alt_text VARCHAR(200) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_property_images_property (property_id),
  CONSTRAINT fk_property_images_property
    FOREIGN KEY (property_id) REFERENCES properties(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
