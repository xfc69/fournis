const mysql = require("mysql2/promise");
const crypto = require("crypto");

const DB_CONFIG = {
  host:     process.env.DB_HOST     || "localhost",
  port:     Number(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME     || "fournisseurs",
  multipleStatements: true,
};

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hashed = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hashed}`;
}

async function main() {
  const db = await mysql.createConnection(DB_CONFIG);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      email        VARCHAR(255) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role         ENUM('admin','fournisseur') NOT NULL,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS fournisseurs (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      name        TEXT NOT NULL,
      category    VARCHAR(255),
      city        VARCHAR(255),
      phone       VARCHAR(64),
      lat         DOUBLE,
      lng         DOUBLE,
      description TEXT DEFAULT '',
      user_id     INT UNIQUE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS invites (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      email       VARCHAR(255) NOT NULL,
      token       VARCHAR(255) UNIQUE NOT NULL,
      expires_at  DATETIME NOT NULL,
      accepted_at DATETIME,
      created_by  INT,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      token      VARCHAR(255) PRIMARY KEY,
      user_id    INT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  const adminHash = hashPassword("admin123");
  await db.execute(
    "INSERT IGNORE INTO users (email, password_hash, role) VALUES (?, ?, 'admin')",
    ["admin@fournisseurs.local", adminHash]
  );

  const seeds = [
    ["Plomberie Express", "plombier",    "Tunis",   "+21612345678", 36.8065, 10.1815, "Interventions rapides pour plomberie residentielle."],
    ["Top Carrelage",     "carrelage",   "Sousse",  "+21698765432", 35.8256, 10.6084, "Pose de carrelage interieur et exterieur."],
    ["Electro Pro",       "electricien", "Tunis",   "+21655667788", 36.81,   10.17,   "Installation et depannage electrique."],
    ["Ciment Nord",       "ciment",      "Bizerte", "+21699887766", 37.2746,  9.8739, "Materiaux de ciment et livraison chantier."],
  ];

  for (const [name, category, city, phone, lat, lng, description] of seeds) {
    await db.execute(
      `INSERT IGNORE INTO fournisseurs (name, category, city, phone, lat, lng, description)
       SELECT ?, ?, ?, ?, ?, ?, ?
       FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM fournisseurs WHERE name = ?)`,
      [name, category, city, phone, lat, lng, description, name]
    );
  }

  await db.end();

  console.log("Database initialised (MariaDB/MySQL).");
  console.log("Default admin: admin@fournisseurs.local / admin123");
}

main().catch((err) => {
  console.error("init-db failed:", err.message);
  process.exit(1);
});
