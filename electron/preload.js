'use strict'

const { contextBridge, ipcRenderer } = require('electron')

// ─── Whitelist of allowed IPC channels ────────────────────────────────────────
const ALLOWED_DB    = ['db:save', 'db:all', 'db:get', 'db:delete']
const ALLOWED_SET   = ['settings:get', 'settings:set']
const ALLOWED_MISC  = ['claude:run', 'export:json', 'shell:open']
const ALLOWED_ATK   = ['attack:status', 'attack:sync', 'attack:search', 'attack:get']
const ALL_ALLOWED   = new Set([...ALLOWED_DB, ...ALLOWED_SET, ...ALLOWED_MISC, ...ALLOWED_ATK])

// Safe IPC invoke — validates channel before forwarding
const safeInvoke = (channel, ...args) => {
  if (!ALL_ALLOWED.has(channel)) {
    console.error(`[preload] Blocked IPC channel: ${channel}`)
    return Promise.reject(new Error(`Channel not allowed: ${channel}`))
  }
  return ipcRenderer.invoke(channel, ...args)
}

// ─── Expose to renderer via contextBridge ─────────────────────────────────────
contextBridge.exposeInMainWorld('electronAPI', {
  // Database operations
  db: {
    save:   inv  => safeInvoke('db:save', inv),
    all:    ()   => safeInvoke('db:all'),
    get:    id   => safeInvoke('db:get', id),
    delete: id   => safeInvoke('db:delete', id),
  },

  // Settings (API key storage in SQLite — never exposed as plaintext to JS)
  settings: {
    get: key        => safeInvoke('settings:get', key),
    set: (key, val) => safeInvoke('settings:set', key, val),
  },

  // Claude AI — API key stays in main process, never in renderer
  claude: {
    run: ({ system, user }) => safeInvoke('claude:run', { system, user }),
  },

  // Export investigation to JSON file
  export: {
    json: inv => safeInvoke('export:json', inv),
  },

  // MITRE ATT&CK — local SQLite search after one-time sync
  attack: {
    status: ()       => safeInvoke('attack:status'),
    sync:   ()       => safeInvoke('attack:sync'),
    search: query    => safeInvoke('attack:search', query),
    get:    id       => safeInvoke('attack:get', id),
  },

  // Open external URL in default browser
  shell: {
    open: url => safeInvoke('shell:open', url),
  },

  // App info
  platform: process.platform,
})
