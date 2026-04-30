const sqlite3 = require("sqlite3").verbose();
const crypto = require("crypto");

const db = new sqlite3.Database("db.sqlite");

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hashed = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hashed}`;
}

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'fournisseur')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS fournisseurs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT,
      city TEXT,
      phone TEXT,
      lat REAL,
      lng REAL,
      description TEXT DEFAULT '',
      user_id INTEGER UNIQUE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);
  db.run("ALTER TABLE fournisseurs ADD COLUMN description TEXT DEFAULT ''", () => {});
  db.run("ALTER TABLE fournisseurs ADD COLUMN user_id INTEGER UNIQUE", () => {});

  db.run(`
    CREATE TABLE IF NOT EXISTS invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL,
      expires_at DATETIME NOT NULL,
      accepted_at DATETIME,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  const adminHash = hashPassword("admin123");
  db.run(
    "INSERT OR IGNORE INTO users (email, password_hash, role) VALUES (?, ?, 'admin')",
    ["admin@fournisseurs.local", adminHash]
  );

  const stmt = db.prepare(`
    INSERT INTO fournisseurs (name, category, city, phone, lat, lng, description)
    SELECT ?, ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM fournisseurs WHERE name = ?)
  `);

  stmt.run(
    "Plomberie Express",
    "plombier",
    "Tunis",
    "+21612345678",
    36.8065,
    10.1815,
    "Interventions rapides pour plomberie residentielle.",
    "Plomberie Express"
  );
  stmt.run(
    "Top Carrelage",
    "carrelage",
    "Sousse",
    "+21698765432",
    35.8256,
    10.6084,
    "Pose de carrelage interieur et exterieur.",
    "Top Carrelage"
  );
  stmt.run(
    "Electro Pro",
    "electricien",
    "Tunis",
    "+21655667788",
    36.81,
    10.17,
    "Installation et depannage electrique.",
    "Electro Pro"
  );
  stmt.run(
    "Ciment Nord",
    "ciment",
    "Bizerte",
    "+21699887766",
    37.2746,
    9.8739,
    "Materiaux de ciment et livraison chantier.",
    "Ciment Nord"
  );
  stmt.finalize();
});

db.close(() => {
  console.log("Database initialized.");
  console.log("Default admin: admin@fournisseurs.local / admin123");
});