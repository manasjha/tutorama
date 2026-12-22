import { createHash } from 'node:crypto'
import { readRepository, validateRepository } from './repository.mjs'

const text = value => typeof value === 'string' && value.trim().length > 0

export function inspectCandidate(jsonSource, markdown) {
  if (!text(jsonSource) || !text(markdown)) return {issues: ['Upload both repository files.']}
  let data
  try {
    data = JSON.parse(jsonSource)
  } catch {
    return {issues: ['JSON could not be parsed.']}
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {issues: ['The JSON root must be an object.']}
  const repository = readRepository(data)
  const issues = validateRepository(repository, markdown)
  if (!['0.1.0', '0.2.0'].includes(data.schema_version)) issues.push('Unsupported repository schema version.')
  if (data.schema_version !== '0.2.0') issues.push('Publishing requires schema 0.2.0 with student notes. Version 0.1.0 remains supported for review.')
  const markdownVersion = markdown.match(/^\*\*Version\s+([^\s·*]+)\s*[·*]/im)?.[1]
  if (markdownVersion !== data.schema_version) issues.push('Markdown version must match the JSON schema version.')
  const notes = Array.isArray(data.student_notes) ? data.student_notes : []
  if (!notes.length) issues.push('Add at least one student note.')
  const conceptIds = new Set(repository.concepts.map(concept => concept.id))
  const ids = new Set()
  for (const [index, note] of notes.entries()) {
    const path = `student_notes[${index}]`
    if (!note || typeof note !== 'object' || Array.isArray(note)) {
      issues.push(`${path} must be an object.`)
      continue
    }
    for (const field of ['id', 'title', 'body']) {
      if (!text(note[field])) issues.push(`${path}.${field} is required.`)
    }
    if (text(note.id)) {
      if (ids.has(note.id)) issues.push(`Duplicate student note ID: ${note.id}.`)
      ids.add(note.id)
    }
    if (note.concept_id != null && !conceptIds.has(note.concept_id)) issues.push(`${path} references an unknown concept.`)
  }
  if (issues.length) return {issues}
  const hash = createHash('sha256').update(JSON.stringify([jsonSource, markdown])).digest('hex')
  return {issues, data, hash, notes: notes.map(({id, title, body, concept_id}) => ({id, title, body, concept_id: concept_id ?? null}))}
}

export function compareNotes(previous, next) {
  const byId = new Map(previous.map(note => [note.id, note]))
  const nextIds = new Set(next.map(note => note.id))
  const changes = []
  for (const [position, note] of next.entries()) {
    const old = byId.get(note.id)
    if (!old) changes.push({id: note.id, title: note.title, action: 'Added'})
    else if (old.title !== note.title || old.body !== note.body || old.concept_id !== note.concept_id || old.display_order !== position) {
      changes.push({id: note.id, title: note.title, action: 'Changed'})
    }
  }
  for (const old of previous) {
    if (!nextIds.has(old.id)) changes.push({id: old.id, title: old.title, action: 'Removed'})
  }
  return changes
}
