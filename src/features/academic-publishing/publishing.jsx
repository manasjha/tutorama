'use client'

import {useRef, useState} from 'react'
import {RichText} from './reader'

async function submit(operation, payload) {
  const response = await fetch('/api/admin/academic-publishing', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({operation, ...payload}),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.issues?.join('\n') || result.error || 'The request failed.')
  return result
}

export default function Publishing({files, chapter}) {
  const [preview, setPreview] = useState(null)
  const [history, setHistory] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const inFlight = useRef(false)
  const sources = {json: files.json?.source, markdown: files.md?.source}

  async function run(action) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (failure) {
      setError(failure.message)
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  async function loadHistory(topicId) {
    setHistory(await submit('history', {topicId, board: chapter?.board, externalTopicId: chapter?.topic_id}))
  }

  function inspect() {
    setPreview(null)
    setConfirmation(null)
    return run(async () => {
      const result = await submit('preview', sources)
      setPreview({...result, requestId: crypto.randomUUID()})
    })
  }

  function apply() {
    return run(async () => {
      const {operation, ...payload} = confirmation
      const result = await submit(operation, payload)
      setConfirmation(null)
      setPreview(null)
      setMessage(operation === 'publish' ? `Published version ${result.version}.` : `Version ${result.version} is active.`)
      await loadHistory(payload.topicId)
    })
  }

  return <div className="stack">
    <section className="panel">
      <h2>Validate and publish</h2>
      <p>Review the student notes and compare them with the active chapter release before publishing.</p>
      <div className="results-bar">
        <button className="secondary" disabled={busy || !sources.json || !sources.markdown}
          onClick={inspect}>Validate and preview</button>
        <button className="secondary" disabled={busy || !chapter?.topic_id}
          onClick={() => run(() => loadHistory(preview?.topicId))}>Load version history</button>
      </div>
      {error && <p role="alert" className="whitespace-pre-line">{error}</p>}
      {message && <p role="status" className="success">{message}</p>}
    </section>

    {preview && <section className="panel">
      <h2>Student Preview</h2>
      <p>{preview.chapter} · {preview.firstRelease ? 'First release' : 'Update to active release'}</p>
      {preview.notes.map(note => <article key={note.id} className="content-item">
        <h4>{note.title}</h4><small>{note.concept_id || 'Chapter-wide'}</small><RichText>{note.body}</RichText>
      </article>)}
      <h3 className="mt-4 font-bold">Changes to student notes</h3>
      <ul className="content-list">{preview.changes.map(change => <li key={change.id}>
        <strong>{change.action}</strong> · {change.title}
      </li>)}</ul>
      {!preview.changes.length && <p>Student notes are unchanged.</p>}
      <button className="upload mt-4" disabled={busy} onClick={() => setConfirmation({
        operation: 'publish', ...sources, hash: preview.hash, revision: preview.revision, receipt: preview.receipt,
        requestId: preview.requestId, topicId: preview.topicId,
      })}>Publish</button>
    </section>}

    {history && <section className="panel">
      <h2>Version history</h2>
      {!history.releases.length && <p>No versions have been published for this chapter.</p>}
      <ul className="content-list">{history.releases.map(release => <li key={release.id}>
        <div className="results-bar">
          <strong>Version {release.version}</strong>
          {history.active?.release_id === release.id ? <span className="badge">Active</span> :
            <button className="secondary" disabled={busy} onClick={() => setConfirmation({
              operation: 'reactivate', topicId: history.topicId, releaseId: release.id,
              revision: history.active?.revision ?? null, requestId: crypto.randomUUID(), version: release.version,
            })}>Reactivate</button>}
        </div>
        <p><time dateTime={release.created_at}>{new Date(release.created_at).toLocaleString()}</time> · Publisher {release.published_by}</p>
      </li>)}</ul>
      {!!history.events.length && <details className="disclosure"><summary>Publication activity</summary>
        <ul className="content-list">{history.events.map((event, index) => <li key={index}>
          {event.action === 'publish' ? 'Published' : 'Reactivated'} version {history.releases.find(release => release.id === event.release_id)?.version}
          {' · '}<time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time>{' · '}{event.actor_id}
        </li>)}</ul>
      </details>}
    </section>}

    {confirmation && <section className="panel" aria-labelledby="publication-confirmation">
      <h2 id="publication-confirmation">{confirmation.operation === 'publish' ? 'Confirm publication' : 'Confirm reactivation'}</h2>
      <p>{confirmation.operation === 'publish'
        ? `${preview.chapter} · ${preview.notes.length} student notes · ${preview.firstRelease ? 'First release' : 'New release'}`
        : `${chapter?.title ?? 'Chapter'} · Version ${confirmation.version}`}</p>
      <div className="results-bar">
        <button className="upload" disabled={busy} onClick={apply}>Confirm</button>
        <button className="secondary" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</button>
      </div>
      {error && <p role="alert" className="whitespace-pre-line">{error}</p>}
    </section>}
  </div>
}
