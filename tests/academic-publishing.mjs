import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compareNotes, inspectCandidate} from '../src/features/academic-publishing/candidate.mjs'
import {readRepository, validateRepository} from '../src/features/academic-publishing/repository.mjs'

const sample = name => readFileSync(new URL(`../src/features/academic-publishing/sample/chapter-01.${name}`, import.meta.url), 'utf8')
const original = sample('json')
const markdown = sample('md')
const chapter = JSON.parse(original)
const repository = readRepository(chapter)
assert.deepEqual(Object.values(repository.counts), [8, 40, 24, 23, 24, 11, 75, 225])
assert.deepEqual(validateRepository(repository, markdown), [])
assert.match(inspectCandidate(original, markdown).issues.join(' '), /Publishing requires schema/)
const fixture = structuredClone(chapter)
fixture.schema_version = '0.2.0'
fixture.student_notes = [
  {id: 'test-note', title: 'Staging fixture', body: 'A sequence is an ordered list. $2^2 = 4$.', concept_id: 'C01'},
]
const publishMarkdown = markdown.replace('Version 0.1.0', 'Version 0.2.0')
const candidate = inspectCandidate(JSON.stringify(fixture), publishMarkdown)
assert.deepEqual(candidate.issues, [])
assert.equal(candidate.notes.length, 1)
assert.notEqual(inspectCandidate(JSON.stringify(fixture), publishMarkdown + '\n').hash, candidate.hash)
assert.match(inspectCandidate(JSON.stringify(fixture), publishMarkdown.replace('Class 6', 'Class 7')).issues.join(' '), /Metadata differs/)
const broken = structuredClone(fixture)
broken.student_notes[0].concept_id = 'missing'
broken.student_notes.push(broken.student_notes[0])
assert.match(inspectCandidate(JSON.stringify(broken), publishMarkdown).issues.join(' '), /unknown concept.*Duplicate student note ID/)
assert.deepEqual(compareNotes(
  [{...candidate.notes[0], title: 'Old title', display_order: 0}, {id: 'remove', title: 'Old note'}],
  [...candidate.notes, {id: 'add', title: 'New note'}],
).map(change => change.action), ['Changed', 'Added', 'Removed'])
console.log('Academic repository and publishing validation passed.')
