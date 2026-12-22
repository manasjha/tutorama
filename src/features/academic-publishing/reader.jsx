'use client'

import {useState} from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import {unified} from 'unified'
import remarkParse from 'remark-parse'
import GithubSlugger from 'github-slugger'
import {Search} from 'lucide-react'

function nodeText(node) {
  return node.type === 'text' ? node.value : (node.children ?? []).map(nodeText).join('')
}

function readHeadings(source) {
  const slugger = new GithubSlugger()
  const tree = unified().use(remarkParse).use(remarkGfm).use(remarkMath).parse(source)
  return tree.children.filter(node => node.type === 'heading').map(node => {
    const label = nodeText(node)
    return {label, id: 'document-' + slugger.slug(label), depth: node.depth, line: node.position.start.line}
  })
}

export function RichText({children, headings = []}) {
  const headingIds = new Map(headings.map(({line, id}) => [line, id]))
  const components = Object.fromEntries([1, 2, 3, 4, 5, 6].map(level => {
    const Tag = 'h' + level
    return [Tag, ({node, children}) => <Tag id={headingIds.get(node.position?.start.line)}>{children}</Tag>]
  }))
  return <div className="prose"><Markdown skipHtml disallowedElements={['img']}
    remarkPlugins={[remarkGfm, remarkMath]}
    rehypePlugins={[[rehypeKatex, {trust: false, maxExpand: 100, maxSize: 20}]]}
    components={components}>{children}</Markdown></div>
}

export default function Reader({source}) {
  const [query, setQuery] = useState('')
  const outline = readHeadings(source)
  const matches = query.trim() ? source.split('\n').flatMap((line, index) =>
    line.toLowerCase().includes(query.trim().toLowerCase()) ? [{line, index}] : []) : []
  return <div className="reader">
    <article className="panel"><RichText headings={outline}>{source}</RichText></article>
    <aside className="panel reader-tools">
      <label className="search"><Search size={16}/><input type="search" placeholder="Search document" value={query} onChange={event => setQuery(event.target.value)}/></label>
      {query.trim() ? <><h3>{matches.length} matching lines</h3><ul>{matches.slice(0, 100).map(({line, index}) =>
        <li key={index}>{line}</li>)}</ul></> : <><h3>On this page</h3>
        <Outline headings={outline}/></>}
    </aside>
  </div>
}

function Outline({headings}) {
  return <nav aria-label="Table of contents">{headings.map(({label, id, depth}) =>
    <a key={id} href={'#' + id} style={{paddingLeft: Math.min(depth - 1, 3) * 10}}>{label}</a>)}</nav>
}
