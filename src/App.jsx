import { useState, useReducer, createContext, useContext, useCallback, useEffect } from 'react'

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
const DOMAINS = { T: 'telecom', C: 'cyber', H: 'hybrid' }
const STATUS  = { D: 'draft', A: 'active', X: 'closed' }
const CONF    = ['Low', 'Medium', 'High']
const FRAUD   = ['IRSF','Wangiri','SIM Swap','PBX Hacking','Vishing','CLI Spoofing','Bypass Fraud','Subscription Fraud','OTP Bypass','Transit Fraud','Other']
const CYBER_T = ['APT','Ransomware Group','Cybercriminal Group','Insider Threat','Hacktivist','State-Sponsored','Unknown']
const KC_T    = ['Reconnaissance','Target Selection','Access Acquisition','Fraud Setup','Execution','Monetization','Cover Tracks']
const KC_C    = ['Reconnaissance','Weaponization','Delivery','Exploitation','Installation','C2','Actions on Objectives']
const V_ACT   = ['External','Internal','Partner','Unknown']
const V_ACN   = ['Hacking','Malware','Social','Misuse','Physical','Error','Environmental']
const V_ATT   = ['Confidentiality','Integrity','Availability']
const COA     = ['Discover','Deny','Disrupt','Degrade','Deceive','Destroy']
const ATK_DOM = ['Enterprise','Mobile','ICS']

const TLP_LEVELS = [
  { id:'TLP:RED',          color:'#ff0033', bg:'rgba(255,0,51,0.12)',    border:'rgba(255,0,51,0.35)',    audience:'Named recipients only',              when:'Cannot be acted upon without significant risk to privacy, reputation, or operations.', share:'Do NOT share beyond named recipients.' },
  { id:'TLP:AMBER',        color:'#ffc000', bg:'rgba(255,192,0,0.12)',   border:'rgba(255,192,0,0.35)',   audience:'Organization + clients (need-to-know)', when:'Requires support to act upon, with risk if shared outside the organizations involved.', share:'Share within your org and its clients on need-to-know basis.' },
  { id:'TLP:AMBER+STRICT', color:'#ffc000', bg:'rgba(255,192,0,0.07)',   border:'rgba(255,192,0,0.22)',   audience:'Organization only — no clients',       when:'Same as AMBER but restricted to recipient organization only.', share:'Do NOT share with clients or external parties.' },
  { id:'TLP:GREEN',        color:'#33ff00', bg:'rgba(51,255,0,0.09)',    border:'rgba(51,255,0,0.28)',    audience:'Community / sector',                  when:'Useful for awareness within the wider cybersecurity community.', share:'Share with peers in your community. NOT via public channels.' },
  { id:'TLP:CLEAR',        color:'#ffffff', bg:'rgba(255,255,255,0.06)', border:'rgba(255,255,255,0.18)', audience:'Unrestricted — public release OK',     when:'Minimal risk of misuse, cleared for public release.', share:'May be shared freely. Standard copyright rules apply.' },
]

// ─── UTILITIES ───────────────────────────────────────────────────────────────
const genId = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`
const san   = s => typeof s === 'string' ? s.replace(/[<>]/g,'').trim().slice(0,2000) : ''
const fmtDt = ts => new Date(ts).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})

// ─── SERVICES ────────────────────────────────────────────────────────────────
const DB = {
  save:   inv => window.electronAPI.db.save(inv),
  all:    ()  => window.electronAPI.db.all(),
  delete: id  => window.electronAPI.db.delete(id),
}
const API = {
  async run(system, user) {
    const res = await window.electronAPI.claude.run({ system, user: san(user) })
    if (!res.ok) {
      if (res.error === 'NO_API_KEY') throw new Error('NO_API_KEY')
      throw new Error(res.error || 'Unknown')
    }
    return res.text
  }
}

// ─── INVESTIGATION FACTORY ───────────────────────────────────────────────────
const mkInv = (domain, title) => ({
  id: genId(), createdAt: Date.now(), updatedAt: Date.now(),
  domain, status: STATUS.D, title: san(title), confidence: 'Medium', notes: '',
  actor:    { name:'', type:'', motivation:'', sophistication:'', aliases:'' },
  veris:    { actors:[], actions:[], assets:'', attributes:[] },
  diamond:  { adversary:'', capability:'', infrastructure:'', victim:'' },
  killChain:{ stages:[] },
  attack:   { ttps:'', linked:[] },
  telecom:  { fraudType:'', numbers:'', routes:'', carriers:'' },
  coa:      { recs:[] },
  iocs:[], sats:{ hyps:[], evidence:'' }, reports:[], tlp:'TLP:AMBER'
})

// ─── STATE ───────────────────────────────────────────────────────────────────
const Ctx  = createContext(null)
const INIT = { view:'home', invs:[], active:null, tab:'overview', wizard:{ domain:null, step:0, form:{} }, notif:null, apiKeySet:false }
const reducer = (s, a) => {
  switch (a.t) {
    case 'V':  return { ...s, view:a.v }
    case 'IS': return { ...s, invs:a.v }
    case 'A':  return { ...s, active:a.v }
    case 'PA': return s.active ? { ...s, active:{ ...s.active, ...a.v, updatedAt:Date.now() } } : s
    case 'T':  return { ...s, tab:a.v }
    case 'W':  return { ...s, wizard:{ ...s.wizard, ...a.v } }
    case 'N':  return { ...s, notif:a.v }
    case 'AK': return { ...s, apiKeySet:a.v }
    default:   return s
  }
}
const useApp    = () => useContext(Ctx)
const useNotify = d  => useCallback((m, t='info') => {
  d({ t:'N', v:{ m, t } }); setTimeout(() => d({ t:'N', v:null }), 3200)
}, [d])

// ─── DESIGN TOKENS ───────────────────────────────────────────────────────────
const T = {
  bg:'#0a0e1a', surf:'#0f1729', card:'#111827',
  border:'#1e2a3d', borderL:'#263548',
  amber:'#f59e0b', amberD:'rgba(245,158,11,0.12)', amberL:'#fbbf24',
  blue:'#3b82f6', blueD:'rgba(59,130,246,0.12)',
  purple:'#a855f7', purpleD:'rgba(168,85,247,0.12)',
  red:'#ef4444', green:'#10b981', greenD:'rgba(16,185,129,0.12)',
  text:'#e2e8f0', muted:'#64748b', faint:'#334155',
  mono:"'JetBrains Mono',Consolas,'Courier New',monospace"
}
const dBadge = d => d===DOMAINS.T ? 'amber' : d===DOMAINS.C ? 'blue' : 'purple'
const dCol   = d => d===DOMAINS.T ? T.amber : d===DOMAINS.C ? T.blue : T.purple

// ─── PRIMITIVES ──────────────────────────────────────────────────────────────
const Badge = ({ children, c='gray' }) => {
  const m = { amber:{ bg:T.amberD,color:T.amber,br:'rgba(245,158,11,0.3)' }, blue:{ bg:T.blueD,color:T.blue,br:'rgba(59,130,246,0.3)' }, purple:{ bg:T.purpleD,color:T.purple,br:'rgba(168,85,247,0.3)' }, green:{ bg:T.greenD,color:T.green,br:'rgba(16,185,129,0.3)' }, red:{ bg:'rgba(239,68,68,0.12)',color:T.red,br:'rgba(239,68,68,0.3)' }, gray:{ bg:'rgba(100,116,139,0.15)',color:T.muted,br:'rgba(100,116,139,0.3)' } }
  const s = m[c]||m.gray
  return <span style={{ display:'inline-flex',alignItems:'center',padding:'2px 7px',borderRadius:4,fontSize:10,fontWeight:500,letterSpacing:'0.04em',fontFamily:T.mono,background:s.bg,color:s.color,border:`0.5px solid ${s.br}` }}>{children}</span>
}

const Btn = ({ children, onClick, variant='default', disabled, size='md', style:sx={} }) => {
  const [h,setH] = useState(false)
  const p = size==='sm'?'3px 8px':'5px 11px', fs = size==='sm'?9:10
  const base = { display:'inline-flex',alignItems:'center',gap:4,padding:p,borderRadius:5,fontSize:fs,fontWeight:500,fontFamily:T.mono,cursor:disabled?'not-allowed':'pointer',opacity:disabled?0.4:1,transition:'all 0.12s',border:'none',outline:'none',...sx }
  const v = {
    default:{ background:h?T.borderL:'transparent',color:'#94a3b8',border:`0.5px solid ${T.border}` },
    primary:{ background:h?T.amberL:T.amber,color:'#000',border:'none',fontWeight:700 },
    ghost:  { background:h?'rgba(255,255,255,0.05)':'transparent',color:T.muted,border:'none' },
    danger: { background:h?'rgba(239,68,68,0.18)':'transparent',color:T.red,border:`0.5px solid rgba(239,68,68,0.35)` },
    save:   { background:h?'rgba(16,185,129,0.2)':T.greenD,color:T.green,border:`0.5px solid rgba(16,185,129,0.3)` },
    edit:   { background:h?T.blueD:'transparent',color:T.blue,border:`0.5px solid rgba(59,130,246,0.3)` },
  }
  return <button onClick={onClick} disabled={disabled} style={{ ...base,...(v[variant]||v.default) }} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)}>{children}</button>
}

const iBase = f => ({ width:'100%',background:T.surf,border:`0.5px solid ${f?T.amber+'60':T.border}`,borderRadius:6,padding:'6px 10px',fontSize:11,fontFamily:T.mono,color:T.text,outline:'none',transition:'border-color 0.15s',boxSizing:'border-box' })
const Lbl = ({ children, col }) => <label style={{ display:'block',fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',color:col||T.amber,marginBottom:3,fontFamily:T.mono }}>{children}</label>

const Inp = ({ label, value, onChange, placeholder, multiline, rows=3, type='text', col, mb=10 }) => {
  const [f,setF] = useState(false)
  const ev = e => onChange(type==='password'?e.target.value:san(e.target.value))
  return (
    <div style={{ marginBottom:mb }}>
      {label&&<Lbl col={col}>{label}</Lbl>}
      {multiline
        ? <textarea style={{ ...iBase(f),resize:'vertical',minHeight:60 }} rows={rows} placeholder={placeholder} value={value} onInput={ev} onFocus={()=>setF(true)} onBlur={()=>setF(false)} />
        : <input type={type} style={iBase(f)} placeholder={placeholder} value={value} onInput={ev} onFocus={()=>setF(true)} onBlur={()=>setF(false)} />
      }
    </div>
  )
}

const InpI = ({ value, onChange, placeholder, style:sx={} }) => {
  const [f,setF] = useState(false)
  return <input type="text" style={{ ...iBase(f),...sx }} placeholder={placeholder} value={value} onInput={e=>onChange(san(e.target.value))} onFocus={()=>setF(true)} onBlur={()=>setF(false)} />
}

const Sel = ({ label, value, onChange, options, col, mb=10 }) => {
  const [f,setF] = useState(false)
  return (
    <div style={{ marginBottom:mb }}>
      {label&&<Lbl col={col}>{label}</Lbl>}
      <select style={{ ...iBase(f) }} value={value} onChange={e=>onChange(e.target.value)} onFocus={()=>setF(true)} onBlur={()=>setF(false)}>
        <option value="">— select —</option>
        {options.map(o=><option key={o.v||o} value={o.v||o} style={{ background:T.card }}>{o.l||o}</option>)}
      </select>
    </div>
  )
}

const Tags = ({ label, options, selected, onChange }) => (
  <div style={{ marginBottom:10 }}>
    {label&&<Lbl>{label}</Lbl>}
    <div style={{ display:'flex',flexWrap:'wrap',gap:5 }}>
      {options.map(o=>{ const on=selected.includes(o); return <button key={o} onClick={()=>onChange(on?selected.filter(x=>x!==o):[...selected,o])} style={{ padding:'2px 8px',borderRadius:4,fontSize:9,fontFamily:T.mono,cursor:'pointer',border:`0.5px solid ${on?T.amber+'60':T.border}`,background:on?T.amberD:'transparent',color:on?T.amber:T.muted,fontWeight:on?500:400 }}>{o}</button> })}
    </div>
  </div>
)

const Card = ({ children, accent, style:sx={} }) => (
  <div style={{ background:T.card,border:`0.5px solid ${T.border}`,borderLeft:accent?`2px solid ${T.amber}`:undefined,borderRadius:accent?'0 8px 8px 0':8,padding:'12px 14px',...sx }}>{children}</div>
)

const AIPan = ({ title, result, loading, onRun, btn='Analyze' }) => (
  <div style={{ marginTop:12,background:T.surf,border:`0.5px solid ${T.border}`,borderRadius:8,padding:12 }}>
    <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:6 }}>
      <span style={{ fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',color:T.amber,fontFamily:T.mono }}>&#9889; AI &#8212; {title}</span>
      <Btn onClick={onRun} disabled={loading} size="sm">{loading?'&#9675; processing\u2026':`&#9654; ${btn}`}</Btn>
    </div>
    {result?<pre style={{ fontSize:10,color:T.text,fontFamily:T.mono,whiteSpace:'pre-wrap',lineHeight:1.65,maxHeight:260,overflowY:'auto' }}>{result}</pre>
           :<p style={{ fontSize:10,color:T.faint,fontFamily:T.mono }}>Click to get AI-powered intelligence analysis</p>}
  </div>
)

const MH = ({ title, sub }) => (
  <div style={{ marginBottom:16 }}>
    <h2 style={{ fontSize:13,fontWeight:700,color:'#fff',fontFamily:T.mono,textTransform:'uppercase',letterSpacing:'0.06em',margin:0 }}>{title}</h2>
    {sub&&<p style={{ fontSize:10,color:T.muted,fontFamily:T.mono,marginTop:2 }}>{sub}</p>}
  </div>
)

// Shared row edit/save/cancel/delete actions
const RowAct = ({ editing, onEdit, onSave, onCancel, onDelete }) => (
  <div style={{ display:'flex',gap:4,flexShrink:0 }}>
    {editing
      ? <><Btn variant="save" size="sm" onClick={onSave}>&#10003; Save</Btn><Btn variant="ghost" size="sm" onClick={onCancel}>&#10005;</Btn></>
      : <><Btn variant="edit" size="sm" onClick={onEdit}>&#9998; Edit</Btn><Btn variant="danger" size="sm" onClick={onDelete}>&#9003;</Btn></>
    }
  </div>
)

// Shared TLP pill picker
const TLPPicker = ({ value, onChange }) => (
  <div style={{ display:'flex',flexWrap:'wrap',gap:5 }}>
    {TLP_LEVELS.map(t=>{ const on=value===t.id; return <button key={t.id} onClick={()=>onChange(t.id)} style={{ padding:'3px 9px',borderRadius:4,fontSize:9,fontFamily:T.mono,cursor:'pointer',fontWeight:on?700:400,border:`0.5px solid ${on?t.border:T.border}`,background:on?t.bg:'transparent',color:on?t.color:T.muted }}>{t.id}</button> })}
  </div>
)

// ─── API KEY SETUP ────────────────────────────────────────────────────────────
const ApiKeySetup = ({ onDone }) => {
  const [key,setKey] = useState('')
  const [loading,setLoading] = useState(false)
  const [err,setErr] = useState('')
  const save = async () => {
    if (!key.startsWith('sk-ant-')) { setErr('Key must start with sk-ant-'); return }
    setLoading(true); await window.electronAPI.settings.set('anthropic_api_key',key.trim()); setLoading(false); onDone()
  }
  return (
    <div style={{ display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'100vh',background:T.bg,padding:32 }}>
      <div style={{ width:'100%',maxWidth:440 }}>
        <div style={{ textAlign:'center',marginBottom:28 }}>
          <h1 style={{ fontSize:22,fontWeight:900,color:'#fff',fontFamily:T.mono,marginBottom:8 }}>CTI <span style={{ color:T.amber }}>WORKBENCH</span></h1>
          <p style={{ fontSize:11,color:T.muted,fontFamily:T.mono }}>Enter your Anthropic API key to enable AI analysis</p>
        </div>
        <Card accent>
          <Inp label="API Key" value={key} onChange={v=>{ setKey(v); setErr('') }} placeholder="sk-ant-api03-\u2026" type="password" />
          {err&&<p style={{ fontSize:10,color:T.red,fontFamily:T.mono,marginBottom:8 }}>{err}</p>}
          <p style={{ fontSize:9,color:T.faint,fontFamily:T.mono,marginBottom:14,lineHeight:1.6 }}>Stored in local SQLite. API calls go through the Electron main process \u2014 key never exposed to renderer. Get yours at console.anthropic.com</p>
          <Btn variant="primary" onClick={save} disabled={loading||!key}>{loading?'&#9675; Saving\u2026':'\u2192 Continue'}</Btn>
        </Card>
      </div>
    </div>
  )
}

// ─── HOME ────────────────────────────────────────────────────────────────────
const Home = () => {
  const { state, dispatch:d } = useApp()
  const go = dom => { d({ t:'W', v:{ domain:dom, step:0, form:{} } }); d({ t:'V', v:'wizard' }) }
  const doms = [
    { id:DOMAINS.T, label:'Telecom Fraud Actor',  icon:'\u25c9', desc:'IRSF \u00b7 Wangiri \u00b7 SIM Swap \u00b7 PBX \u00b7 CLI Spoofing \u00b7 Bypass' },
    { id:DOMAINS.C, label:'Cyber Threat Actor',   icon:'\u25c8', desc:'APT \u00b7 Ransomware \u00b7 Malware \u00b7 Insider \u00b7 State-Sponsored' },
    { id:DOMAINS.H, label:'Hybrid / Unknown',     icon:'\u25c7', desc:'Cross-domain \u00b7 Scattered Spider-type \u00b7 Undetermined' },
  ]
  return (
    <div style={{ display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'100%',padding:32 }}>
      <div style={{ textAlign:'center',marginBottom:32 }}>
        <div style={{ display:'inline-block',padding:'4px 14px',border:`0.5px solid ${T.amber}40`,borderRadius:20,fontSize:9,fontFamily:T.mono,color:T.amber,letterSpacing:'0.1em',textTransform:'uppercase',marginBottom:14 }}>Cyber &amp; Telecom Intelligence Platform</div>
        <h1 style={{ fontSize:28,fontWeight:900,color:'#fff',fontFamily:T.mono,letterSpacing:'0.04em',margin:'0 0 8px' }}>CTI <span style={{ color:T.amber }}>WORKBENCH</span></h1>
        <p style={{ fontSize:11,color:T.muted,fontFamily:T.mono }}>VERIS \u00b7 Diamond Model \u00b7 Kill Chain \u00b7 ATT&amp;CK \u00b7 CoA \u00b7 SATs \u00b7 TLP 2.0</p>
      </div>
      <div style={{ width:'100%',maxWidth:680 }}>
        <p style={{ textAlign:'center',fontSize:10,fontFamily:T.mono,color:T.faint,textTransform:'uppercase',letterSpacing:'0.1em',marginBottom:16 }}>Select investigation domain</p>
        <div style={{ display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:24 }}>
          {doms.map(dm=>{ const col=dCol(dm.id); return (
            <button key={dm.id} onClick={()=>go(dm.id)} style={{ textAlign:'left',padding:18,background:T.card,border:`0.5px solid ${col}30`,borderRadius:10,cursor:'pointer',transition:'all 0.15s' }} onMouseEnter={e=>e.currentTarget.style.borderColor=col+'80'} onMouseLeave={e=>e.currentTarget.style.borderColor=col+'30'}>
              <div style={{ fontSize:22,marginBottom:10,color:col }}>{dm.icon}</div>
              <div style={{ fontSize:12,fontWeight:700,color:col,fontFamily:T.mono,marginBottom:6 }}>{dm.label}</div>
              <div style={{ fontSize:10,color:T.muted,fontFamily:T.mono }}>{dm.desc}</div>
            </button>
          )})}
        </div>
        <div style={{ textAlign:'center',display:'flex',gap:12,justifyContent:'center' }}>
          <Btn variant="ghost" onClick={()=>d({ t:'V', v:'dashboard' })}>&#9776; All Investigations ({state.invs.length})</Btn>
          <Btn variant="ghost" onClick={()=>d({ t:'V', v:'settings' })}>&#9881; Settings</Btn>
        </div>
      </div>
    </div>
  )
}

// ─── WIZARD ──────────────────────────────────────────────────────────────────
const Wizard = () => {
  const { state:{ wizard, invs }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const { domain, step } = wizard
  const [form,setForm] = useState(wizard.form||{})
  const set = (k,v) => setForm(p=>({ ...p,[k]:v }))
  const steps = ({
    [DOMAINS.T]:[{ t:'Incident Overview',s:'Basic details' },{ t:'Fraud Classification',s:'Type and method' },{ t:'Affected Infrastructure',s:'Numbers, routes, carriers' },{ t:'Threat Actor',s:'Who is behind this?' },{ t:'Initial IOCs',s:'Known indicators' },{ t:'VERIS Classification',s:'Structured taxonomy' }],
    [DOMAINS.C]:[{ t:'Incident Overview',s:'Basic details' },{ t:'Threat Classification',s:'Type and motivation' },{ t:'Affected Assets',s:'Systems and infrastructure' },{ t:'Threat Actor',s:'Adversary profiling' },{ t:'Initial IOCs',s:'Known indicators' },{ t:'VERIS Classification',s:'Structured taxonomy' }],
    [DOMAINS.H]:[{ t:'Incident Overview',s:'Basic details' },{ t:'Domain Context',s:'Telecom and cyber elements' },{ t:'Affected Assets',s:'Systems and infrastructure' },{ t:'Threat Actor',s:'Adversary profiling' },{ t:'Initial IOCs',s:'Known indicators' },{ t:'VERIS Classification',s:'Structured taxonomy' }],
  })[domain]||[]
  const back = () => step===0?d({ t:'V', v:'home' }):d({ t:'W', v:{ step:step-1,form } })
  const next = async () => {
    d({ t:'W', v:{ form } })
    if (step<steps.length-1) { d({ t:'W', v:{ step:step+1,form } }); return }
    const inv = mkInv(domain,form.title||`Investigation ${fmtDt(Date.now())}`)
    const e = { ...inv,title:form.title||inv.title,notes:form.notes||'',confidence:form.conf||'Medium',status:STATUS.A,
      actor:{ name:form.aN||'',type:form.aT||'',motivation:form.aM||'',sophistication:form.aS||'',aliases:form.aA||'' },
      telecom:{ fraudType:form.fT||'',numbers:form.nums||'',routes:form.rts||'',carriers:form.cars||'' },
      attack:{ ttps:form.ttps||'',linked:[] },
      veris:{ actors:form.vA||[],actions:form.vC||[],assets:form.vAs||'',attributes:form.vAt||[] },
      iocs:(form.iocs||'').split('\n').filter(Boolean).map(v=>({ id:genId(),value:san(v),type:'unknown',confidence:'Medium',at:Date.now() })),
      tlp:form.tlp||'TLP:AMBER'
    }
    await DB.save(e); d({ t:'IS', v:[...invs,e] }); d({ t:'A', v:e }); d({ t:'V', v:'workbench' }); d({ t:'T', v:'overview' })
    notify('Investigation created','success')
  }
  const S = () => {
    if (step===0) return (<>
      <Inp label="Title" value={form.title||''} onChange={v=>set('title',v)} placeholder="e.g. IRSF Campaign \u2014 Eastern European Group" />
      <Inp label="Description" value={form.notes||''} onChange={v=>set('notes',v)} placeholder="What was observed\u2026" multiline rows={3} />
      <Sel label="Confidence" value={form.conf||''} onChange={v=>set('conf',v)} options={CONF} />
      <div style={{ marginBottom:10 }}>
        <Lbl>TLP Classification</Lbl>
        <TLPPicker value={form.tlp||'TLP:AMBER'} onChange={v=>set('tlp',v)} />
        {form.tlp&&(()=>{ const t=TLP_LEVELS.find(x=>x.id===form.tlp); return t?<p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,marginTop:5 }}>{t.audience}</p>:null })()}
      </div>
    </>)
    if (step===1) {
      if (domain===DOMAINS.T) return (<><Sel label="Primary Fraud Type" value={form.fT||''} onChange={v=>set('fT',v)} options={FRAUD} /><Inp label="Attack vector" value={form.av||''} onChange={v=>set('av',v)} placeholder="How was the fraud executed?" multiline rows={2} /></>)
      if (domain===DOMAINS.C) return (<><Sel label="Threat Type" value={form.tT||''} onChange={v=>set('tT',v)} options={CYBER_T} /><Inp label="Attack description" value={form.av||''} onChange={v=>set('av',v)} placeholder="Describe the attack vector\u2026" multiline rows={2} /></>)
      return (<><Inp label="Telecom component" value={form.tcC||''} onChange={v=>set('tcC',v)} placeholder="SIM swapping + voice phishing" /><Inp label="Cyber component" value={form.cyC||''} onChange={v=>set('cyC',v)} placeholder="Credential theft + ATO" /><Inp label="How both interact" value={form.av||''} onChange={v=>set('av',v)} placeholder="Crossover description\u2026" multiline rows={2} /></>)
    }
    if (step===2) {
      if (domain===DOMAINS.T) return (<><Inp label="Affected phone numbers" value={form.nums||''} onChange={v=>set('nums',v)} placeholder="+1234567890\u2026" multiline rows={2} /><Inp label="Routes / destinations" value={form.rts||''} onChange={v=>set('rts',v)} placeholder="Afghanistan, Premium Rate\u2026" /><Inp label="Carriers / operators" value={form.cars||''} onChange={v=>set('cars',v)} placeholder="Carrier A, MVNO B\u2026" /></>)
      return (<><Inp label="Affected systems" value={form.sys||''} onChange={v=>set('sys',v)} placeholder="Windows servers, email gateway\u2026" multiline rows={2} /><Inp label="Affected organizations" value={form.orgs||''} onChange={v=>set('orgs',v)} placeholder="Financial sector, telco\u2026" /></>)
    }
    if (step===3) return (<><Inp label="Actor name / alias" value={form.aN||''} onChange={v=>set('aN',v)} placeholder="APT28, Fraud Ring Alpha, Unknown" /><Sel label="Actor type" value={form.aT||''} onChange={v=>set('aT',v)} options={V_ACT} /><Inp label="Motivation" value={form.aM||''} onChange={v=>set('aM',v)} placeholder="Financial, Espionage\u2026" /><Inp label="Sophistication" value={form.aS||''} onChange={v=>set('aS',v)} placeholder="Expert, Practitioner, Novice\u2026" /><Inp label="Other aliases" value={form.aA||''} onChange={v=>set('aA',v)} placeholder="Other known names\u2026" /></>)
    if (step===4) return (<><Inp label="Indicators \u2014 one per line" value={form.iocs||''} onChange={v=>set('iocs',v)} placeholder={domain===DOMAINS.T?"+1234\u2026\nfraud.example.com":"192.168.1.1\nbadactor.com\nhash\u2026"} multiline rows={4} />{domain===DOMAINS.C&&<Inp label="Observed TTPs (MITRE ATT&CK)" value={form.ttps||''} onChange={v=>set('ttps',v)} placeholder="T1566.001, T1078\u2026" multiline rows={2} />}</>)
    return (<><Tags label="Actors (who)" options={V_ACT} selected={form.vA||[]} onChange={v=>set('vA',v)} /><Tags label="Actions (how)" options={V_ACN} selected={form.vC||[]} onChange={v=>set('vC',v)} /><Inp label="Assets affected" value={form.vAs||''} onChange={v=>set('vAs',v)} placeholder="Network, User accounts\u2026" /><Tags label="Attributes \u2014 CIA impact" options={V_ATT} selected={form.vAt||[]} onChange={v=>set('vAt',v)} /></>)
  }
  return (
    <div style={{ display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'100%',padding:'24px 32px' }}>
      <div style={{ width:'100%',maxWidth:560 }}>
        <div style={{ display:'flex',alignItems:'center',gap:6,marginBottom:20 }}>
          {steps.map((_,i)=>(<div key={i} style={{ display:'flex',alignItems:'center',gap:6,flex:i<steps.length-1?1:'none' }}><div style={{ width:22,height:22,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:9,fontWeight:700,fontFamily:T.mono,flexShrink:0,background:i<step?T.amber:'transparent',color:i<step?'#000':i===step?T.amber:T.faint,border:i<step?'none':`1.5px solid ${i===step?T.amber:T.faint}` }}>{i<step?'\u2713':i+1}</div>{i<steps.length-1&&<div style={{ flex:1,height:1,background:i<step?T.amber:T.border }} />}</div>))}
        </div>
        <Card accent style={{ marginBottom:12 }}>
          <div style={{ marginBottom:10 }}><Badge c={dBadge(domain)}>{domain?.toUpperCase()} \u00b7 STEP {step+1}/{steps.length}</Badge></div>
          <h2 style={{ fontSize:16,fontWeight:700,color:'#fff',fontFamily:T.mono,margin:'0 0 3px' }}>{steps[step]?.t}</h2>
          <p style={{ fontSize:10,color:T.muted,fontFamily:T.mono,marginBottom:18 }}>{steps[step]?.s}</p>
          <S />
        </Card>
        <div style={{ display:'flex',justifyContent:'space-between' }}>
          <Btn variant="ghost" onClick={back}>\u2190 Back</Btn>
          <Btn variant="primary" onClick={next}>{step===steps.length-1?'\u2713 Create Investigation':'Next \u2192'}</Btn>
        </div>
      </div>
    </div>
  )
}

// ─── OVERVIEW ────────────────────────────────────────────────────────────────
const Overview = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [editing,setEditing] = useState(false)
  const [draft,setDraft] = useState({ title:inv.title,notes:inv.notes,confidence:inv.confidence,status:inv.status,tlp:inv.tlp||'TLP:AMBER' })
  const dc = dBadge(inv.domain)
  const tlp = TLP_LEVELS.find(t=>t.id===(inv.tlp||'TLP:AMBER'))
  const save = async () => { const u={ ...inv,...draft,updatedAt:Date.now() }; d({ t:'PA', v:draft }); await DB.save(u); setEditing(false); notify('Saved','success') }
  const cancel = () => { setDraft({ title:inv.title,notes:inv.notes,confidence:inv.confidence,status:inv.status,tlp:inv.tlp||'TLP:AMBER' }); setEditing(false) }
  const exportInv = async () => { const r=await window.electronAPI.export.json(inv); if(r.ok) notify('Exported','success') }
  return (
    <div>
      <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
        <MH title="Investigation Overview" sub={`ID: ${inv.id}`} />
        <div style={{ display:'flex',gap:6 }}>
          {editing?(<><Btn variant="save" onClick={save}>\u2713 Save</Btn><Btn variant="ghost" onClick={cancel}>\u2715 Cancel</Btn></>):(<><Btn variant="edit" onClick={()=>setEditing(true)}>\u270e Edit</Btn><Btn variant="ghost" onClick={exportInv}>\u2b07 Export</Btn></>)}
        </div>
      </div>
      {editing?(
        <Card accent style={{ marginBottom:10 }}>
          <Inp label="Title" value={draft.title} onChange={v=>setDraft(p=>({...p,title:v}))} />
          <Inp label="Notes" value={draft.notes} onChange={v=>setDraft(p=>({...p,notes:v}))} multiline rows={3} />
          <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10 }}>
            <Sel label="Status" value={draft.status} onChange={v=>setDraft(p=>({...p,status:v}))} options={Object.values(STATUS)} />
            <Sel label="Confidence" value={draft.confidence} onChange={v=>setDraft(p=>({...p,confidence:v}))} options={CONF} />
          </div>
          <Lbl>TLP</Lbl><div style={{ marginBottom:10 }}><TLPPicker value={draft.tlp} onChange={v=>setDraft(p=>({...p,tlp:v}))} /></div>
        </Card>
      ):(<>
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:10 }}>
          <Card accent><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,textTransform:'uppercase',marginBottom:4 }}>Title</p><p style={{ fontSize:12,color:'#fff',fontFamily:T.mono,fontWeight:700 }}>{inv.title}</p></Card>
          <Card><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,textTransform:'uppercase',marginBottom:4 }}>Domain</p><div style={{ display:'flex',gap:6,flexWrap:'wrap' }}><Badge c={dc}>{inv.domain?.toUpperCase()}</Badge><Badge c={inv.status===STATUS.A?'green':'gray'}>{inv.status}</Badge></div></Card>
          <Card><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,textTransform:'uppercase',marginBottom:4 }}>TLP</p>{tlp&&<span style={{ fontSize:11,fontWeight:700,fontFamily:T.mono,color:tlp.color }}>{tlp.label}</span>}</Card>
          <Card><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,textTransform:'uppercase',marginBottom:4 }}>IOCs tracked</p><p style={{ fontSize:22,fontWeight:700,color:T.amber,fontFamily:T.mono }}>{inv.iocs?.length||0}</p></Card>
        </div>
        {inv.actor?.name&&<Card style={{ marginBottom:10 }}><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,textTransform:'uppercase',marginBottom:6 }}>Threat Actor</p><p style={{ fontSize:13,color:'#fff',fontFamily:T.mono,fontWeight:700,marginBottom:6 }}>{inv.actor.name}</p><div style={{ display:'flex',gap:6 }}>{inv.actor.type&&<Badge c="gray">{inv.actor.type}</Badge>}{inv.actor.motivation&&<Badge c={dc}>{inv.actor.motivation}</Badge>}</div></Card>}
        <Card><p style={{ fontSize:9,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',marginBottom:6 }}>Notes</p><p style={{ fontSize:11,color:T.text,fontFamily:T.mono,whiteSpace:'pre-wrap',lineHeight:1.65 }}>{inv.notes||'No notes.'}</p></Card>
      </>)}
    </div>
  )
}

// ─── THREAT ACTOR ────────────────────────────────────────────────────────────
const ThreatActor = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [actor,setActor] = useState({ ...inv.actor })
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const upd  = (k,v) => setActor(p=>({...p,[k]:v}))
  const save = async () => { const u={ ...inv,actor }; d({ t:'PA', v:{ actor } }); await DB.save(u); notify('Saved','success') }
  const run  = async () => { setLoading(true); try { setResult(await API.run('You are a CTI analyst. Analyze threat actor profiles. Be concise and factual.',`Actor:${actor.name}|Type:${actor.type}|Motivation:${actor.motivation}|Sophistication:${actor.sophistication}|Domain:${inv.domain}\n1) Actor assessment 2) Likely TTPs 3) Diamond adversary axis 4) Intelligence gaps`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  return (
    <div>
      <MH title="Threat Actor Profile" sub="Adversary characterization" />
      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10 }}>
        <Inp label="Name / handle" value={actor.name} onChange={v=>upd('name',v)} placeholder="APT28, Fraud Ring Alpha\u2026" />
        <Sel label="Type" value={actor.type} onChange={v=>upd('type',v)} options={V_ACT} />
        <Inp label="Motivation" value={actor.motivation} onChange={v=>upd('motivation',v)} placeholder="Financial, Espionage\u2026" />
        <Inp label="Sophistication" value={actor.sophistication} onChange={v=>upd('sophistication',v)} placeholder="Expert, Practitioner, Novice\u2026" />
      </div>
      <Inp label="Known aliases" value={actor.aliases} onChange={v=>upd('aliases',v)} placeholder="Other known names\u2026" />
      <Btn variant="primary" onClick={save}>Save Actor Profile</Btn>
      <AIPan title="Actor assessment" result={result} loading={loading} onRun={run} btn="Analyze actor" />
    </div>
  )
}

// ─── DIAMOND MODEL ───────────────────────────────────────────────────────────
const DiamondModel = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [dm,setDm] = useState({ ...inv.diamond })
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const upd  = (k,v) => setDm(p=>({...p,[k]:v}))
  const save = async () => { d({ t:'PA', v:{ diamond:dm } }); await DB.save({ ...inv,diamond:dm }); notify('Saved','success') }
  const run  = async () => { setLoading(true); try { setResult(await API.run('CTI analyst expert in the Diamond Model of Intrusion Analysis.',`Diamond\u2014${inv.domain}:\nAdversary:${dm.adversary}\nCapability:${dm.capability}\nInfra:${dm.infrastructure}\nVictim:${dm.victim}\nActor:${inv.actor?.name}\n1) Axis analysis 2) Relationships 3) Intelligence value 4) Pivoting opportunities`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  const ax = { display:'flex',alignItems:'center',justifyContent:'center',background:T.amberD,borderRadius:6,fontSize:9,fontWeight:600,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',minHeight:32 }
  return (
    <div>
      <MH title="Diamond Model" sub="Adversary \u00b7 capability \u00b7 infrastructure \u00b7 victim" />
      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gridTemplateRows:'32px auto 32px',gap:6,maxWidth:300,margin:'0 auto 18px' }}>
        <div /><div style={ax}>Adversary</div><div />
        <div style={ax}>Infra</div>
        <div style={{ display:'flex',alignItems:'center',justifyContent:'center',background:T.surf,borderRadius:6,color:T.faint,fontSize:20 }}>\u25c7</div>
        <div style={ax}>Capability</div>
        <div /><div style={ax}>Victim</div><div />
      </div>
      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10 }}>
        <Inp label="Adversary"      value={dm.adversary}      onChange={v=>upd('adversary',v)}      multiline rows={2} placeholder="Who? What do we know?" />
        <Inp label="Capability"     value={dm.capability}     onChange={v=>upd('capability',v)}     multiline rows={2} placeholder="Tools, malware, techniques\u2026" />
        <Inp label="Infrastructure" value={dm.infrastructure} onChange={v=>upd('infrastructure',v)} multiline rows={2} placeholder="C2, phone numbers, networks\u2026" />
        <Inp label="Victim"         value={dm.victim}         onChange={v=>upd('victim',v)}         multiline rows={2} placeholder="Who was targeted? Why?" />
      </div>
      <Btn variant="primary" onClick={save}>Save Diamond Model</Btn>
      <AIPan title="Diamond analysis" result={result} loading={loading} onRun={run} btn="Analyze Diamond" />
    </div>
  )
}

// ─── KILL CHAIN ──────────────────────────────────────────────────────────────
const KillChain = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const chain = inv.domain===DOMAINS.T?KC_T:KC_C
  const [stages,setStages] = useState(inv.killChain?.stages||[])
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const toggle   = name => setStages(p=>p.find(s=>s.name===name)?p.filter(s=>s.name!==name):[...p,{ name,notes:'' }])
  const updNotes = (name,notes) => setStages(p=>p.map(s=>s.name===name?{ ...s,notes }:s))
  const save     = async () => { d({ t:'PA', v:{ killChain:{ stages } } }); await DB.save({ ...inv,killChain:{ stages } }); notify('Saved','success') }
  const run      = async () => { setLoading(true); try { setResult(await API.run(`CTI analyst expert in Kill Chain for ${inv.domain}.`,`Stages:${stages.map(s=>s.name).join(',')}\nNotes:${stages.map(s=>`${s.name}:${s.notes}`).join('|')}\nActor:${inv.actor?.name}\n1) Stage assessment 2) Gaps 3) Next steps 4) Recommendations`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  return (
    <div>
      <MH title="Kill Chain Mapper" sub={inv.domain===DOMAINS.T?'Telecom fraud kill chain':'Cyber kill chain'} />
      <div style={{ marginBottom:14 }}>
        {chain.map((name,idx)=>{ const active=stages.find(s=>s.name===name); return (
          <div key={name} style={{ display:'flex',alignItems:'flex-start',gap:10 }}>
            <div style={{ display:'flex',flexDirection:'column',alignItems:'center' }}>
              <button onClick={()=>toggle(name)} style={{ width:26,height:26,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:10,fontWeight:700,flexShrink:0,cursor:'pointer',border:`1.5px solid ${active?T.amber:T.border}`,background:active?T.amber:'transparent',color:active?'#000':T.faint }}>{active?'\u25cf':idx+1}</button>
              {idx<chain.length-1&&<div style={{ width:1,height:14,background:active?T.amber+'40':T.border,margin:'2px 0' }} />}
            </div>
            <div style={{ flex:1,paddingBottom:4 }}>
              <p style={{ fontSize:11,fontWeight:600,fontFamily:T.mono,color:active?T.amber:T.faint,margin:'4px 0' }}>{name}</p>
              {active&&<textarea style={{ width:'100%',background:T.surf,border:`0.5px solid ${T.border}`,borderRadius:5,padding:'5px 8px',fontSize:10,fontFamily:T.mono,color:T.text,outline:'none',resize:'vertical',minHeight:44,boxSizing:'border-box' }} rows={2} placeholder="Observations\u2026" value={active.notes||''} onInput={e=>updNotes(name,san(e.target.value))} />}
            </div>
          </div>
        )})}
      </div>
      <Btn variant="primary" onClick={save}>Save Kill Chain</Btn>
      <AIPan title="Kill Chain analysis" result={result} loading={loading} onRun={run} btn="Analyze chain" />
    </div>
  )
}

// ─── VERIS ───────────────────────────────────────────────────────────────────
const VERISMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [v,setV] = useState({ ...inv.veris })
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const upd  = (k,val) => setV(p=>({...p,[k]:val}))
  const save = async () => { d({ t:'PA', v:{ veris:v } }); await DB.save({ ...inv,veris:v }); notify('Saved','success') }
  const run  = async () => { setLoading(true); try { setResult(await API.run('CTI analyst expert in VERIS and Verizon DBIR.',`VERIS A4\u2014${inv.domain}:\nActors:${v.actors?.join(',')}\nActions:${v.actions?.join(',')}\nAssets:${v.assets}\nAttributes:${v.attributes?.join(',')}\n1) A4 assessment 2) DBIR comparison 3) Gaps 4) Recommendations`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  return (
    <div>
      <MH title="VERIS Framework" sub="A4 model \u2014 actors \u00b7 actions \u00b7 assets \u00b7 attributes" />
      <Tags label="Actors (who)"    options={V_ACT} selected={v.actors||[]}     onChange={val=>upd('actors',val)} />
      <Tags label="Actions (how)"   options={V_ACN} selected={v.actions||[]}    onChange={val=>upd('actions',val)} />
      <Inp label="Assets (what)" value={v.assets||''} onChange={val=>upd('assets',val)} placeholder="Network infrastructure, phone numbers, user accounts\u2026" />
      <Tags label="Attributes \u2014 CIA" options={V_ATT} selected={v.attributes||[]} onChange={val=>upd('attributes',val)} />
      <Btn variant="primary" onClick={save}>Save VERIS</Btn>
      <AIPan title="VERIS analysis" result={result} loading={loading} onRun={run} btn="Analyze VERIS" />
    </div>
  )
}

// ─── CoA ─────────────────────────────────────────────────────────────────────
const CoAMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [coa,setCoa] = useState({ recs:[...(inv.coa?.recs||[])] })
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const [nr,setNr] = useState({ action:'',desc:'',priority:'Medium' })
  const [editId,setEditId] = useState(null); const [editD,setEditD] = useState({})
  const add       = () => { if (!nr.action) return; setCoa(p=>({ ...p,recs:[...p.recs,{ ...nr,id:genId() }] })); setNr(p=>({ ...p,desc:'',action:'' })) }
  const rm        = id => setCoa(p=>({ ...p,recs:p.recs.filter(r=>r.id!==id) }))
  const startEdit = r  => { setEditId(r.id); setEditD({ action:r.action,desc:r.desc,priority:r.priority }) }
  const saveEdit  = id => { setCoa(p=>({ ...p,recs:p.recs.map(r=>r.id===id?{ ...r,...editD }:r) })); setEditId(null) }
  const save      = async () => { d({ t:'PA', v:{ coa } }); await DB.save({ ...inv,coa }); notify('Saved','success') }
  const run       = async () => { setLoading(true); try { setResult(await API.run('CTI analyst expert in Course of Action (CoA) analysis.',`CoA\u2014${inv.domain}:\nActor:${inv.actor?.name}\nKill chain:${inv.killChain?.stages?.map(s=>s.name).join(',')}\nVERIS:${inv.veris?.actions?.join(',')}\n${inv.domain===DOMAINS.T?'Fraud:'+inv.telecom?.fraudType:'TTPs:'+inv.attack?.ttps}\nFor each CoA (Discover,Deny,Disrupt,Degrade,Deceive,Destroy): specific actionable recommendations.`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  const pc = { High:'red',Medium:'amber',Low:'gray' }
  return (
    <div>
      <MH title="Course of Action" sub="Discover \u00b7 deny \u00b7 disrupt \u00b7 degrade \u00b7 deceive \u00b7 destroy" />
      <div style={{ display:'grid',gridTemplateColumns:'repeat(6,1fr)',gap:6,marginBottom:14 }}>
        {COA.map(a=><div key={a} style={{ textAlign:'center',padding:'8px 4px',background:T.surf,borderRadius:6 }}><p style={{ fontSize:8,fontWeight:600,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',marginBottom:3 }}>{a}</p><p style={{ fontSize:18,fontWeight:700,color:'#fff',fontFamily:T.mono }}>{coa.recs?.filter(r=>r.action===a).length||0}</p></div>)}
      </div>
      <Card style={{ marginBottom:12 }}>
        <p style={{ fontSize:9,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',marginBottom:10 }}>Add recommendation</p>
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10 }}>
          <Sel label="CoA action" value={nr.action} onChange={v=>setNr(p=>({...p,action:v}))} options={COA} />
          <Sel label="Priority"   value={nr.priority} onChange={v=>setNr(p=>({...p,priority:v}))} options={['High','Medium','Low']} />
        </div>
        <Inp label="Description" value={nr.desc} onChange={v=>setNr(p=>({...p,desc:v}))} placeholder="Specific action\u2026" />
        <Btn variant="primary" onClick={add}>+ Add</Btn>
      </Card>
      {coa.recs?.map(r=>(
        <div key={r.id} style={{ background:T.surf,borderRadius:6,marginBottom:5,border:`0.5px solid ${editId===r.id?T.amber+'40':T.border}` }}>
          {editId===r.id?(
            <div style={{ padding:'8px 10px' }}>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8 }}>
                <Sel label="CoA action" value={editD.action}   onChange={v=>setEditD(p=>({...p,action:v}))}   options={COA}                    col={T.muted} mb={0} />
                <Sel label="Priority"   value={editD.priority} onChange={v=>setEditD(p=>({...p,priority:v}))} options={['High','Medium','Low']} col={T.muted} mb={0} />
              </div>
              <div style={{ marginTop:8,marginBottom:8 }}><InpI value={editD.desc} onChange={v=>setEditD(p=>({...p,desc:v}))} placeholder="Description\u2026" /></div>
              <RowAct editing onSave={()=>saveEdit(r.id)} onCancel={()=>setEditId(null)} />
            </div>
          ):(
            <div style={{ display:'flex',alignItems:'center',gap:8,padding:'7px 10px' }}>
              <Badge c={pc[r.priority]||'gray'}>{r.action}</Badge>
              <span style={{ flex:1,fontSize:10,color:T.text,fontFamily:T.mono,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{r.desc||'\u2014'}</span>
              <Badge c={pc[r.priority]||'gray'}>{r.priority}</Badge>
              <RowAct onEdit={()=>startEdit(r)} onDelete={()=>rm(r.id)} />
            </div>
          )}
        </div>
      ))}
      {coa.recs?.length>0&&<div style={{ marginTop:8 }}><Btn variant="primary" onClick={save}>Save All CoA</Btn></div>}
      <AIPan title="CoA recommendations" result={result} loading={loading} onRun={run} btn="Generate CoA" />
    </div>
  )
}

// ─── IOC MANAGER ─────────────────────────────────────────────────────────────
const IOCMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [iocs,setIocs] = useState([...(inv.iocs||[])])
  const [ni,setNi] = useState({ value:'',type:'ip',confidence:'Medium' })
  const [editId,setEditId] = useState(null); const [editD,setEditD] = useState({})
  const TYPES = inv.domain===DOMAINS.T?['phone_number','cli','route','carrier','ip','domain','other']:['ip','domain','hash_md5','hash_sha256','email','url','registry','other']
  const persist   = async u => { setIocs(u); d({ t:'PA', v:{ iocs:u } }); await DB.save({ ...inv,iocs:u }) }
  const add       = () => { if (!ni.value) return; persist([...iocs,{ ...ni,value:san(ni.value),id:genId(),at:Date.now() }]); setNi(p=>({...p,value:''})) }
  const rm        = id => persist(iocs.filter(i=>i.id!==id))
  const startEdit = ioc => { setEditId(ioc.id); setEditD({ value:ioc.value,type:ioc.type,confidence:ioc.confidence }) }
  const saveEdit  = async id => { const u=iocs.map(i=>i.id===id?{ ...i,...editD,value:san(editD.value) }:i); await persist(u); setEditId(null); notify('IOC updated','success') }
  const cc = { High:'green',Medium:'amber',Low:'red' }
  return (
    <div>
      <MH title="IOC Manager" sub="Indicator of Compromise tracking" />
      <Card style={{ marginBottom:14 }}>
        <p style={{ fontSize:9,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',marginBottom:10 }}>Add indicator</p>
        <Inp label="Indicator value" value={ni.value} onChange={v=>setNi(p=>({...p,value:v}))} placeholder={inv.domain===DOMAINS.T?'+1234\u2026 or 192.168.1.1':'192.168.1.1 or hash\u2026'} />
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr auto',gap:10,alignItems:'end' }}>
          <Sel label="Type"       value={ni.type}       onChange={v=>setNi(p=>({...p,type:v}))}       options={TYPES} mb={0} />
          <Sel label="Confidence" value={ni.confidence} onChange={v=>setNi(p=>({...p,confidence:v}))} options={CONF}  mb={0} />
          <Btn variant="primary" onClick={add}>+ Add</Btn>
        </div>
      </Card>
      {iocs.length===0&&<p style={{ textAlign:'center',fontSize:11,color:T.faint,fontFamily:T.mono,padding:'24px 0' }}>No IOCs recorded yet.</p>}
      {iocs.map(ioc=>(
        <div key={ioc.id} style={{ background:T.surf,borderRadius:6,marginBottom:5,border:`0.5px solid ${editId===ioc.id?T.amber+'40':T.border}` }}>
          {editId===ioc.id?(
            <div style={{ padding:'8px 10px' }}>
              <div style={{ marginBottom:8 }}><InpI value={editD.value} onChange={v=>setEditD(p=>({...p,value:v}))} placeholder="Indicator value\u2026" /></div>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8 }}>
                <Sel label="Type"       value={editD.type}       onChange={v=>setEditD(p=>({...p,type:v}))}       options={TYPES} col={T.muted} mb={0} />
                <Sel label="Confidence" value={editD.confidence} onChange={v=>setEditD(p=>({...p,confidence:v}))} options={CONF}  col={T.muted} mb={0} />
              </div>
              <div style={{ marginTop:8 }}><RowAct editing onSave={()=>saveEdit(ioc.id)} onCancel={()=>setEditId(null)} /></div>
            </div>
          ):(
            <div style={{ display:'flex',alignItems:'center',gap:8,padding:'7px 10px' }}>
              <Badge c="gray">{ioc.type}</Badge>
              <span style={{ flex:1,fontSize:11,color:T.text,fontFamily:T.mono,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{ioc.value}</span>
              <Badge c={cc[ioc.confidence]||'gray'}>{ioc.confidence}</Badge>
              <RowAct onEdit={()=>startEdit(ioc)} onDelete={()=>rm(ioc.id)} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── SATs ────────────────────────────────────────────────────────────────────
const SATSMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [sats,setSats] = useState({ hyps:[...(inv.sats?.hyps||[])],evidence:inv.sats?.evidence||'' })
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const [nh,setNh] = useState('')
  const [editId,setEditId] = useState(null); const [editTxt,setEditTxt] = useState('')
  const addH  = () => { if (!nh) return; setSats(p=>({ ...p,hyps:[...p.hyps,{ id:genId(),text:san(nh) }] })); setNh('') }
  const rmH   = id => setSats(p=>({ ...p,hyps:p.hyps.filter(h=>h.id!==id) }))
  const saveH = id => { setSats(p=>({ ...p,hyps:p.hyps.map(h=>h.id===id?{ ...h,text:san(editTxt) }:h) })); setEditId(null) }
  const save  = async () => { d({ t:'PA', v:{ sats } }); await DB.save({ ...inv,sats }); notify('Saved','success') }
  const run   = async () => { setLoading(true); try { setResult(await API.run('CTI analyst expert in SATs. Apply ACH methodology.',`ACH\u2014${inv.domain}:\nHypotheses:${sats.hyps?.map((h,i)=>`H${i+1}:${h.text}`).join('|')}\nEvidence:${sats.evidence}\nActor:${inv.actor?.name}\nIOCs:${inv.iocs?.map(i=>i.value).join(',').slice(0,200)}\n1) Evaluate each hypothesis 2) Most/least consistent 3) Bias flags 4) Collection gaps`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  return (
    <div>
      <MH title="SATs Workbench" sub="Analysis of Competing Hypotheses (ACH)" />
      <p style={{ fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',color:T.amber,fontFamily:T.mono,marginBottom:8 }}>Competing hypotheses</p>
      {sats.hyps?.map((h,i)=>(
        <div key={h.id} style={{ background:T.surf,borderRadius:6,marginBottom:5,border:`0.5px solid ${editId===h.id?T.amber+'40':T.border}` }}>
          {editId===h.id?(
            <div style={{ padding:'8px 10px' }}>
              <div style={{ marginBottom:8 }}><InpI value={editTxt} onChange={setEditTxt} placeholder="Hypothesis text\u2026" /></div>
              <RowAct editing onSave={()=>saveH(h.id)} onCancel={()=>setEditId(null)} />
            </div>
          ):(
            <div style={{ display:'flex',alignItems:'center',gap:8,padding:'7px 10px' }}>
              <span style={{ fontSize:10,fontWeight:700,color:T.amber,fontFamily:T.mono,minWidth:22 }}>H{i+1}</span>
              <span style={{ flex:1,fontSize:10,color:T.text,fontFamily:T.mono }}>{h.text}</span>
              <RowAct onEdit={()=>{ setEditId(h.id); setEditTxt(h.text) }} onDelete={()=>rmH(h.id)} />
            </div>
          )}
        </div>
      ))}
      <div style={{ display:'flex',gap:8,marginBottom:14 }}>
        <input type="text" value={nh} onInput={e=>setNh(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addH()} placeholder="Add a hypothesis\u2026" style={{ flex:1,background:T.surf,border:`0.5px solid ${T.border}`,borderRadius:6,padding:'6px 10px',fontSize:11,fontFamily:T.mono,color:T.text,outline:'none' }} />
        <Btn variant="primary" onClick={addH}>+ Add</Btn>
      </div>
      <Inp label="Available evidence" value={sats.evidence} onChange={v=>setSats(p=>({...p,evidence:v}))} placeholder="Evidence, IOCs, timeline, raw observations\u2026" multiline rows={3} />
      <Btn variant="primary" onClick={save}>Save SATs</Btn>
      <AIPan title="ACH analysis" result={result} loading={loading} onRun={run} btn="Run ACH" />
    </div>
  )
}

// ─── TELECOM ─────────────────────────────────────────────────────────────────
const TelecomMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [tc,setTc] = useState({ ...inv.telecom })
  const [result,setResult] = useState(''); const [loading,setLoading] = useState(false)
  const upd  = (k,v) => setTc(p=>({...p,[k]:v}))
  const save = async () => { d({ t:'PA', v:{ telecom:tc } }); await DB.save({ ...inv,telecom:tc }); notify('Saved','success') }
  const run  = async () => { setLoading(true); try { setResult(await API.run('Senior telecom fraud analyst expert in IRSF, Wangiri, SIM swap, PBX hacking, CLI spoofing, bypass fraud.',`Fraud:${tc.fraudType}\nNumbers:${tc.numbers}\nRoutes:${tc.routes}\nCarriers:${tc.carriers}\nActor:${inv.actor?.name}\nIOCs:${inv.iocs?.map(i=>i.value).join(',').slice(0,300)}\n1) Fraud pattern 2) Revenue impact 3) Blocking 4) Industry sharing (i3forum/GSMA) 5) Similar campaigns`)) } catch(e) { notify('Failed','error') } setLoading(false) }
  return (
    <div>
      <MH title="Telecom Fraud Analysis" sub="Telecom-specific intelligence layer" />
      <Sel label="Primary fraud type"     value={tc.fraudType||''} onChange={v=>upd('fraudType',v)} options={FRAUD} />
      <Inp label="Affected phone numbers" value={tc.numbers||''}   onChange={v=>upd('numbers',v)}   placeholder="Phone numbers involved\u2026" multiline rows={2} />
      <Inp label="Routes / destinations"  value={tc.routes||''}    onChange={v=>upd('routes',v)}    placeholder="Destination countries, premium rate ranges\u2026" />
      <Inp label="Carriers / operators"   value={tc.carriers||''}  onChange={v=>upd('carriers',v)}  placeholder="Carrier names, MVNO identifiers\u2026" />
      <Btn variant="primary" onClick={save}>Save Telecom Data</Btn>
      <AIPan title="Fraud pattern analysis" result={result} loading={loading} onRun={run} btn="Analyze fraud" />
    </div>
  )
}

// ─── TLP ─────────────────────────────────────────────────────────────────────
const TLPMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [selected,setSelected] = useState(inv.tlp||'TLP:AMBER')
  const cur = TLP_LEVELS.find(t=>t.id===selected)||TLP_LEVELS[1]
  const save = async () => { const u={ ...inv,tlp:selected }; d({ t:'PA', v:{ tlp:selected } }); await DB.save(u); notify('TLP saved','success') }
  return (
    <div>
      <MH title="TLP Classification" sub="Traffic Light Protocol 2.0 \u2014 CISA / FIRST standard" />
      <p style={{ fontSize:10,color:T.muted,fontFamily:T.mono,lineHeight:1.65,marginBottom:18 }}>TLP is a standardized marking system that controls how sensitive intelligence may be shared. Assign the appropriate level to guide recipients on handling and onward distribution. TLP is not a formal classification scheme \u2014 it is a sharing convention.</p>
      <div style={{ marginBottom:18 }}>
        {TLP_LEVELS.map(tlp=>{ const on=selected===tlp.id; return (
          <button key={tlp.id} onClick={()=>setSelected(tlp.id)} style={{ display:'flex',alignItems:'flex-start',gap:14,width:'100%',padding:'11px 14px',marginBottom:6,borderRadius:8,border:`0.5px solid ${on?tlp.border:T.border}`,background:on?tlp.bg:T.surf,cursor:'pointer',textAlign:'left' }}>
            <div style={{ flexShrink:0,marginTop:2 }}><span style={{ fontSize:11,fontWeight:700,fontFamily:T.mono,color:tlp.color }}>{tlp.label}</span></div>
            <div style={{ flex:1 }}><p style={{ fontSize:10,fontWeight:600,color:on?'#fff':T.text,fontFamily:T.mono,marginBottom:3 }}>{tlp.audience}</p><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono,lineHeight:1.55 }}>{tlp.share}</p></div>
            {on&&<div style={{ width:6,height:6,borderRadius:'50%',background:tlp.color,flexShrink:0,marginTop:5 }} />}
          </button>
        )})}
      </div>
      <Card accent style={{ marginBottom:14 }}>
        <p style={{ fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',fontFamily:T.mono,marginBottom:8,color:cur.color }}>Current: {cur.label}</p>
        <div style={{ display:'grid',gridTemplateColumns:'80px 1fr',rowGap:8,fontSize:10,fontFamily:T.mono }}>
          <span style={{ color:T.muted }}>Audience</span><span style={{ color:T.text }}>{cur.audience}</span>
          <span style={{ color:T.muted }}>When to use</span><span style={{ color:T.text,lineHeight:1.55 }}>{cur.when}</span>
          <span style={{ color:T.muted }}>Sharing</span><span style={{ color:T.text,lineHeight:1.55 }}>{cur.share}</span>
        </div>
      </Card>
      <div style={{ display:'flex',alignItems:'center',gap:10 }}>
        <Btn variant="primary" onClick={save}>Save TLP</Btn>
        <span style={{ fontSize:9,color:T.faint,fontFamily:T.mono }}>Source: CISA / FIRST TLP 2.0 standard</span>
      </div>
    </div>
  )
}

// ─── MITRE ATT&CK SEARCH ─────────────────────────────────────────────────────
const AttackMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [query,setQuery] = useState('')
  const [atkDom,setAtkDom] = useState('Enterprise')
  const [results,setResults] = useState([])
  const [loading,setLoading] = useState(false)
  const [linked,setLinked] = useState(inv.attack?.linked||[])
  const [openId,setOpenId] = useState(null)

  const search = async () => {
    if (!query.trim()) return
    setLoading(true); setResults([])
    try {
      const raw = await API.run(
        'You are a MITRE ATT&CK expert. Respond ONLY with valid JSON \u2014 no markdown, no preamble, no explanation.',
        `Search MITRE ATT&CK ${atkDom} for: "${query}"\nReturn a JSON array of up to 8 most relevant techniques. Each object must have:\n- id: string (e.g. "T1566.001")\n- name: string\n- tactic: string (primary tactic name)\n- platforms: string (comma separated platforms)\n- summary: string (2-3 sentences: what it is, how adversaries use it)\n- detection: string (1-2 sentences on how to detect it)\n- url: string (e.g. "https://attack.mitre.org/techniques/T1566/001/")\nReturn ONLY the JSON array, nothing else.`
      )
      const parsed = JSON.parse(raw.replace(/\`\`\`json|\`\`\`/g,'').trim())
      setResults(Array.isArray(parsed)?parsed:[])
    } catch(e) { notify(e.message==='NO_API_KEY'?'API key not set':'Search failed \u2014 try a more specific query','error') }
    setLoading(false)
  }

  const link = async t => {
    if (linked.find(l=>l.id===t.id)) { notify('Already linked','info'); return }
    const updated = [...linked,{ id:t.id,name:t.name,tactic:t.tactic,url:t.url,at:Date.now() }]
    setLinked(updated)
    const u = { ...inv,attack:{ ...inv.attack,linked:updated } }
    d({ t:'PA', v:{ attack:u.attack } }); await DB.save(u); notify(`Linked ${t.id}`,'success')
  }
  const unlink = async id => {
    const updated = linked.filter(l=>l.id!==id); setLinked(updated)
    const u = { ...inv,attack:{ ...inv.attack,linked:updated } }
    d({ t:'PA', v:{ attack:u.attack } }); await DB.save(u); notify('Removed','success')
  }

  return (
    <div>
      <MH title="MITRE ATT&CK Search" sub="AI-powered technique search \u2014 Enterprise \u00b7 Mobile \u00b7 ICS" />
      <p style={{ fontSize:10,color:T.muted,fontFamily:T.mono,lineHeight:1.65,marginBottom:14 }}>
        Search for techniques by name, ID, behavior, or describe what you observed. Results are AI-generated from Claude\u2019s knowledge of ATT&CK. Click \u2197 on any result to open the full entry on attack.mitre.org.
      </p>
      <div style={{ display:'flex',gap:8,marginBottom:14,alignItems:'flex-end' }}>
        <div style={{ flex:1 }}>
          <Lbl>Search techniques, tactics, or describe behavior</Lbl>
          <input type="text" value={query} onInput={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&search()} placeholder="spearphishing, lateral movement, credential dumping, SIM swap\u2026" style={{ ...iBase(false),width:'100%' }} />
        </div>
        <div>
          <Lbl>Domain</Lbl>
          <select value={atkDom} onChange={e=>setAtkDom(e.target.value)} style={{ ...iBase(false),width:120 }}>
            {ATK_DOM.map(o=><option key={o} value={o} style={{ background:T.card }}>{o}</option>)}
          </select>
        </div>
        <Btn variant="primary" onClick={search} disabled={loading||!query.trim()}>{loading?'\u25cb Searching\u2026':'\u2315 Search'}</Btn>
      </div>

      {results.length>0&&(
        <div style={{ marginBottom:18 }}>
          <p style={{ fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',color:T.amber,fontFamily:T.mono,marginBottom:8 }}>{results.length} results for \u201c{query}\u201d</p>
          {results.map(r=>{ const isLinked=!!linked.find(l=>l.id===r.id); const isOpen=openId===r.id; return (
            <div key={r.id} style={{ background:T.surf,borderRadius:8,marginBottom:6,border:`0.5px solid ${isLinked?T.amber+'40':isOpen?T.blue+'30':T.border}`,overflow:'hidden' }}>
              <div style={{ display:'flex',alignItems:'center',gap:8,padding:'8px 12px',cursor:'pointer' }} onClick={()=>setOpenId(isOpen?null:r.id)}>
                <span style={{ fontSize:10,fontWeight:700,color:T.amber,fontFamily:T.mono,minWidth:84,flexShrink:0 }}>{r.id}</span>
                <span style={{ flex:1,fontSize:11,fontWeight:600,color:'#fff',fontFamily:T.mono,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{r.name}</span>
                <Badge c="gray">{r.tactic}</Badge>
                {isLinked
                  ? <Btn variant="danger" size="sm" onClick={e=>{ e.stopPropagation(); unlink(r.id) }}>\u2715 Unlink</Btn>
                  : <Btn variant="save"   size="sm" onClick={e=>{ e.stopPropagation(); link(r) }}>+ Link</Btn>
                }
                <span style={{ fontSize:10,color:T.muted,fontFamily:T.mono }}>{isOpen?'\u25b2':'\u25bc'}</span>
              </div>
              {isOpen&&(
                <div style={{ padding:'0 12px 12px',borderTop:`0.5px solid ${T.border}` }}>
                  <div style={{ display:'grid',gridTemplateColumns:'70px 1fr',rowGap:6,fontSize:10,fontFamily:T.mono,marginTop:10 }}>
                    <span style={{ color:T.muted }}>Platforms</span><span style={{ color:T.text }}>{r.platforms||'\u2014'}</span>
                    <span style={{ color:T.muted }}>Summary</span><span style={{ color:T.text,lineHeight:1.6 }}>{r.summary}</span>
                    <span style={{ color:T.muted }}>Detection</span><span style={{ color:T.text,lineHeight:1.6 }}>{r.detection}</span>
                  </div>
                  {r.url&&<button onClick={()=>window.electronAPI.shell.open(r.url)} style={{ marginTop:8,background:'none',border:'none',cursor:'pointer',fontSize:9,fontFamily:T.mono,color:T.blue,textDecoration:'underline',padding:0 }}>\u2192 View on attack.mitre.org \u2197</button>}
                </div>
              )}
            </div>
          )})}
        </div>
      )}

      {linked.length>0&&(
        <div>
          <p style={{ fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',color:T.amber,fontFamily:T.mono,marginBottom:8 }}>Linked to this investigation ({linked.length})</p>
          {linked.map(l=>(
            <div key={l.id} style={{ display:'flex',alignItems:'center',gap:8,padding:'7px 10px',background:T.surf,borderRadius:6,marginBottom:4,border:`0.5px solid ${T.amber}30` }}>
              <span style={{ fontSize:10,fontWeight:700,color:T.amber,fontFamily:T.mono,minWidth:70 }}>{l.id}</span>
              <span style={{ flex:1,fontSize:10,color:T.text,fontFamily:T.mono,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{l.name}</span>
              <Badge c="gray">{l.tactic}</Badge>
              {l.url&&<button onClick={()=>window.electronAPI.shell.open(l.url)} style={{ background:'none',border:'none',cursor:'pointer',fontSize:10,fontFamily:T.mono,color:T.blue }}>\u2197</button>}
              <Btn variant="danger" size="sm" onClick={()=>unlink(l.id)}>\u2715</Btn>
            </div>
          ))}
        </div>
      )}

      {!loading&&results.length===0&&linked.length===0&&(
        <div style={{ textAlign:'center',padding:'32px 0' }}>
          <p style={{ fontSize:20,marginBottom:12 }}>\u2295</p>
          <p style={{ fontSize:11,color:T.faint,fontFamily:T.mono,marginBottom:6 }}>Search by technique name, ID, behavior, or tactic</p>
          <p style={{ fontSize:10,color:T.faint,fontFamily:T.mono }}>e.g. \u201cspearphishing attachment\u201d, \u201cT1566\u201d, \u201ccredential dumping\u201d, \u201clateral movement via SMB\u201d</p>
        </div>
      )}
    </div>
  )
}

// ─── REPORT ──────────────────────────────────────────────────────────────────
const ReportMod = () => {
  const { state:{ active:inv }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [rtype,setRtype] = useState('technical')
  const [report,setReport] = useState(''); const [loading,setLoading] = useState(false)
  const rtypes = [{ id:'executive',name:'Executive brief',desc:'Strategic, non-technical' },{ id:'technical',name:'Technical report',desc:'Full analyst report' },{ id:'bulletin',name:'Fraud bulletin',desc:'Industry sharing (GSMA/i3forum)' }]
  const systems = { executive:'Senior CTI analyst writing an executive intelligence brief. Clear non-technical language. Business impact, risk, strategic recommendations. Max 400 words.', technical:'Senior CTI analyst writing a technical intelligence report. Include IOC details, TTPs, ATT&CK techniques, detection and hunting recommendations.', bulletin:'Fraud analyst writing an industry fraud bulletin (i3forum/GSMA style). Fraud type, routes, IOCs, blocking recommendations. Concise and actionable.' }
  const generate = async () => {
    setLoading(true)
    try {
      const atk = inv.attack?.linked?.map(t=>`${t.id} ${t.name}`).join(', ')
      const r = await API.run(systems[rtype],`Generate a ${rtype} intelligence report:\nTitle:${inv.title}\nTLP:${inv.tlp||'TLP:AMBER'}\nDomain:${inv.domain}\nActor:${JSON.stringify(inv.actor)}\nVERIS: Actors:${inv.veris?.actors?.join(',')} Actions:${inv.veris?.actions?.join(',')} Assets:${inv.veris?.assets}\nKill chain:${inv.killChain?.stages?.map(s=>s.name).join(',')}\nATT&CK linked:${atk||'none'}\nIOCs(${inv.iocs?.length}):${inv.iocs?.slice(0,5).map(i=>i.value).join(',')}\nCoA:${inv.coa?.recs?.map(r=>r.action+':'+r.desc).join('|')}\nNotes:${inv.notes}\n${inv.domain===DOMAINS.T?'Fraud:'+inv.telecom?.fraudType:'TTPs:'+inv.attack?.ttps}\n\nWrite a complete professional intelligence report. Include TLP marking prominently at the top.`)
      setReport(r)
      const reports = [...(inv.reports||[]),{ id:genId(),type:rtype,content:r,at:Date.now() }]
      d({ t:'PA', v:{ reports } }); await DB.save({ ...inv,reports })
    } catch(e) { notify(e.message==='NO_API_KEY'?'API key not set':'Generation failed','error') }
    setLoading(false)
  }
  const copy = () => { try { navigator.clipboard?.writeText(report); notify('Copied','success') } catch {} }
  return (
    <div>
      <MH title="Intelligence Report" sub="Generate professional CTI reports" />
      <div style={{ display:'flex',gap:8,marginBottom:18 }}>
        {rtypes.map(rt=><button key={rt.id} onClick={()=>setRtype(rt.id)} style={{ flex:1,padding:'10px 12px',borderRadius:8,border:`0.5px solid ${rtype===rt.id?T.amber+'60':T.border}`,background:rtype===rt.id?T.amberD:T.card,cursor:'pointer',textAlign:'left' }}><p style={{ fontSize:10,fontWeight:600,color:rtype===rt.id?T.amber:T.text,fontFamily:T.mono,marginBottom:2 }}>{rt.name}</p><p style={{ fontSize:9,color:T.muted,fontFamily:T.mono }}>{rt.desc}</p></button>)}
      </div>
      <div style={{ display:'flex',gap:8,marginBottom:14 }}>
        <Btn variant="primary" onClick={generate} disabled={loading}>{loading?'\u25cb Generating\u2026':'\u25ba Generate report'}</Btn>
        {report&&<Btn onClick={copy}>\u2398 Copy</Btn>}
      </div>
      {report&&<Card><pre style={{ fontSize:10,color:T.text,fontFamily:T.mono,whiteSpace:'pre-wrap',lineHeight:1.65 }}>{report}</pre></Card>}
      {(inv.reports?.length>0)&&(
        <div style={{ marginTop:14 }}>
          <p style={{ fontSize:9,fontWeight:500,letterSpacing:'0.09em',textTransform:'uppercase',color:T.amber,fontFamily:T.mono,marginBottom:8 }}>Previous reports ({inv.reports.length})</p>
          {inv.reports.map(r=><div key={r.id} style={{ display:'flex',alignItems:'center',gap:8,padding:'5px 8px',background:T.surf,borderRadius:6,marginBottom:5 }}><Badge c="gray">{r.type}</Badge><span style={{ fontSize:10,color:T.muted,fontFamily:T.mono }}>{fmtDt(r.at)}</span><button onClick={()=>setReport(r.content)} style={{ background:'none',border:'none',cursor:'pointer',color:T.amber,fontSize:10,fontFamily:T.mono,marginLeft:'auto' }}>Load</button></div>)}
        </div>
      )}
    </div>
  )
}

// ─── WORKBENCH ───────────────────────────────────────────────────────────────
const Workbench = () => {
  const { state:{ active:inv, tab }, dispatch:d } = useApp()
  if (!inv) { d({ t:'V', v:'home' }); return null }
  const dc = dBadge(inv.domain)
  const tabs = [
    { id:'overview',  icon:'\u25ce', label:'Overview'  },
    { id:'actor',     icon:'\u25c6', label:'Actor'      },
    { id:'diamond',   icon:'\u25c7', label:'Diamond'    },
    { id:'killchain', icon:'\u26d3', label:'Kill Chain' },
    { id:'veris',     icon:'\u25c8', label:'VERIS'      },
    { id:'coa',       icon:'\u26a1', label:'CoA'        },
    { id:'iocs',      icon:'\u25cb', label:'IOCs'       },
    { id:'sats',      icon:'\u2295', label:'SATs'       },
    ...(inv.domain!==DOMAINS.C?[{ id:'telecom',icon:'\u25c9',label:'Telecom' }]:[]),
    { id:'attack',    icon:'\u2297', label:'ATT\u0026CK' },
    { id:'tlp',       icon:'\u25d0', label:'TLP'        },
    { id:'report',    icon:'\u2630', label:'Report'     },
  ]
  const mods = { overview:Overview,actor:ThreatActor,diamond:DiamondModel,killchain:KillChain,veris:VERISMod,coa:CoAMod,iocs:IOCMod,sats:SATSMod,telecom:TelecomMod,attack:AttackMod,tlp:TLPMod,report:ReportMod }
  const Mod = mods[tab]||Overview
  return (
    <div style={{ display:'flex',flex:1,minHeight:0,overflow:'hidden' }}>
      <div style={{ width:148,flexShrink:0,background:T.surf,borderRight:`0.5px solid ${T.border}`,display:'flex',flexDirection:'column',overflow:'hidden' }}>
        <div style={{ padding:'10px 12px',borderBottom:`0.5px solid ${T.border}` }}>
          <button onClick={()=>d({ t:'V', v:'home' })} style={{ background:'none',border:'none',cursor:'pointer',fontSize:10,fontFamily:T.mono,color:T.amber+'80',marginBottom:8,padding:0,display:'block' }} onMouseEnter={e=>e.currentTarget.style.color=T.amber} onMouseLeave={e=>e.currentTarget.style.color=T.amber+'80'}>\u2190 Home</button>
          <div style={{ display:'flex',flexWrap:'wrap',gap:4 }}><Badge c={dc}>{inv.domain}</Badge><Badge c={inv.status===STATUS.A?'green':'gray'}>{inv.status}</Badge></div>
          <p style={{ fontSize:10,color:T.muted,fontFamily:T.mono,marginTop:6,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:124 }}>{inv.title}</p>
        </div>
        <nav style={{ flex:1,padding:6,overflowY:'auto' }}>
          {tabs.map(t=>(
            <button key={t.id} onClick={()=>d({ t:'T', v:t.id })}
              style={{ display:'flex',alignItems:'center',gap:7,width:'100%',padding:'5px 8px',borderRadius:6,border:`0.5px solid ${tab===t.id?T.amber+'40':'transparent'}`,background:tab===t.id?T.amberD:'transparent',cursor:'pointer',fontSize:10,fontFamily:T.mono,color:tab===t.id?T.amber:T.muted,fontWeight:tab===t.id?600:400,marginBottom:2,textAlign:'left',boxSizing:'border-box' }}
              onMouseEnter={e=>{ if(tab!==t.id) e.currentTarget.style.background=T.border+'40' }} onMouseLeave={e=>{ if(tab!==t.id) e.currentTarget.style.background='transparent' }}>
              <span style={{ fontSize:11 }}>{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>
        <div style={{ padding:6,borderTop:`0.5px solid ${T.border}` }}>
          <button onClick={()=>d({ t:'V', v:'dashboard' })} style={{ width:'100%',textAlign:'left',background:'none',border:'none',cursor:'pointer',fontSize:10,fontFamily:T.mono,color:T.faint,padding:'5px 8px',borderRadius:6 }} onMouseEnter={e=>{ e.currentTarget.style.color=T.muted; e.currentTarget.style.background=T.border+'40' }} onMouseLeave={e=>{ e.currentTarget.style.color=T.faint; e.currentTarget.style.background='transparent' }}>\u2630 All</button>
        </div>
      </div>
      <div style={{ flex:1,overflowY:'auto',padding:'18px 20px',minWidth:0 }}><Mod /></div>
    </div>
  )
}

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
const Dashboard = () => {
  const { state:{ invs }, dispatch:d } = useApp()
  const notify = useNotify(d)
  const [editId,setEditId] = useState(null)
  const [editD,setEditD] = useState({})
  const open = inv => { d({ t:'A', v:inv }); d({ t:'V', v:'workbench' }); d({ t:'T', v:'overview' }) }
  const del  = async (id,e) => { e.stopPropagation(); await DB.delete(id); d({ t:'IS', v:invs.filter(i=>i.id!==id) }); notify('Deleted','success') }
  const startEdit = (e,inv) => { e.stopPropagation(); setEditId(inv.id); setEditD({ title:inv.title,status:inv.status,tlp:inv.tlp||'TLP:AMBER',notes:inv.notes||'',confidence:inv.confidence||'Medium' }) }
  const saveEdit  = async (e,inv) => {
    e.stopPropagation()
    const updated = { ...inv,...editD,updatedAt:Date.now() }
    await DB.save(updated); d({ t:'IS', v:invs.map(i=>i.id===inv.id?updated:i) }); setEditId(null); notify('Case updated','success')
  }
  const cancelEdit = e => { e.stopPropagation(); setEditId(null) }
  const dc = { [DOMAINS.T]:'amber',[DOMAINS.C]:'blue',[DOMAINS.H]:'purple' }
  const sc = { [STATUS.A]:'green',[STATUS.D]:'amber',[STATUS.X]:'gray' }
  return (
    <div style={{ padding:24 }}>
      <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:20 }}>
        <div>
          <button onClick={()=>d({ t:'V', v:'home' })} style={{ background:'none',border:'none',cursor:'pointer',fontSize:10,fontFamily:T.mono,color:T.amber+'80',marginBottom:6,padding:0,display:'block' }}>\u2190 Back</button>
          <h2 style={{ fontSize:16,fontWeight:700,color:'#fff',fontFamily:T.mono,margin:0 }}>All Investigations</h2>
          <p style={{ fontSize:10,color:T.muted,fontFamily:T.mono,marginTop:2 }}>{invs.length} total \u00b7 SQLite</p>
        </div>
        <Btn variant="primary" onClick={()=>d({ t:'V', v:'home' })}>+ New</Btn>
      </div>
      {invs.length===0&&<p style={{ textAlign:'center',fontSize:11,color:T.faint,fontFamily:T.mono,padding:'48px 0' }}>No investigations yet.</p>}
      {invs.map(inv=>(
        <div key={inv.id}>
          {editId===inv.id?(
            <div onClick={e=>e.stopPropagation()} style={{ background:T.card,border:`0.5px solid ${T.amber}40`,borderRadius:8,padding:'12px 14px',marginBottom:8 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10 }}>
                <span style={{ fontSize:10,fontWeight:600,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',letterSpacing:'0.06em' }}>Edit case \u2014 {inv.domain?.toUpperCase()}</span>
                <div style={{ display:'flex',gap:6 }}>
                  <Btn variant="save"  size="sm" onClick={e=>saveEdit(e,inv)}>\u2713 Save</Btn>
                  <Btn variant="ghost" size="sm" onClick={cancelEdit}>\u2715 Cancel</Btn>
                </div>
              </div>
              <Inp label="Title" value={editD.title} onChange={v=>setEditD(p=>({...p,title:v}))} />
              <Inp label="Notes" value={editD.notes} onChange={v=>setEditD(p=>({...p,notes:v}))} multiline rows={2} />
              <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10 }}>
                <Sel label="Status"     value={editD.status}     onChange={v=>setEditD(p=>({...p,status:v}))}     options={Object.values(STATUS)} />
                <Sel label="Confidence" value={editD.confidence} onChange={v=>setEditD(p=>({...p,confidence:v}))} options={CONF} />
              </div>
              <Lbl>TLP</Lbl><div style={{ marginBottom:4 }}><TLPPicker value={editD.tlp} onChange={v=>setEditD(p=>({...p,tlp:v}))} /></div>
            </div>
          ):(
            <div onClick={()=>open(inv)}
              style={{ display:'flex',alignItems:'center',gap:8,padding:'9px 12px',border:`0.5px solid ${T.border}`,borderRadius:8,background:T.card,cursor:'pointer',marginBottom:6 }}
              onMouseEnter={e=>e.currentTarget.style.borderColor=T.amber+'50'} onMouseLeave={e=>e.currentTarget.style.borderColor=T.border}>
              <Badge c={dc[inv.domain]||'gray'}>{inv.domain}</Badge>
              <span style={{ flex:1,fontSize:11,fontWeight:600,color:'#fff',fontFamily:T.mono,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{inv.title}</span>
              <span style={{ fontSize:10,color:T.muted,fontFamily:T.mono,flexShrink:0 }}>{fmtDt(inv.createdAt)}</span>
              <Badge c={sc[inv.status]||'gray'}>{inv.status}</Badge>
              {(()=>{ const t=TLP_LEVELS.find(x=>x.id===(inv.tlp||'TLP:AMBER')); return t?<span style={{ fontSize:9,fontWeight:700,fontFamily:T.mono,color:t.color,flexShrink:0 }}>{t.label}</span>:null })()}
              <span style={{ fontSize:10,color:T.muted,fontFamily:T.mono,flexShrink:0 }}>{inv.iocs?.length||0} IOCs</span>
              <div style={{ display:'flex',gap:4,flexShrink:0 }} onClick={e=>e.stopPropagation()}>
                <Btn variant="edit"   size="sm" onClick={e=>startEdit(e,inv)}>\u270e Edit</Btn>
                <Btn variant="danger" size="sm" onClick={e=>del(inv.id,e)}>\u2003\u232b</Btn>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── SETTINGS ────────────────────────────────────────────────────────────────
const Settings = () => {
  const { dispatch:d } = useApp()
  const [key,setKey] = useState('')
  const [saved,setSaved] = useState(false); const [loading,setLoading] = useState(false)
  useEffect(()=>{ window.electronAPI.settings.get('anthropic_api_key').then(k=>{ if(k) setKey('sk-ant-\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022'+k.slice(-4)) }) },[])
  const save = async () => { if (!key||key.includes('\u2022')) return; if (!key.startsWith('sk-ant-')) { alert('Key must start with sk-ant-'); return } setLoading(true); await window.electronAPI.settings.set('anthropic_api_key',key.trim()); setLoading(false); setSaved(true); setTimeout(()=>setSaved(false),3000) }
  return (
    <div style={{ padding:24,maxWidth:560 }}>
      <button onClick={()=>d({ t:'V', v:'home' })} style={{ background:'none',border:'none',cursor:'pointer',fontSize:10,fontFamily:T.mono,color:T.amber+'80',marginBottom:16,padding:0,display:'block' }}>\u2190 Back</button>
      <h2 style={{ fontSize:16,fontWeight:700,color:'#fff',fontFamily:T.mono,margin:'0 0 20px' }}>Settings</h2>
      <Card accent>
        <p style={{ fontSize:9,color:T.amber,fontFamily:T.mono,textTransform:'uppercase',letterSpacing:'0.09em',marginBottom:12 }}>Anthropic API Key</p>
        <Inp label="API Key" value={key} onChange={v=>{ setKey(v); setSaved(false) }} placeholder="sk-ant-api03-\u2026" type="password" />
        <p style={{ fontSize:9,color:T.faint,fontFamily:T.mono,marginBottom:14,lineHeight:1.6 }}>Optional — only needed for AI-powered features (actor analysis, ATT&CK search, report generation, CoA suggestions). All manual investigation work is fully available without a key. Stored in local SQLite, never exposed to the renderer. Get yours at console.anthropic.com</p>
        <div style={{ display:'flex',gap:8,alignItems:'center' }}>
          <Btn variant="primary" onClick={save} disabled={loading||!key||key.includes('\u2022')}>{loading?'\u25cb Saving\u2026':'Save key'}</Btn>
          {saved&&<span style={{ fontSize:10,color:T.green,fontFamily:T.mono }}>\u2713 Saved</span>}
        </div>
      </Card>
    </div>
  )
}

// ─── NOTIFICATION ────────────────────────────────────────────────────────────
const Notification = () => {
  const { state:{ notif } } = useApp()
  if (!notif) return null
  const s = { success:{ bg:T.greenD,color:T.green,br:'rgba(16,185,129,0.3)' },error:{ bg:'rgba(239,68,68,0.12)',color:T.red,br:'rgba(239,68,68,0.3)' },info:{ bg:T.amberD,color:T.amber,br:'rgba(245,158,11,0.3)' } }[notif.t]||{ bg:T.amberD,color:T.amber,br:'rgba(245,158,11,0.3)' }
  return <div style={{ position:'fixed',bottom:20,right:20,padding:'7px 14px',borderRadius:7,fontSize:11,fontWeight:500,fontFamily:T.mono,zIndex:999,background:s.bg,color:s.color,border:`0.5px solid ${s.br}`,maxWidth:320 }}>{notif.m}</div>
}

// ─── ROOT ────────────────────────────────────────────────────────────────────
export default function App() {
  const [state,dispatch] = useReducer(reducer,INIT)
  const [checking,setChecking] = useState(true)
  useEffect(()=>{
    Promise.all([DB.all(),window.electronAPI.settings.get('anthropic_api_key')]).then(([invs,k])=>{
      if (invs?.length) dispatch({ t:'IS', v:invs })
      dispatch({ t:'AK', v:!!k })
      setChecking(false)
    })
  },[])
  if (checking) return <div style={{ display:'flex',alignItems:'center',justifyContent:'center',minHeight:'100vh',background:T.bg }}><p style={{ fontSize:11,color:T.faint,fontFamily:T.mono }}>\u25cb Loading\u2026</p></div>
  const views = { home:Home,wizard:Wizard,workbench:Workbench,dashboard:Dashboard,settings:Settings }
  const View  = views[state.view]||Home
  return (
    <Ctx.Provider value={{ state, dispatch }}>
      <div style={{ minHeight:'100vh',background:T.bg,color:T.text,display:'flex',flexDirection:'column',fontFamily:T.mono }}>
        {state.view!=='workbench'&&(
          <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',padding:'8px 16px',borderBottom:`0.5px solid ${T.border}`,background:T.surf,flexShrink:0 }}>
            <div style={{ fontSize:12,fontWeight:700,color:'#fff',fontFamily:T.mono,letterSpacing:'0.07em' }}>CTI <span style={{ color:T.amber }}>WORKBENCH</span></div>
            <div style={{ display:'flex',gap:8,alignItems:'center' }}>
              <Btn variant="ghost" onClick={()=>dispatch({ t:'V', v:'home' })}>Home</Btn>
              <Btn variant="ghost" onClick={()=>dispatch({ t:'V', v:'dashboard' })}>Investigations ({state.invs.length})</Btn>
              {!state.apiKeySet&&<Btn variant="danger" size="sm" onClick={()=>dispatch({ t:'V', v:'settings' })}>\u26a0 Set API Key</Btn>}
              <Btn variant="ghost" onClick={()=>dispatch({ t:'V', v:'settings' })}>\u2699 Settings</Btn>
            </div>
          </div>
        )}
        <div style={{ flex:1,display:'flex',flexDirection:'column',overflow:state.view==='workbench'?'hidden':'auto' }}><View /></div>
        <Notification />
      </div>
    </Ctx.Provider>
  )
}
