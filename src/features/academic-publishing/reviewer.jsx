'use client'

import {useMemo, useRef, useState} from 'react'
import {BookOpen, FileCode2, FileText, LayoutGrid, ListChecks, Send, ShieldCheck, UploadCloud} from 'lucide-react'
import Reader from './reader'
import Publishing from './publishing'
import {Overview, QuestionBank, Structured, Validation} from './content'
import {readRepository, validateRepository} from './repository.mjs'

const tabs = [
  ['Overview', LayoutGrid], ['Markdown Reader', BookOpen], ['Structured Preview', FileCode2],
  ['Question Bank', ListChecks], ['Validation', ShieldCheck], ['Publish', Send],
]

export default function Reviewer({initialFiles}) {
  const input = useRef(null)
  const [active, setActive] = useState('Overview')
  const [files, setFiles] = useState(initialFiles)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const uploadVersion = useRef(0)
  const repository = useMemo(() => readRepository(files.json?.data), [files.json?.data])
  const issues = useMemo(() => validateRepository(repository, files.md?.source), [repository, files.md?.source])
  const isSample = files === initialFiles

  async function load(selection) {
    const version = ++uploadVersion.current
    setLoading(true)
    const entries = await Promise.all(Array.from(selection, async file => {
      const type = file.name.split('.').pop().toLowerCase()
      if (!['md', 'json'].includes(type)) return ['unsupported', {error: 'Choose a Markdown or JSON file.'}]
      try {
        if (file.size > 20 * 1024 * 1024) throw Error('File exceeds 20 MB.')
        const source = (await file.text()).replace(/^\uFEFF/, '')
        const data = type === 'json' ? JSON.parse(source) : undefined
        if (type === 'json' && (!data || Array.isArray(data) || typeof data !== 'object')) {
          throw Error('The JSON root must be an object.')
        }
        if (!source.trim()) throw Error('The file is empty.')
        return [type, {name: file.name, source, data}]
      } catch (error) {
        return [type, {name: file.name, error: error.message}]
      }
    }))
    if (version !== uploadVersion.current) return
    setLoading(false)
    const {unsupported, ...next} = Object.fromEntries(entries)
    if (Object.keys(next).length) setFiles(previous => ({...(previous === initialFiles ? {} : previous), ...next}))
    setNotice(unsupported?.error || '')
  }

  return <div className="academic-reviewer">
    <header className="top"><div className="wrap top-row"><div className="brand">Academic Workspace</div>
      <button className="upload" onClick={() => input.current.click()}><UploadCloud size={17}/> Upload files</button>
      <input ref={input} hidden type="file" multiple accept=".md,.json" onChange={event => {load(event.target.files); event.target.value = ''}}/>
    </div></header>
    <div className="wrap reviewer-main">
      <section className="hero">
        <div className="hero-label"><BookOpen size={15}/> Curriculum review</div>
        <h1>Academic Content Reviewer</h1>
        <p>Review chapter repositories before they go live.</p>
      </section>
      <nav className="tabs" aria-label="Reviewer sections">{tabs.map(([name, Icon]) =>
        <button key={name} aria-current={active === name ? 'page' : undefined} onClick={() => setActive(name)}><Icon size={16}/>{name}</button>)}</nav>
      {notice && <p role="alert">{notice}</p>}
      {active === 'Overview' && <section className="panel" onDragOver={event => event.preventDefault()} onDrop={event => {event.preventDefault(); load(event.dataTransfer.files)}}>
        <div className="results-bar"><h2>Chapter files</h2>{isSample ? <span className="badge">Preloaded sample</span> :
          <button className="secondary" onClick={() => {uploadVersion.current++; setFiles(initialFiles); setNotice(''); setLoading(false)}}>Restore sample</button>}</div>
        <p>Drop both files here or use Upload files.</p>
        <div className="file-grid">{[['md', 'Markdown', FileText], ['json', 'Structured repository', FileCode2]].map(([type, label, Icon]) =>
          <div className="file" key={type}><span className="file-icon"><Icon size={20}/></span><div><strong>{label}</strong>
            <small>{files[type]?.name || 'Awaiting .' + type + ' file'}</small>
            {files[type]?.error && <p role="alert">{files[type].error}</p>}</div></div>)}</div>
      </section>}
      {active === 'Markdown Reader' && (files.md?.source ? <Reader key={files.md.name} source={files.md.source}/> :
        <section className="panel"><h2>Markdown reader</h2><p>{files.md?.error || 'Upload a Markdown file to start reading.'}</p></section>)}
      {active === 'Overview' && repository.data && <Overview repo={repository}/>}
      {active === 'Validation' && <Validation files={files} issues={issues}/>}
      {active === 'Structured Preview' && repository.data && <Structured key={files.json.name} repo={repository}/>}
      {active === 'Question Bank' && repository.data && <QuestionBank key={files.json.name} repo={repository}/>}
      {['Structured Preview', 'Question Bank'].includes(active) && !repository.data &&
        <section className="panel"><h2>{active}</h2><p>{files.json?.error || 'Upload a JSON repository to continue.'}</p></section>}
      {active === 'Publish' && (loading ? <p role="status">Loading files…</p> :
        <Publishing files={files} chapter={repository.chapter}/>)}
    </div>
  </div>
}
