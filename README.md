# CTI Workbench

**A free, local, offline-first Cyber & Telecom Threat Intelligence analysis platform.**

Built for security analysts, telecom fraud investigators, and threat intelligence teams who need structured analytical frameworks without sending sensitive case data to the cloud.

---

## What it does

CTI Workbench guides you through a structured intelligence workflow using industry-standard frameworks:

| Framework | Purpose |
|-----------|---------|
| **VERIS** | Vocabulary for Event Recording and Incident Sharing — A4 model |
| **Diamond Model** | Adversary · Capability · Infrastructure · Victim axis analysis |
| **Kill Chain** | Cyber and Telecom fraud kill chain mapping |
| **MITRE ATT&CK** | AI-powered technique search — Enterprise, Mobile, ICS |
| **CoA** | Course of Action — Discover, Deny, Disrupt, Degrade, Deceive, Destroy |
| **SATs** | Structured Analytic Techniques — Analysis of Competing Hypotheses |
| **TLP 2.0** | Traffic Light Protocol classification per CISA/FIRST standard |

### Three investigation domains
- **Telecom Fraud** — IRSF, Wangiri, SIM Swap, PBX Hacking, CLI Spoofing, Bypass Fraud
- **Cyber Threat** — APT, Ransomware, Malware, Insider Threat, State-Sponsored
- **Hybrid / Unknown** — Cross-domain, Scattered Spider-type, undetermined vector

### AI-powered features (optional — requires Anthropic API key)
- Threat actor assessment and profiling
- Diamond Model axis analysis
- Kill Chain gap analysis
- VERIS A4 structured assessment
- MITRE ATT&CK technique search by name, ID, or behavior description
- Course of Action recommendations
- ACH hypothesis evaluation
- Telecom fraud pattern analysis
- Executive, Technical, and Industry bulletin report generation

**All manual investigation work is fully available without an API key.**

---

## Screenshots

> Coming soon

---

## Installation

### Requirements

| Requirement | Version | Link |
|-------------|---------|------|
| Node.js | **v20 LTS** (recommended) | https://nodejs.org |
| Visual Studio Build Tools | 2022 | https://visualstudio.microsoft.com/visual-cpp-build-tools/ |
| Windows SDK | 10.0.26100 or later | Installed via VS Build Tools |

> **Important:** Use Node.js v20 LTS. Node v24 does not have prebuilt binaries for `better-sqlite3` and will require compilation.

### Visual Studio Build Tools setup
1. Download and install **Visual Studio Build Tools 2022**
2. In the installer, select **"Desktop development with C++"**
3. In the right panel under Optional, make sure **Windows 11 SDK** is checked (not marked for removal)
4. Click Modify/Install

### Install steps

```cmd
git clone https://github.com/Bertosk/cti-workbench.git
cd cti-workbench
npm install
```

### Run in development mode
```cmd
npm run dev
```

### Build the Windows installer
```cmd
npm run dist:win
```

The installer will appear in the `release/` folder. Double-click to install — after that, launch from the Start menu like any normal application.

---

## Data & Privacy

Everything stays on your machine. No telemetry, no analytics, no cloud.

| OS | Database location |
|----|------------------|
| Windows | `%APPDATA%\cti-workbench\cti_workbench.db` |
| macOS | `~/Library/Application Support/cti-workbench/cti_workbench.db` |
| Linux | `~/.config/cti-workbench/cti_workbench.db` |

**Backup:** copy the `.db` file.  
**Migrate to another machine:** copy the `.db` file to the same path.

---

## API Key (optional)

AI features require an Anthropic API key:
1. Get one at https://console.anthropic.com
2. Open CTI Workbench → Settings → enter your key
3. The key is stored locally in SQLite and never leaves your machine
4. API calls go through the Electron main process — never exposed to the renderer

---

## Security architecture

```
Renderer (React UI)
    ↓ IPC (whitelisted channels only)
Preload (contextBridge — no nodeIntegration)
    ↓ ipcMain.handle()
Main Process
    ├── SQLite (better-sqlite3) — all local data
    └── fetch() → api.anthropic.com — API key stays here only
```

- `contextIsolation: true` — renderer isolated from Node.js
- `nodeIntegration: false` — no Node.js in renderer
- All DB and API operations in main process only
- Input sanitised in both renderer and main process
- API key never leaves the main process

---

## Troubleshooting

**`better-sqlite3` build error — `CopyablePersistentTraits` not found**  
→ You are using Node.js v24. Switch to Node.js v20 LTS.

**`better-sqlite3` build error — missing Windows SDK**  
→ Open Visual Studio Installer → Modify → Desktop development with C++ → check Windows 11 SDK

**`No module named distutils` error**  
→ Run: `pip install setuptools`  
→ If that doesn't help, set Python explicitly: `set PYTHON=C:\path\to\python3.12\python.exe` then retry

**`npm install` fails with EPERM errors**  
→ Your project is inside an OneDrive folder. Pause OneDrive syncing before running `npm install`, resume after.

**App opens but AI buttons don't work**  
→ Go to Settings and enter your Anthropic API key

**`electron-builder` fails on macOS (code signing)**  
→ Run: `export CSC_IDENTITY_AUTO_DISCOVERY=false && npm run dist:mac`

---

## License

MIT — free to use, modify, and distribute.

---

## Related

> **BrowserSentinel** — Full OSINT investigation platform with 185+ tools, automated Agent Search, evidence management, cross-case correlation, and MCP integration for Claude Desktop. CTI Workbench analytical frameworks are embedded in BrowserSentinel Professional.

---

*Built with Electron · React · SQLite · Vite*
