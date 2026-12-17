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
    description: data.description || ""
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
