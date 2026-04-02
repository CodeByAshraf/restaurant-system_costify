# O-Cash v5.0 — Database Setup Guide

## Quick Start

### 1. Install server dependencies
```bash
cd server
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env — at minimum change DB_ENCRYPTION_KEY
```

### 3. Start the API server
```bash
# Development (auto-reload)
npm run dev

# Production
npm start
```

### 4. Start the frontend
```bash
# From project root
npm run dev
```

### 5. Open the app
Navigate to **Settings → قاعدة البيانات** in the sidebar.

---

## SQL Server Requirements

| Requirement | Detail |
|---|---|
| SQL Server version | 2014 or newer |
| Authentication | SQL Server Authentication (not Windows Auth) |
| TCP/IP | Must be enabled in SQL Server Configuration Manager |
| Port | Default 1433 (or custom) |
| Firewall | Allow TCP on the SQL port |

### Enable TCP/IP in SQL Server:
1. Open **SQL Server Configuration Manager**
2. Go to **SQL Server Network Configuration → Protocols for MSSQLSERVER**
3. Right-click **TCP/IP** → **Enable**
4. Restart the SQL Server service

---

## Connection String Formats

| Scenario | Server field | Instance field |
|---|---|---|
| Default instance | `localhost` | *(empty)* |
| Named instance | `localhost` | `SQLEXPRESS` |
| IP + port | `192.168.1.10` | *(empty)* |
| Remote named | `myserver.domain.com` | `PROD` |

---

## Security Notes

- The password is encrypted with **AES-256-CBC** before being written to `database.json`
- The encryption key comes from `DB_ENCRYPTION_KEY` environment variable
- **Never commit `database.json` or `.env` to source control**
- Add both to `.gitignore`

---

## File Structure

```
server/
├── config/
│   ├── dbManager.js      ← Pool manager + encryption
│   └── database.json     ← Encrypted config (auto-created, gitignored)
├── middleware/
│   └── requireDb.js      ← Gates API routes behind DB connection
├── routes/
│   └── dbSettings.js     ← /api/settings/* endpoints
├── index.js              ← Express entry point
├── package.json
└── .env.example

src/
├── modules/
│   └── DatabaseSettings.jsx   ← UI form
└── hooks/
    └── useDbStatus.js         ← Frontend DB status hook
```

---

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Server health + DB status |
| `GET` | `/api/settings/db-status` | Current pool status |
| `GET` | `/api/settings/db-config` | Saved config (password redacted) |
| `POST` | `/api/settings/test-db-config` | Test without saving |
| `POST` | `/api/settings/save-db-config` | Test + save + hot-reload pool |
| `DELETE` | `/api/settings/db-config` | Remove config (reset to setup) |

---

## Error Codes

| Code | HTTP | Meaning |
|---|---|---|
| `DB_NOT_CONFIGURED` | 503 | No `database.json` — show setup page |
| `DB_UNAVAILABLE` | 503 | Config exists but pool is down |
| `CONNECTION_FAILED` | 400 | Test failed — bad credentials / unreachable |
| `VALIDATION_ERROR` | 400 | Missing required fields |
| `POOL_RELOAD_FAILED` | 207 | Saved but pool reload failed — restart server |
