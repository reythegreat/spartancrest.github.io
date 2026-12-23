const PROPERTY_TYPES = [
  "agricultural",
  "house & lot",
  "lot only",
  "residential",
  "condominium",
  "commercial",
  "industrial warehouse"
];

const ALLOWED_ORIGINS = [
  "https://reythegreat.github.io",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
];

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
}

function response(request, data, status = 200) {
  const origin = request.headers.get("Origin") || "";
  return json(
    data,
    status,
    ALLOWED_ORIGINS.includes(origin) ? origin : "null"
  );
}

function getOrigin(request) {
  const origin = request.headers.get("Origin") || "";
  return ALLOWED_ORIGINS.includes(origin) ? origin : "null";
}

function validNumber(value) {
  return value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(Number(value));
}

async function authenticate(request, env) {
  const token = request.headers.get("Authorization") || "";

  return Boolean(
    env.ADMIN_TOKEN &&
    token === `Bearer ${env.ADMIN_TOKEN}`
  );
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, i + chunkSize)
    );
  }

  return btoa(binary);
}

async function uploadToGitHub(env, file, propertyId) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN is not configured.");
  }

  const extensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };

  const extension = extensions[file.type];

  if (!extension) {
    throw new Error("Unsupported image format.");
  }

  const filename =
    `property-${propertyId}-${crypto.randomUUID()}.${extension}`;

  const filePath = `properties/images/${filename}`;

  const bytes = new Uint8Array(await file.arrayBuffer());

  const githubResponse = await fetch(
    `https://api.github.com/repos/reythegreat/spartancrest.github.io/contents/${filePath}`,
    {
      method: "PUT",
      headers: {
  "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
  "Accept": "application/vnd.github+json",
  "Content-Type": "application/json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "SPARTAN-CREST-Property-API"
},
      body: JSON.stringify({
        message: `Upload property ${propertyId} photo`,
        content: bytesToBase64(bytes),
        branch: "main"
      })
    }
  );

  if (!githubResponse.ok) {
  const errorText = await githubResponse.text();

  let githubMessage = errorText;

  try {
    const errorData = JSON.parse(errorText);
    githubMessage = errorData.message || errorText;
  } catch (e) {}

  console.error("GitHub upload failed:", githubResponse.status, githubMessage);

  throw new Error(
    `GitHub API error ${githubResponse.status}: ${githubMessage}`
  );
}

  return `https://raw.githubusercontent.com/reythegreat/spartancrest.github.io/main/${filePath}`;
}
function validateProperty(data) {
  if (!PROPERTY_TYPES.includes(data.property_type)) {
    return "Invalid property type.";
  }

  if (!data.property_title?.trim()) {
    return "Property title is required.";
  }

  if (!data.location?.trim()) {
    return "Property location is required.";
  }

  if (!validNumber(data.selling_price) ||
      Number(data.selling_price) <= 0) {
    return "A valid selling price is required.";
  }

  return null;
}

function cleanProperty(data) {
  return {
    property_type: data.property_type,
    property_title: data.property_title.trim(),
    location: data.location.trim(),
    land_area: validNumber(data.land_area)
      ? Number(data.land_area) : null,
    building_floor_area: validNumber(data.building_floor_area)
      ? Number(data.building_floor_area) : null,
    selling_price: Number(data.selling_price),
    price_per_sqm: validNumber(data.price_per_sqm)
      ? Number(data.price_per_sqm) : null,
    description: data.description || "",
    status: data.status || "available"
  };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const origin = getOrigin(request);

    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization"
        }
      });
    }

    try {
      // API health check
      if (path === "/health") {
        return response(request, {
          success: true,
          message: "SPARTAN CREST Property API is running."
        });
      }
      
      // UPLOAD PROPERTY PHOTO
if (method === "POST" && path === "/api/upload-photo") {

  const token = request.headers.get("Authorization") || "";

  if (!env.PHOTO_TOKEN ||
      token !== `Bearer ${env.PHOTO_TOKEN}`) {
    return response(request, {
      success: false,
      message: "Unauthorized."
    }, 401);
  }

  if (!env.GITHUB_TOKEN) {
    return response(request, {
      success: false,
      message: "GitHub upload is not configured."
    }, 500);
  }

  const formData = await request.formData();

  const propertyId = Number(formData.get("property_id"));
  const altText = String(formData.get("alt_text") || "");
  const isPrimary = formData.get("is_primary") === "true";
  const file = formData.get("image");

  if (!Number.isInteger(propertyId) || propertyId <= 0) {
    return response(request, {
      success: false,
      message: "A valid property ID is required."
    }, 400);
  }

  if (!file || typeof file.arrayBuffer !== "function") {
    return response(request, {
      success: false,
      message: "Please select an image."
    }, 400);
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    return response(request, {
      success: false,
      message: "Only JPEG, PNG, and WebP images are allowed."
    }, 400);
  }

  if (file.size > 5 * 1024 * 1024) {
    return response(request, {
      success: false,
      message: "Image must not exceed 5 MB."
    }, 400);
  }

  if (file.size === 0) {
    return response(request, {
      success: false,
      message: "The selected image is empty."
    }, 400);
  }

  const property = await env.DB.prepare(
    "SELECT id FROM properties WHERE id = ?"
  ).bind(propertyId).first();

  if (!property) {
    return response(request, {
      success: false,
      message: "Property not found."
    }, 404);
  }

  // Upload image to GitHub
  const imageUrl = await uploadToGitHub(
    env,
    file,
    propertyId
  );

  // Determine image sorting order
  const orderResult = await env.DB.prepare(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM property_images
     WHERE property_id = ?`
  ).bind(propertyId).first();

  const sortOrder = orderResult.next_order;

  // Remove primary status from previous images if needed
  if (isPrimary) {
    await env.DB.prepare(
      "UPDATE property_images SET is_primary = 0 WHERE property_id = ?"
    ).bind(propertyId).run();
  }

  // Save image information in D1
  const result = await env.DB.prepare(
    `INSERT INTO property_images
     (property_id, image_path, alt_text, is_primary, sort_order)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(
    propertyId,
    imageUrl,
    altText,
    isPrimary ? 1 : 0,
    sortOrder
  ).run();

  return response(request, {
    success: true,
    message: "Property photo uploaded successfully.",
    data: {
      id: result.meta.last_row_id,
      property_id: propertyId,
      image_path: imageUrl,
      alt_text: altText,
      is_primary: isPrimary ? 1 : 0
    }
  }, 201);
}
      // GET property listings
      if (method === "GET" &&
          ["/api/listings", "/api/properties"].includes(path)) {

        const type = url.searchParams.get("type");
        const q = url.searchParams.get("q");
        const minPrice = url.searchParams.get("min_price");
        const maxPrice = url.searchParams.get("max_price");

        const limit = Math.min(
          Math.max(Number(url.searchParams.get("limit")) || 20, 1),
          100
        );

        const offset = Math.max(
          Number(url.searchParams.get("offset")) || 0,
          0
        );

        let where = [];
        let params = [];

        if (type && PROPERTY_TYPES.includes(type)) {
          where.push("property_type = ?");
          params.push(type);
        }

        if (q) {
          where.push("(property_title LIKE ? OR location LIKE ?)");
          params.push(`%${q}%`, `%${q}%`);
        }

        if (validNumber(minPrice)) {
          where.push("selling_price >= ?");
          params.push(Number(minPrice));
        }

        if (validNumber(maxPrice)) {
          where.push("selling_price <= ?");
          params.push(Number(maxPrice));
        }

        const condition = where.length
          ? "WHERE " + where.join(" AND ")
          : "";

        const countResult = await env.DB.prepare(
          `SELECT COUNT(*) AS total FROM properties ${condition}`
        ).bind(...params).first();

        const result = await env.DB.prepare(
          `SELECT * FROM properties ${condition}
           ORDER BY created_at DESC
           LIMIT ? OFFSET ?`
        ).bind(...params, limit, offset).all();

        const items = result.results || [];

        for (const item of items) {
          const images = await env.DB.prepare(
            `SELECT image_path, alt_text, is_primary
             FROM property_images
             WHERE property_id = ?
             ORDER BY is_primary DESC, sort_order ASC`
          ).bind(item.id).all();

          item.images = images.results || [];
          item.image_path = item.images[0]?.image_path || null;
          item.alt_text = item.images[0]?.alt_text || null;
        }

        return response(request, {
          success: true,
          message: "Properties retrieved successfully.",
          data: {
            items,
            total: countResult.total,
            limit,
            offset
          }
        });
      }

      // GET one property
      if (method === "GET" &&
          ["/api/property", "/api/properties"].includes(path)) {

        const id = Number(url.searchParams.get("id"));

        if (!Number.isInteger(id) || id <= 0) {
          return response(request, {
            success: false,
            message: "A valid property ID is required."
          }, 400);
        }

        const property = await env.DB.prepare(
          "SELECT * FROM properties WHERE id = ?"
        ).bind(id).first();

        if (!property) {
          return response(request, {
            success: false,
            message: "Property not found."
          }, 404);
        }

        const images = await env.DB.prepare(
          `SELECT * FROM property_images
           WHERE property_id = ?
           ORDER BY is_primary DESC, sort_order ASC`
        ).bind(id).all();

        property.images = images.results || [];

        return response(request, {
          success: true,
          data: property
        });
      }

      // Create property
      if (method === "POST" && path === "/api/property") {
        if (!(await authenticate(request, env))) {
          return response(request, {
            success: false,
            message: "Unauthorized."
          }, 401);
        }

        const data = await request.json();
        const error = validateProperty(data);

        if (error) {
          return response(request, {
            success: false,
            message: error
          }, 400);
        }

        const p = cleanProperty(data);

        const result = await env.DB.prepare(
          `INSERT INTO properties
           (property_type, property_title, location, land_area,
            building_floor_area, selling_price, price_per_sqm, description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          p.property_type,
          p.property_title,
          p.location,
          p.land_area,
          p.building_floor_area,
          p.selling_price,
          p.price_per_sqm,
          p.description
        ).run();

        return response(request, {
          success: true,
          message: "Property added successfully.",
          data: { id: result.meta.last_row_id }
        }, 201);
      }

      // Update property
      if (method === "PUT" && path === "/api/property") {
        if (!(await authenticate(request, env))) {
          return response(request, {
            success: false,
            message: "Unauthorized."
          }, 401);
        }

        const id = Number(url.searchParams.get("id"));
        const data = await request.json();

        if (!Number.isInteger(id) || id <= 0) {
          return response(request, {
            success: false,
            message: "A valid property ID is required."
          }, 400);
        }

        const error = validateProperty(data);

        if (error) {
          return response(request, {
            success: false,
            message: error
          }, 400);
        }

        const p = cleanProperty(data);

        const result = await env.DB.prepare(
          `UPDATE properties SET
           property_type = ?, property_title = ?, location = ?,
           land_area = ?, building_floor_area = ?,
           selling_price = ?, price_per_sqm = ?,
           description = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        ).bind(
          p.property_type,
          p.property_title,
          p.location,
          p.land_area,
          p.building_floor_area,
          p.selling_price,
          p.price_per_sqm,
          p.description,
          id
        ).run();

        if (!result.meta.changes) {
          return response(request, {
            success: false,
            message: "Property not found."
          }, 404);
        }

        return response(request, {
          success: true,
          message: "Property updated successfully."
        });
      }

      // Delete property
      if (method === "DELETE" && path === "/api/property") {
        if (!(await authenticate(request, env))) {
          return response(request, {
            success: false,
            message: "Unauthorized."
          }, 401);
        }

        const id = Number(url.searchParams.get("id"));

        if (!Number.isInteger(id) || id <= 0) {
          return response(request, {
            success: false,
            message: "A valid property ID is required."
          }, 400);
        }

        await env.DB.prepare(
          "DELETE FROM properties WHERE id = ?"
        ).bind(id).run();

        return response(request, {
          success: true,
          message: "Delete request completed."
        });
      }
      // GET PROFESSIONAL UPDATES
if (method === "GET" && path === "/api/professional-updates") {

  const result = await env.DB.prepare(
    `SELECT id, image_path, caption, sort_order, created_at
     FROM professional_updates
     ORDER BY sort_order ASC, created_at DESC`
  ).all();

  return response(request, {
    success: true,
    message: "Professional updates retrieved successfully.",
    data: result.results || []
  });
}
        
// UPDATE PROFESSIONAL UPDATE
if (method === "PUT" && path === "/api/professional-updates") {

  const token = request.headers.get("Authorization") || "";

  if (!env.PHOTO_TOKEN || token !== `Bearer ${env.PHOTO_TOKEN}`) {
    return response(request, {
      success: false,
      message: "Unauthorized."
    }, 401);
  }

  const id = Number(url.searchParams.get("id"));

  if (!Number.isInteger(id) || id <= 0) {
    return response(request, {
      success: false,
      message: "A valid photo ID is required."
    }, 400);
  }

  const data = await request.json();

  const caption = String(data.caption ?? "");
  const sortOrder = Number(data.sort_order);

  if (!Number.isInteger(sortOrder) || sortOrder < 0) {
    return response(request, {
      success: false,
      message: "Invalid display order."
    }, 400);
  }

  const result = await env.DB.prepare(
    `UPDATE professional_updates
     SET caption = ?, sort_order = ?
     WHERE id = ?`
  ).bind(caption, sortOrder, id).run();

  if (!result.meta.changes) {
    return response(request, {
      success: false,
      message: "Photo not found."
    }, 404);
  }

  return response(request, {
    success: true,
    message: "Professional update successfully updated."
  });
}


// DELETE PROFESSIONAL UPDATE
if (method === "DELETE" && path === "/api/professional-updates") {

  const token = request.headers.get("Authorization") || "";

  if (!env.PHOTO_TOKEN || token !== `Bearer ${env.PHOTO_TOKEN}`) {
    return response(request, {
      success: false,
      message: "Unauthorized."
    }, 401);
  }

  const id = Number(url.searchParams.get("id"));

  if (!Number.isInteger(id) || id <= 0) {
    return response(request, {
      success: false,
      message: "A valid photo ID is required."
    }, 400);
  }

  const result = await env.DB.prepare(
    "DELETE FROM professional_updates WHERE id = ?"
  ).bind(id).run();

  if (!result.meta.changes) {
    return response(request, {
      success: false,
      message: "Photo not found."
    }, 404);
  }

  return response(request, {
    success: true,
    message: "Professional update deleted successfully."
  });
}

      // Serve website files for non-API requests
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      return response(request, {
        success: false,
        message: "API endpoint not found."
      }, 404);

    } catch (error) {
      return response(request, {
        success: false,
        message: "Server error.",
        error: error.message
      }, 500);
    }
  }
};
