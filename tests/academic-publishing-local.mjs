import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createServerClient} from '@supabase/ssr'
import {createClient} from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const base = process.env.NEXT_PUBLIC_SITE_URL
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
for (const input of [url, base]) assert(['localhost', '127.0.0.1'].includes(new URL(input).hostname))
assert(key && secret)
const service = createClient(url, secret, {auth: {persistSession: false}})
const fixtureId = `academic-fixture-${randomUUID()}`
const topicId = randomUUID()

function sql(statement) {
  return execFileSync('docker', ['exec', '-i', 'supabase_db_tutorama-local', 'psql',
    '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres'], {input: statement, encoding: 'utf8'})
}

async function account() {
  const email = `${randomUUID()}@example.test`
  const password = randomUUID()
  const {data, error} = await service.auth.admin.createUser({email, password, email_confirm: true})
  assert.ifError(error)
  const cookies = new Map()
  const client = createServerClient(url, key, {cookies: {
    getAll: () => Array.from(cookies, ([name, value]) => ({name, value})),
    setAll: entries => entries.forEach(({name, value}) => cookies.set(name, value)),
  }})
  assert.ifError((await client.auth.signInWithPassword({email, password})).error)
  return {id: data.user.id, client, cookie: Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; ')}
}

async function request(actor, operation, payload, status = 200) {
  const response = await fetch(new URL('/api/admin/academic-publishing', base), {
    method: 'POST', headers: {'Content-Type': 'application/json', cookie: actor?.cookie ?? ''},
    body: JSON.stringify({operation, ...payload}), signal: AbortSignal.timeout(90000),
  })
  const result = await response.json()
  assert.equal(response.status, status, JSON.stringify(result))
  return result
}

const admin = await account()
const parent = await account()
try {
  sql(`update public.profiles set role = 'admin' where id = '${admin.id}';
    insert into public.topics (id, curriculum_version_id, external_topic_id, grade, subject, topic_name,
      sequence_order, is_active, source_id, topic_group, source_sequence, estimated_pages, sizing, page_count_basis)
    select '${topicId}', version_id, '${fixtureId}', grade, subject, topic_name,
      sequence_order, true, source_id, topic_group, source_sequence, estimated_pages, sizing, page_count_basis
    from public.active_curriculum_topics where external_topic_id = 'CBSE-6-MAT-001';`)

  const sample = name => readFileSync(new URL(`../src/features/academic-publishing/sample/chapter-01.${name}`, import.meta.url), 'utf8')
  const chapter = JSON.parse(sample('json'))
  await request(null, 'preview', {}, 403)
  await request(parent, 'preview', {}, 403)
  await request(parent, 'history', {topicId}, 403)
  assert((await parent.client.from('academic_releases').select('id')).error)
  assert((await parent.client.rpc('academic_change_release', {
    p_topic: topicId, p_actor: admin.id, p_request: randomUUID(), p_revision: null,
    p_repository: null, p_hash: null, p_target: randomUUID(),
  })).error)
  const original = await request(admin, 'preview', {json: sample('json'), markdown: sample('md')}, 422)
  assert.match(original.issues.join(' '), /Publishing requires schema/)
  chapter.chapter.topic_id = fixtureId
  chapter.schema_version = '0.2.0'
  chapter.student_notes = [{id: 'fixture', title: 'Fixture', body: 'Staging-only example. $2^2 = 4$.', concept_id: 'C01'}]
  const markdown = sample('md').replace('CBSE-6-MAT-001', fixtureId).replace('Version 0.1.0', 'Version 0.2.0')
  const pushCandidate = (sources, preview) => ({
    ...sources, topicId, revision: preview.revision, hash: preview.hash, receipt: preview.receipt, requestId: randomUUID(),
  })
  const sources = {json: JSON.stringify(chapter), markdown}
  const snapshot = await request(admin, 'preview', sources)
  assert.equal(snapshot.firstRelease, true)
  assert.deepEqual(snapshot.notes, chapter.student_notes)
  const first = pushCandidate(sources, snapshot)
  await request(admin, 'publish', {...first, receipt: ''}, 409)
  await request(admin, 'publish', {...first, markdown: markdown + '\n'}, 409)
  const responses = await Promise.all([first, {...first, requestId: randomUUID()}].map(async payload => {
    const response = await fetch(new URL('/api/admin/academic-publishing', base), {
      method: 'POST', headers: {'Content-Type': 'application/json', cookie: admin.cookie},
      body: JSON.stringify({operation: 'publish', ...payload}), signal: AbortSignal.timeout(90000),
    })
    return {payload, status: response.status, result: await response.json()}
  }))
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409], JSON.stringify(responses))
  const published = responses.find(response => response.status === 200)
  assert.deepEqual(await request(admin, 'publish', published.payload), published.result)
  const {releaseId} = published.result

  const previous = await request(admin, 'history', {topicId})
  assert.equal(previous.active.release_id, releaseId)
  const rejected = await service.rpc('academic_change_release', {
    p_topic: topicId, p_actor: admin.id, p_request: randomUUID(), p_revision: previous.active.revision,
    p_repository: {...chapter, student_notes: [chapter.student_notes[0], chapter.student_notes[0]]},
    p_hash: 'a'.repeat(64), p_target: null,
  })
  assert(rejected.error)
  assert.deepEqual(await request(admin, 'history', {topicId}), previous)

  chapter.student_notes[0].title = 'Updated fixture'
  const nextSources = {json: JSON.stringify(chapter), markdown}
  const nextPreview = await request(admin, 'preview', nextSources)
  assert.deepEqual(nextPreview.changes.map(change => change.action), ['Changed'])
  const next = await request(admin, 'publish', pushCandidate(nextSources, nextPreview))
  assert.equal(next.version, 2)
  const current = await request(admin, 'history', {topicId})
  assert.equal(current.active.release_id, next.releaseId)
  await request(admin, 'reactivate', {topicId, releaseId, revision: current.active.revision, requestId: randomUUID()})
  const restored = await request(admin, 'history', {topicId})
  assert.equal(restored.active.release_id, releaseId)
  assert.equal(restored.events[0].action, 'reactivate')
  assert.equal(restored.releases.length, 2)
  const pinned = await service.from('academic_release_notes').select('title').eq('release_id', next.releaseId).single()
  assert.ifError(pinned.error)
  assert.equal(pinned.data.title, 'Updated fixture')
  console.log('Local Supabase publication, permissions, concurrency, retry, rollback and version retention passed.')
} finally {
  sql(`begin;
    delete from public.academic_active_releases where topic_id = '${topicId}';
    delete from public.academic_publication_events where topic_id = '${topicId}';
    delete from public.academic_release_notes where release_id in (select id from public.academic_releases where topic_id = '${topicId}');
    delete from public.academic_releases where topic_id = '${topicId}';
    delete from public.topics where id = '${topicId}';
  commit;`)
  await Promise.all([admin, parent].map(actor => service.auth.admin.deleteUser(actor.id)))
}
