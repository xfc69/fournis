const crypto = require("crypto");
const sqlite3 = require("sqlite3").verbose();

const db = new sqlite3.Database("db.sqlite");

function json(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hashed = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hashed}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hashed] = stored.split(":");
  const candidate = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hashed), Buffer.from(candidate));
}

function extractToken(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  return auth.slice(7);
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

async function getSessionUser(req) {
  const token = extractToken(req);
  if (!token) return null;

  const session = await dbGet(
    `SELECT s.token, s.user_id, s.expires_at, u.role
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    [token]
  );

  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await dbRun("DELETE FROM sessions WHERE token = ?", [token]);
    return null;
  }
  return session;
}

async function handleApi(req, res, url) {
  try {
    if (req.method === "GET" && url.pathname === "/api/fournisseurs") {
      const category = url.searchParams.get("category");
      const city = url.searchParams.get("city");
      const query = url.searchParams.get("q");
      const sort = url.searchParams.get("sort");

      let sql = "SELECT id, name, category, city, phone, lat, lng, description FROM fournisseurs WHERE 1=1";
      const params = [];

      if (query && query.trim()) {
        const raw = query.trim().replace(/[%_\x00]/g, "");
        if (raw.length) {
          const needle = `%${raw.toLowerCase()}%`;
          sql +=
            " AND (LOWER(name) LIKE ? OR LOWER(IFNULL(category,'')) LIKE ? OR LOWER(IFNULL(city,'')) LIKE ? OR LOWER(IFNULL(description,'')) LIKE ?)";
          params.push(needle, needle, needle, needle);
        }
      }

      if (category) {
        sql += " AND category = ?";
        params.push(category);
      }
      if (city) {
        sql += " AND city = ?";
        params.push(city);
      }

      if (sort === "city") sql += " ORDER BY city COLLATE NOCASE ASC, name COLLATE NOCASE ASC";
      else sql += " ORDER BY name COLLATE NOCASE ASC";

      const rows = await dbAll(sql, params);
      return json(res, 200, rows);
    }

    if (req.method === "GET" && url.pathname === "/api/fournisseurs/meta") {
      const rows = await dbAll(
        `SELECT TRIM(IFNULL(category, '')) AS category, TRIM(IFNULL(city, '')) AS city
         FROM fournisseurs`
      );

      const categories = [...new Set(rows.map((row) => row.category).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" })
      );
      const cities = [...new Set(rows.map((row) => row.city).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" })
      );

      return json(res, 200, { categories, cities });
    }

    if (req.method === "POST" && url.pathname === "/api/auth/login") {
      const { email, password } = await parseBody(req);
      const user = await dbGet("SELECT * FROM users WHERE email = ?", [email]);
      if (!user || !verifyPassword(password || "", user.password_hash)) {
        return json(res, 401, { error: "Invalid credentials." });
      }

      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
      await dbRun("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", [
        token,
        user.id,
        expiresAt,
      ]);

      return json(res, 200, { token, role: user.role });
    }

    if (req.method === "GET" && url.pathname === "/api/invites/details") {
      const token = url.searchParams.get("token");
      const invite = await dbGet(
        "SELECT id, email, expires_at, accepted_at FROM invites WHERE token = ?",
        [token]
      );
      if (!invite) return json(res, 404, { error: "Invite not found." });
      if (invite.accepted_at) return json(res, 400, { error: "Invite already used." });
      if (new Date(invite.expires_at).getTime() < Date.now()) {
        return json(res, 400, { error: "Invite expired." });
      }
      return json(res, 200, invite);
    }

    if (req.method === "POST" && url.pathname === "/api/invites/activate") {
      const body = await parseBody(req);
      const { token, password, name, category, city, phone, lat, lng, description } = body;

      if (!token || !password || !name) {
        return json(res, 400, { error: "Token, name and password are required." });
      }

      const invite = await dbGet("SELECT * FROM invites WHERE token = ?", [token]);
      if (!invite) return json(res, 404, { error: "Invite not found." });
      if (invite.accepted_at) return json(res, 400, { error: "Invite already used." });
      if (new Date(invite.expires_at).getTime() < Date.now()) {
        return json(res, 400, { error: "Invite expired." });
      }

      const passwordHash = hashPassword(password);
      const newUser = await dbRun(
        "INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'fournisseur')",
        [invite.email, passwordHash]
      );
      await dbRun(
        `INSERT INTO fournisseurs
         (name, category, city, phone, lat, lng, description, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, category || "", city || "", phone || "", lat || null, lng || null, description || "", newUser.lastID]
      );
      await dbRun("UPDATE invites SET accepted_at = CURRENT_TIMESTAMP WHERE id = ?", [invite.id]);
      return json(res, 200, { message: "Invite activated. You can now login." });
    }

    const sessionUser = await getSessionUser(req);

    if (req.method === "POST" && url.pathname === "/api/auth/logout") {
      const token = extractToken(req);
      if (token) await dbRun("DELETE FROM sessions WHERE token = ?", [token]);
      return json(res, 200, { message: "Logged out." });
    }

    if (req.method === "GET" && url.pathname === "/api/me") {
      if (!sessionUser) return json(res, 401, { error: "Unauthorized." });
      if (sessionUser.role === "admin") return json(res, 200, { role: "admin" });
      const fournisseur = await dbGet("SELECT * FROM fournisseurs WHERE user_id = ?", [sessionUser.user_id]);
      return json(res, 200, { role: "fournisseur", fournisseur });
    }

    if (req.method === "POST" && url.pathname === "/api/admin/invites") {
      if (!sessionUser || sessionUser.role !== "admin") return json(res, 403, { error: "Forbidden." });
      const { email } = await parseBody(req);
      if (!email) return json(res, 400, { error: "Email is required." });

      const token = crypto.randomBytes(24).toString("hex");
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 10).toISOString();
      await dbRun("INSERT INTO invites (email, token, expires_at, created_by) VALUES (?, ?, ?, ?)", [
        email,
        token,
        expiresAt,
        sessionUser.user_id,
      ]);
      return json(res, 201, { inviteLink: `/invite.html?token=${token}` });
    }

    if (req.method === "GET" && url.pathname === "/api/admin/fournisseurs") {
      if (!sessionUser || sessionUser.role !== "admin") return json(res, 403, { error: "Forbidden." });
      const rows = await dbAll("SELECT * FROM fournisseurs ORDER BY id DESC");
      return json(res, 200, rows);
    }

    if (req.method === "PUT" && url.pathname.startsWith("/api/admin/fournisseurs/")) {
      if (!sessionUser || sessionUser.role !== "admin") return json(res, 403, { error: "Forbidden." });
      const id = Number(url.pathname.split("/").pop());
      const { name, category, city, phone, lat, lng, description } = await parseBody(req);
      await dbRun(
        `UPDATE fournisseurs
         SET name = ?, category = ?, city = ?, phone = ?, lat = ?, lng = ?, description = ?
         WHERE id = ?`,
        [name, category, city, phone, lat || null, lng || null, description || "", id]
      );
      return json(res, 200, { message: "Updated." });
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/admin/fournisseurs/")) {
      if (!sessionUser || sessionUser.role !== "admin") return json(res, 403, { error: "Forbidden." });
      const id = Number(url.pathname.split("/").pop());
      await dbRun("DELETE FROM fournisseurs WHERE id = ?", [id]);
      return json(res, 200, { message: "Deleted." });
    }

    if (req.method === "PUT" && url.pathname === "/api/fournisseur/profile") {
      if (!sessionUser || sessionUser.role !== "fournisseur") return json(res, 403, { error: "Forbidden." });
      const { name, category, city, phone, lat, lng, description } = await parseBody(req);
      await dbRun(
        `UPDATE fournisseurs
         SET name = ?, category = ?, city = ?, phone = ?, lat = ?, lng = ?, description = ?
         WHERE user_id = ?`,
        [name, category, city, phone, lat || null, lng || null, description || "", sessionUser.user_id]
      );
      return json(res, 200, { message: "Profile updated." });
    }

    return json(res, 404, { error: "Not found." });
  } catch (err) {
    return json(res, 500, { error: "Server error.", details: err.message });
  }
}

module.exports = { handleApi };
