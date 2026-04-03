'use strict'

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')

// ─── SQLite setup ─────────────────────────────────────────────────────────────
let db
function initDb() {
  const Database = require('better-sqlite3')
  const userDataPath = app.getPath('userData')
  const dbPath = path.join(userDataPath, 'cti_workbench.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  // Investigations table — stores full JSON blob for flexibility
  db.exec(`
    CREATE TABLE IF NOT EXISTS investigations (
      id TEXT PRIMARY KEY,
      domain TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_domain ON investigations (domain);
    CREATE INDEX IF NOT EXISTS idx_status ON investigations (status);
    CREATE INDEX IF NOT EXISTS idx_updated ON investigations (updated_at DESC);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attack_techniques (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      tactics TEXT,
      url TEXT,
      platforms TEXT,
      is_subtechnique INTEGER DEFAULT 0,
      parent_id TEXT
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS attack_fts
      USING fts5(id, name, description, content='attack_techniques', content_rowid='rowid');
  `)
  return db
}

// ─── Window ───────────────────────────────────────────────────────────────────
let mainWindow
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'CTI Workbench',
    backgroundColor: '#0a0e1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      devTools: process.env.NODE_ENV === 'development'
    }
  })

  mainWindow.setMenuBarVisibility(false)

  const isDev = process.env.NODE_ENV === 'development'
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.on('closed', () => { mainWindow = null })
}

app.whenReady().then(() => {
  initDb()
  createWindow()
  app.on('activate', () => { if (!mainWindow) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('quit', () => { if (db) db.close() })

// ─── IPC — Database operations ────────────────────────────────────────────────
// Save or update an investigation
ipcMain.handle('db:save', (_e, inv) => {
  try {
    const stmt = db.prepare(`
      INSERT INTO investigations (id, domain, title, status, created_at, updated_at, data)
      VALUES (@id, @domain, @title, @status, @created_at, @updated_at, @data)
      ON CONFLICT(id) DO UPDATE SET
        domain = excluded.domain,
        title  = excluded.title,
        status = excluded.status,
        updated_at = excluded.updated_at,
        data   = excluded.data
    `)
    stmt.run({
      id: inv.id,
      domain: inv.domain,
      title: inv.title,
      status: inv.status,
      created_at: inv.createdAt,
      updated_at: inv.updatedAt,
      data: JSON.stringify(inv)
    })
    return { ok: true }
  } catch (err) {
    console.error('db:save', err)
    return { ok: false, error: err.message }
  }
})

// Get all investigations (metadata + full data)
ipcMain.handle('db:all', () => {
  try {
    const rows = db.prepare('SELECT data FROM investigations ORDER BY updated_at DESC').all()
    return rows.map(r => JSON.parse(r.data))
  } catch (err) {
    console.error('db:all', err)
    return []
  }
})

// Get single investigation by id
ipcMain.handle('db:get', (_e, id) => {
  try {
    const row = db.prepare('SELECT data FROM investigations WHERE id = ?').get(id)
    return row ? JSON.parse(row.data) : null
  } catch (err) {
    console.error('db:get', err)
    return null
  }
})

// Delete investigation
ipcMain.handle('db:delete', (_e, id) => {
  try {
    db.prepare('DELETE FROM investigations WHERE id = ?').run(id)
    return { ok: true }
  } catch (err) {
    console.error('db:delete', err)
    return { ok: false, error: err.message }
  }
})

// ─── IPC — Settings (API key etc.) ───────────────────────────────────────────
ipcMain.handle('settings:get', (_e, key) => {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
    return row ? row.value : null
  } catch { return null }
})

ipcMain.handle('settings:set', (_e, key, value) => {
  try {
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err.message }
  }
})

// ─── IPC — Claude API (secure — key never exposed to renderer) ────────────────
ipcMain.handle('claude:run', async (_e, { system, user }) => {
  try {
    const keyRow = db.prepare("SELECT value FROM settings WHERE key = 'anthropic_api_key'").get()
    if (!keyRow?.value) return { ok: false, error: 'NO_API_KEY' }

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': keyRow.value,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system,
        messages: [{ role: 'user', content: String(user).replace(/[<>]/g, '').slice(0, 5000) }]
      })
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      return { ok: false, error: err.error?.message || `HTTP ${res.status}` }
    }

    const data = await res.json()
    return { ok: true, text: data.content?.[0]?.text || '' }
  } catch (err) {
    console.error('claude:run', err)
    return { ok: false, error: err.message }
  }
})

// ─── IPC — MITRE ATT&CK (fetch once, cache in SQLite FTS5) ───────────────────
ipcMain.handle('attack:status', () => {
  try {
    const row = db.prepare('SELECT COUNT(*) as c FROM attack_techniques').get()
    const upd = db.prepare("SELECT value FROM settings WHERE key='attack_synced_at'").get()
    return { synced: row.c > 0, count: row.c, syncedAt: upd?.value || null }
  } catch { return { synced: false, count: 0, syncedAt: null } }
})

ipcMain.handle('attack:sync', async () => {
  try {
    const res = await fetch(
      'https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json',
      { headers: { 'Accept': 'application/json' } }
    )
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()

    const techniques = data.objects.filter(o =>
      o.type === 'attack-pattern' && !o.revoked && !o.x_mitre_deprecated
    )

    const ins = db.prepare(`
      INSERT OR REPLACE INTO attack_techniques (id, name, description, tactics, url, platforms, is_subtechnique, parent_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const insFts = db.prepare(`
      INSERT OR REPLACE INTO attack_fts (rowid, id, name, description)
      VALUES ((SELECT rowid FROM attack_techniques WHERE id=?), ?, ?, ?)
    `)

    const run = db.transaction(techs => {
      db.exec('DELETE FROM attack_techniques')
      db.exec('DELETE FROM attack_fts')
      for (const t of techs) {
        const extId  = t.external_references?.find(r => r.source_name === 'mitre-attack')?.external_id || ''
        const url    = t.external_references?.find(r => r.source_name === 'mitre-attack')?.url || ''
        const tactics    = (t.kill_chain_phases || []).map(p => p.phase_name).join(',')
        const platforms  = (t.x_mitre_platforms || []).join(',')
        const isSub      = extId.includes('.') ? 1 : 0
        const parentId   = isSub ? extId.split('.')[0] : null
        const desc       = (t.description || '').slice(0, 800)
        if (!extId) continue
        ins.run(extId, t.name, desc, tactics, url, platforms, isSub, parentId)
        insFts.run(extId, extId, t.name, desc)
      }
    })
    run(techniques)

    db.prepare("INSERT OR REPLACE INTO settings (key,value) VALUES ('attack_synced_at',?)").run(new Date().toISOString())
    return { ok: true, count: techniques.length }
  } catch (err) {
    console.error('attack:sync', err)
    return { ok: false, error: err.message }
  }
})

ipcMain.handle('attack:search', (_e, query) => {
  try {
    if (!query || query.trim().length < 2) return []
    const q = query.trim()

    // Technique ID lookup (e.g. T1566 or T1566.001)
    if (/^t\d/i.test(q)) {
      return db.prepare(
        'SELECT * FROM attack_techniques WHERE id LIKE ? ORDER BY is_subtechnique, id LIMIT 30'
      ).all(q.toUpperCase() + '%')
    }

    // FTS search — escape special chars
    const safe = q.replace(/['"*]/g, ' ').trim()
    try {
      return db.prepare(`
        SELECT t.* FROM attack_techniques t
        JOIN attack_fts f ON t.rowid = f.rowid
        WHERE attack_fts MATCH ?
        ORDER BY t.is_subtechnique, t.id
        LIMIT 30
      `).all(safe + '*')
    } catch {
      // FTS fallback
      return db.prepare(
        "SELECT * FROM attack_techniques WHERE name LIKE ? OR id LIKE ? ORDER BY is_subtechnique, id LIMIT 30"
      ).all(`%${safe}%`, `%${safe}%`)
    }
  } catch (err) {
    console.error('attack:search', err); return []
  }
})

ipcMain.handle('attack:get', (_e, id) => {
  try { return db.prepare('SELECT * FROM attack_techniques WHERE id=?').get(id) || null }
  catch { return null }
})

// ─── IPC — Export to JSON ─────────────────────────────────────────────────────
ipcMain.handle('export:json', async (_e, inv) => {
  try {
    const { filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Investigation',
      defaultPath: `cti_${inv.title.replace(/[^a-z0-9]/gi, '_').slice(0, 40)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (!filePath) return { ok: false, error: 'cancelled' }
    fs.writeFileSync(filePath, JSON.stringify(inv, null, 2), 'utf8')
    return { ok: true, filePath }
  } catch (err) {
    return { ok: false, error: err.message }
  }
})

// Open external links safely
ipcMain.handle('shell:open', (_e, url) => { shell.openExternal(url) })
