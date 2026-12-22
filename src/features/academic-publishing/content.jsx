'use client'

import {useState} from 'react'
import {ChevronDown, CircleCheck, TriangleAlert} from 'lucide-react'
import {inventoryLabels, items, label, strings} from './repository.mjs'
import {RichText} from './reader'

const value = input => ['number', 'string'].includes(typeof input) ? String(input) : ''
const text = input => value(input) || 'Missing content'
const safeLink = input => /^https?:\/\//i.test(value(input)) ? value(input) : undefined

function Copy({children}) {
  return <RichText>{text(children)}</RichText>
}

function Badge({children}) {
  return <span className="badge">{text(children)}</span>
}

function Disclosure({title, children, className = ''}) {
  return <details className={'disclosure ' + className}><summary>{title}<ChevronDown size={17}/></summary>{children}</details>
}

function Notes({fields}) {
  return <dl className="notes">{fields.map(([name, content]) => <div key={name}><dt>{name}</dt><dd><Copy>{content}</Copy></dd></div>)}</dl>
}

export function Overview({repo}) {
  const {chapter, data, counts, difficulty, concepts, frameworks} = repo
  const rows = [...new Set([...Object.keys(frameworks?.difficulty ?? {}), ...Object.keys(difficulty)])].sort()
  const metadata = [
    ['Board', chapter?.board], ['Class', chapter?.class], ['Subject', chapter?.subject],
    ['Chapter', chapter?.chapter_number], ['Academic year', chapter?.academic_year], ['Textbook', chapter?.textbook],
    ['Estimated pages', chapter?.estimated_pages], ['Sizing', chapter?.sizing], ['Version', data.schema_version],
    ['Status', label(value(data.status))], ['Language', data.language],
  ]
  return <div className="stack">
    <section className="panel"><div className="eyebrow">{value(chapter?.topic_id)}</div>
      <h2>{text(chapter?.title)}</h2><Copy>{chapter?.objective}</Copy>
      <dl className="metadata">{metadata.map(([name, entry]) => <div key={name}><dt>{name}</dt><dd>{text(entry)}</dd></div>)}</dl>
    </section>
    <section className="metrics" aria-label="Chapter inventory">{Object.entries(counts).map(([key, count]) =>
      <div className="metric" key={key}><strong>{count}</strong><span>{inventoryLabels[key]}</span></div>)}</section>
    <div className="overview-grid">
      <section className="panel"><h2>Difficulty distribution</h2><p>Question families by level</p>
        {rows.map(level => <div key={level} className="bar-row" title={value(frameworks?.difficulty?.[level])}>
          <span>{level}</span><meter min={0} max={Math.max(1, counts.question_families)} value={difficulty[level] ?? 0}/><strong>{difficulty[level] ?? 0}</strong>
        </div>)}
      </section>
      <section className="panel"><h2>Curriculum sources</h2><ul className="sources">{items(data.sources).map((source, index) => <li key={index}>
        <a href={safeLink(source.url)} target="_blank" rel="noreferrer">{text(source.id)}</a><p>{text(source.description)}</p>
      </li>)}</ul></section>
    </div>
    <section className="panel"><h2>Learning outcomes</h2>{concepts.map((concept, index) =>
      <Disclosure key={index} title={text(concept.title)}><OutcomeList concept={concept} frameworks={frameworks}/></Disclosure>)}</section>
  </div>
}

function OutcomeList({concept, frameworks}) {
  return <ul className="content-list">{items(concept.outcomes).map((outcome, index) =>
    <li key={index}><div className="tags"><Badge>{outcome.id}</Badge><span title={value(frameworks?.proficiency?.[value(outcome.target_proficiency)])}><Badge>{outcome.target_proficiency}</Badge></span></div>
      <strong>{text(outcome.description)}</strong><p>{text(outcome.independent_evidence)}</p>
      <small>Assessment families · {strings(outcome.assessment_family_ids).join(', ')}</small>
    </li>)}</ul>
}

function Question({entry, related = false}) {
  const {concept, family, variant} = entry
  return <article className="question-card">
    <div className="tags"><Badge>{variant.id}</Badge><Badge>{family.difficulty}</Badge><Badge>{label(value(family.question_type))}</Badge><Badge>{label(value(family.scope))}</Badge></div>
    <small>{text(concept.title)} · {label(value(variant.suggested_use))}</small>
    <div className="prompt"><Copy>{variant.prompt}</Copy></div>
    <Disclosure title="Hint"><Copy>{family.hint}</Copy></Disclosure>
    <Disclosure title="Answer"><Copy>{variant.answer}</Copy></Disclosure>
    <Disclosure title="Solution and scoring"><Notes fields={[['Solution', variant.solution], ['Scoring rule', variant.scoring_rule], ['Answer type', label(value(variant.answer_type))]]}/></Disclosure>
    {related && <Disclosure title="Related variations">{items(family.variants).filter(sibling => sibling !== variant).map((sibling, index) =>
      <Question key={index} entry={{concept, family, variant: sibling}}/>)}</Disclosure>}
  </article>
}

function Diagnostic({entry, chapter = false}) {
  return <article className="content-item"><Badge>{entry.id}</Badge>{chapter && <h4>{text(entry.description)}</h4>}
    <Copy>{entry.prompt}</Copy>
    <Disclosure title="Answer and remediation"><Notes fields={[
      ['Expected answer', chapter ? entry.answer : entry.expected_answer],
      ['Remediation', chapter ? entry.remediation : entry.if_gap],
    ]}/></Disclosure>
  </article>
}

function ConceptCard({concept, repo}) {
  const {concepts, questions, frameworks} = repo
  const dependencies = strings(concept.prerequisite_concept_ids)
  const worked = new Set(strings(concept.worked_example_ids))
  const examples = questions.filter(entry => entry.concept === concept && worked.has(entry.variant.id))
  const families = items(concept.question_families)
  const diagnostic = items([concept.diagnostic])[0]
  return <Disclosure className="concept-card" title={<span className="concept-title"><Badge>{concept.id}</Badge><span>{text(concept.title)}</span><small>{label(value(concept.scope))} · {families.length} families</small></span>}>
    <div className="concept-body">
      <p>Textbook sections · {strings(concept.source_sections).join(', ') || 'Missing sections'}</p>
      <Disclosure title="Learning objectives and proficiency" ><OutcomeList concept={concept} frameworks={frameworks}/></Disclosure>
      <Disclosure title="Prerequisites and diagnostic">
        <p>{dependencies.length ? dependencies.map(id => `${id} · ${value(concepts.find(entry => entry.id === id)?.title)}`).join(' / ') : 'No prerequisite concepts listed.'}</p>
        {diagnostic && <Diagnostic entry={diagnostic}/>}
      </Disclosure>
      <Disclosure title="Teaching explanations and revision">{items(concept.teaching_blocks).map((block, index) => <article className="content-item" key={index}>
        <h4>{label(value(block.type))}</h4><small>{text(block.id)} · {text(block.estimated_minutes)} min · {strings(block.difficulty).join(', ')}</small><Copy>{block.content}</Copy>
      </article>)}</Disclosure>
      <Disclosure title="Visual aids">{items(concept.visual_aids).map((aid, index) => <article className="content-item" key={index}>
        <h4>{text(aid.title)}</h4><pre className="diagram">{value(aid.content)}</pre><Copy>{aid.teaching_prompt}</Copy>
      </article>)}</Disclosure>
      <Disclosure title="Worked examples">{examples.map((entry, index) => <Question key={index} entry={entry}/>)}</Disclosure>
      <Disclosure title="Common misconceptions">{items(concept.misconceptions).map((misconception, index) => <article className="content-item" key={index}>
        <h4>{text(misconception.mistake)}</h4><Notes fields={[['Diagnostic prompt', misconception.diagnostic_prompt], ['Correction', misconception.correction]]}/>
      </article>)}</Disclosure>
      <Disclosure title="Question families and variations">{families.map((family, index) =>
        <Disclosure key={index} title={`${text(family.id)} · ${text(family.skill)}`}>{items(family.variants).map((variant, variantIndex) =>
          <Question key={variantIndex} entry={{concept, family, variant}}/>)}</Disclosure>)}</Disclosure>
      <Disclosure title="Assessment rubric">
        <Copy>{frameworks?.proficiency_evidence_rule}</Copy>
        <Notes fields={Object.entries(frameworks?.assessment_status ?? {}).map(([name, description]) => [label(name), description])}/>
        <p>Each question’s scoring rule appears with its solution.</p>
      </Disclosure>
    </div>
  </Disclosure>
}

export function Structured({repo}) {
  return <section className="panel"><h2>Concepts and teaching materials</h2>
    {!!repo.prerequisites.length && <Disclosure title="Chapter prerequisites and diagnostics">{repo.prerequisites.map((entry, index) =>
      <Diagnostic entry={entry} chapter key={index}/>)}</Disclosure>}
    {repo.concepts.map((concept, index) => <ConceptCard key={index} concept={concept} repo={repo}/>)}
    {!repo.concepts.length && <p>No concepts found. Check repository validation for details.</p>}
  </section>
}

const filters = [
  ['concept', 'Concept', ({concept}) => [value(concept.id)], (id, repo) => value(repo.concepts.find(entry => entry.id === id)?.title) || id],
  ['difficulty', 'Difficulty', ({family}) => [value(family.difficulty)], id => id],
  ['type', 'Question type', ({family}) => [value(family.question_type)], label],
  ['goal', 'Learning goal', ({family}) => strings(family.learning_goals), label],
  ['scope', 'Curriculum scope', ({family}) => [value(family.scope)], label],
]

export function QuestionBank({repo}) {
  const [selected, setSelected] = useState({})
  const [page, setPage] = useState(1)
  const matching = repo.questions.filter(entry => filters.every(([key, , get]) => !selected[key] || get(entry).includes(selected[key])))
  const perPage = 15
  const pageCount = Math.max(1, Math.ceil(matching.length / perPage))
  const current = Math.min(page, pageCount)
  return <section className="panel"><h2>Question bank</h2>
    <div className="filters">{filters.map(([key, name, get, format]) => {
      const options = [...new Set(repo.questions.flatMap(get).filter(Boolean))].sort()
      return <label key={key}>{name}<select value={selected[key] ?? ''} onChange={event => {setSelected(previous => ({...previous, [key]: event.target.value})); setPage(1)}}>
        <option value="">All</option>{options.map(option => <option key={option} value={option}>{format(option, repo)}</option>)}
      </select></label>
    })}</div>
    <div className="results-bar"><p role="status">{matching.length} of {repo.questions.length} variants</p>
      <button className="secondary" onClick={() => {setSelected({}); setPage(1)}}>Clear filters</button></div>
    {matching.slice((current - 1) * perPage, current * perPage).map((entry, index) =>
      <Question key={`${current}-${index}-${value(entry.variant.id)}-${JSON.stringify(selected)}`} entry={entry} related/>)}
    {pageCount > 1 && <nav className="pagination" aria-label="Question pages">
      <button className="secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
      <span>Page {current} of {pageCount}</span>
      <button className="secondary" disabled={current === pageCount} onClick={() => setPage(current + 1)}>Next</button>
    </nav>}
  </section>
}

export function Validation({files, issues}) {
  const ready = files.md?.source && files.json?.data
  return <section className="panel"><h2>Repository validation</h2>
    <ul className="validation-list">{['md', 'json'].map(type => {
      const issue = files[type]?.error || (!files[type] && 'File missing')
      const Icon = issue ? TriangleAlert : CircleCheck
      return <li key={type}><Icon size={18}/><div><strong>{files[type]?.name || '.' + type}</strong><p>{issue || 'File parsed'}</p></div></li>
    })}</ul>
    {issues.length > 0 && <><h3>{issues.length} issues found</h3><ul className="issues">{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul></>}
    {ready && !issues.length && <p className="success" role="status">Structure, content counts, references and chapter metadata passed validation.</p>}
  </section>
}
