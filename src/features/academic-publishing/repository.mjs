const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
export const items = value => Array.isArray(value) ? value.filter(isRecord) : []
export const strings = value => Array.isArray(value) ? value.filter(value => typeof value === 'string') : []
export const label = value => String(value ?? '').replaceAll('_', ' ').replace(/^./, character => character.toUpperCase())

const outcome = {
  id: 'text', target_proficiency: 'text', description: 'text', independent_evidence: 'text',
  assessment_family_ids: 'strings', report_label: 'text',
}
const variant = {
  id: 'text', suggested_use: 'text', prompt: 'text', answer: 'text', solution: 'text',
  answer_type: 'text', scoring_rule: 'text',
}
const family = {
  id: 'text', concept_id: 'text', outcome_ids: 'strings', difficulty: 'text',
  question_type: 'text', skill: 'text', scope: 'text', learning_goals: 'strings',
  estimated_minutes_per_question: 'number', hint: 'text', variants: [variant],
}
const timedContent = {id: 'text', difficulty: 'strings', learning_goals: 'strings', estimated_minutes: 'number', content: 'text'}
const concept = {
  id: 'text', title: 'text', source_sections: 'strings', scope: 'text',
  prerequisite_concept_ids: 'strings', outcomes: [outcome], question_families: [family],
  teaching_blocks: [{...timedContent, type: 'text'}],
  visual_aids: [{...timedContent, title: 'text', format: 'text', teaching_prompt: 'text'}],
  misconceptions: [{id: 'text', mistake: 'text', diagnostic_prompt: 'text', correction: 'text'}],
  diagnostic: {id: 'text', prompt: 'text', expected_answer: 'text', if_gap: 'text', estimated_minutes: 'number'},
  worked_example_ids: 'strings',
}
const chapterSchema = {
  topic_id: 'text', board: 'text', class: 'number', subject: 'text', title: 'text', chapter_number: 'number',
  academic_year: 'text', textbook: 'text', estimated_pages: 'number', sizing: 'text', objective: 'text', topics_bank_url: 'text',
}
const schema = {
  schema_version: 'text', status: 'text', language: 'text', chapter: chapterSchema,
  sources: [{id: 'text', description: 'text', url: 'text'}],
  frameworks: {proficiency: 'map', difficulty: 'map', learning_goals: 'map', scope: 'map', assessment_status: 'map',
    coverage_status: 'strings', question_variant_usage: 'map', proficiency_evidence_rule: 'text'},
  chapter_prerequisites: [{id: 'text', description: 'text', prompt: 'text', answer: 'text', remediation: 'text'}],
  concepts: [concept],
}
const predicates = {
  text: value => typeof value === 'string' && !!value.trim(),
  number: value => typeof value === 'number' && Number.isFinite(value),
  strings: value => Array.isArray(value) && value.every(predicates.text),
  map: value => isRecord(value) && Object.keys(value).length > 0,
}
const optionalEmpty = new Set(['prerequisite_concept_ids'])

function check(value, specification, path, issues) {
  if (typeof specification === 'string') {
    if (!predicates[specification](value)) issues.push(`${path} must be ${specification === 'strings' ? 'an array of strings' : specification === 'map' ? 'a populated object' : 'a valid ' + specification}.`)
    else if (specification === 'strings' && !value.length && !optionalEmpty.has(path.split('.').at(-1))) issues.push(`${path} is empty.`)
    return
  }
  if (Array.isArray(specification)) {
    if (!Array.isArray(value) || !value.length) issues.push(`${path} must be a populated array.`)
    else value.forEach((entry, index) => check(entry, specification[0], `${path}[${index}]`, issues))
    return
  }
  if (!isRecord(value)) {
    issues.push(`${path} must be an object.`)
    return
  }
  for (const [key, field] of Object.entries(specification)) {
    check(value[key], field, path ? `${path}.${key}` : key, issues)
  }
}

export const inventoryLabels = {
  concepts: 'Concepts', learning_outcomes: 'Learning outcomes', teaching_blocks: 'Teaching blocks',
  visual_aids: 'Visual aids', misconceptions: 'Misconceptions', diagnostics: 'Diagnostics',
  question_families: 'Question families', question_variants: 'Question variants',
}

export function readRepository(data) {
  const concepts = items(data?.concepts)
  const prerequisites = items(data?.chapter_prerequisites)
  const families = concepts.flatMap(concept => items(concept.question_families).map(family => ({concept, family})))
  const questions = families.flatMap(({concept, family}) => items(family.variants).map(variant => ({concept, family, variant})))
  const conceptCount = key => concepts.reduce((sum, concept) => sum + items(concept[key]).length, 0)
  const histogram = key => Object.fromEntries([...new Set(families.map(({family}) => family[key]).filter(predicates.text))].sort()
    .map(difficulty => [difficulty, families.filter(({family}) => family[key] === difficulty).length]))
  return {
    data, chapter: data?.chapter, frameworks: data?.frameworks, concepts, prerequisites, families, questions,
    difficulty: histogram('difficulty'),
    counts: {
      concepts: concepts.length, learning_outcomes: conceptCount('outcomes'), teaching_blocks: conceptCount('teaching_blocks'),
      visual_aids: conceptCount('visual_aids'), misconceptions: conceptCount('misconceptions'),
      diagnostics: prerequisites.length + concepts.filter(concept => isRecord(concept.diagnostic)).length,
      question_families: families.length, question_variants: questions.length,
    },
  }
}

function compareMarkdown(markdown, chapter, issues) {
  const heading = markdown.match(/^##\s+(.+?)\s+Class\s+(\d+)\s+(.+?)\s*[·|]\s*Chapter\s+(\d+)\s*[—–:-]\s*(.+)$/im)
  const fields = [
    ['board', heading?.[1]], ['class', heading?.[2]], ['subject', heading?.[3]],
    ['chapter_number', heading?.[4]], ['title', heading?.[5]],
  ]
  for (const [key, field] of Object.entries({topic_id: 'Topic ID', textbook: 'Textbook', academic_year: 'Academic year', estimated_pages: 'Pages', sizing: 'Sizing'})) {
    const found = markdown.match(new RegExp('\\*\\*' + field + ':\\*\\*\\s*([^·\\r\\n]+)', 'i'))
    fields.push([key, found?.[1]?.replaceAll(String.fromCharCode(96), '')])
  }
  const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').replace(/[–—]/g, '-').toLowerCase()
  for (const [key, value] of fields) {
    if (!value) issues.push(`Markdown metadata is missing ${label(key).toLowerCase()}.`)
    else if (normalize(value) !== normalize(chapter[key])) issues.push(`Metadata differs for ${label(key).toLowerCase()}: Markdown “${value.trim()}”, JSON “${chapter[key] ?? ''}”.`)
  }
}

export function validateRepository(repository, markdown) {
  const {data, concepts, prerequisites, frameworks, counts, difficulty} = repository
  if (!data) return []
  const issues = []
  check(data, schema, '', issues)
  const ids = new Set()
  function register(record) {
    if (!predicates.text(record?.id)) return
    if (ids.has(record.id)) issues.push(`Duplicate ID: ${record.id}.`)
    ids.add(record.id)
  }
  function references(owner, values, targets, field) {
    for (const id of strings(values)) {
      if (!Object.hasOwn(targets, id)) issues.push(`${owner || 'Record'} has a broken ${field} reference: ${id}.`)
    }
  }
  const index = records => Object.fromEntries(records.filter(record => predicates.text(record.id)).map(record => [record.id, true]))
  const conceptIds = index(concepts)
  ;[...items(data.sources), ...prerequisites].forEach(register)
  for (const current of concepts) {
    register(current)
    register(current.diagnostic)
    for (const key of ['outcomes', 'teaching_blocks', 'visual_aids', 'misconceptions', 'question_families']) items(current[key]).forEach(register)
    const families = items(current.question_families)
    const outcomes = items(current.outcomes)
    const variants = families.flatMap(family => items(family.variants))
    variants.forEach(register)
    references(current.id, current.prerequisite_concept_ids, conceptIds, 'prerequisite concept')
    if (strings(current.prerequisite_concept_ids).includes(current.id)) issues.push(`${current.id} lists itself as a prerequisite.`)
    references(current.id, current.worked_example_ids, index(variants.filter(variant => variant.suggested_use === 'worked_example')), 'worked example')
    references(current.id, [current.scope], frameworks?.scope ?? {}, 'scope')
    for (const outcome of outcomes) {
      references(outcome.id, outcome.assessment_family_ids, index(families), 'assessment family')
      references(outcome.id, [outcome.target_proficiency], frameworks?.proficiency ?? {}, 'proficiency')
    }
    for (const family of families) {
      if (family.concept_id !== current.id) issues.push(`${family.id} refers to concept ${family.concept_id}, but is listed under ${current.id}.`)
      references(family.id, family.outcome_ids, index(outcomes), 'learning outcome')
      references(family.id, [family.scope], frameworks?.scope ?? {}, 'scope')
    }
    for (const record of [...families, ...items(current.teaching_blocks), ...items(current.visual_aids)]) {
      references(record.id, [record.difficulty].flat(), frameworks?.difficulty ?? {}, 'difficulty')
      references(record.id, record.learning_goals, frameworks?.learning_goals ?? {}, 'learning goal')
    }
  }
  if (data.counts != null) {
    for (const [key, computed] of Object.entries(counts)) {
      if (data.counts[key] !== computed) issues.push(`Declared ${inventoryLabels[key].toLowerCase()} count is ${data.counts[key] ?? 'missing'}. Found ${computed}.`)
    }
    for (const key of new Set([...Object.keys(difficulty), ...Object.keys(data.counts?.families_by_difficulty ?? {})])) {
      if (data.counts?.families_by_difficulty?.[key] !== (difficulty[key] ?? 0)) issues.push(`Declared ${key} difficulty count differs from the question families.`)
    }
  }
  if (markdown && isRecord(data.chapter)) compareMarkdown(markdown, data.chapter, issues)
  return issues
}
