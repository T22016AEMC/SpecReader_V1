import React from 'react';
import {depictMolecule} from '../engines/scientificEngines/rdkitAdapter';
import type {PolymerCandidate, PolymerResult} from '../engines/polymer/polymerAnalysis';

const TOP = 5;

/** v1.4.9: result of the polymer mode on the 「預測結構」 tab: the five best repeat units as cards, the others as lines. The two * in a picture are the open bonds to the next units. */
export function PolymerResultView({result}: {result: PolymerResult}) {
  const top = result.candidates.slice(0, TOP), rest = result.candidates.slice(TOP);
  return (
    <section className="space-y-2" data-testid="polymer-result">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-100">預測的重複單元（比對了 {result.compared} 種）</h2>
        <p className="text-xs text-slate-400">相容度不是機率。圖中的 * 是接到下一個單元的鍵。共聚物、端基與分子量不在判斷範圍內。</p>
      </div>
      {result.notes.map(n => <p key={n} data-testid="polymer-note" className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-xs text-amber-100">{n}</p>)}
      {result.refusal && <p data-testid="polymer-refusal" className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-300">{result.refusal}</p>}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">{top.map((c, i) => <PolymerCard key={c.smiles} c={c} rank={i + 1} />)}</div>
      {rest.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs font-bold text-slate-300">其餘重複單元（{rest.length} 個）</summary>
          <ul className="mt-1 space-y-1 text-xs text-slate-300">{rest.map((c, i) => <li key={c.smiles}>#{TOP + i + 1} {c.name}｜{c.formula}｜{c.score}/100</li>)}</ul>
        </details>
      )}
    </section>
  );
}

function PolymerCard({c, rank}: {c: PolymerCandidate; rank: number}) {
  const picture = depictMolecule(c.smiles, 300, 170, true);
  return (
    <article data-testid="polymer-card" className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="min-w-0 text-xs font-bold text-slate-100">#{rank} {c.name}</h3>
        <span className="shrink-0 text-sm font-extrabold text-cyan-300">{c.score}/100</span>
      </div>
      <p className="text-xs text-slate-400">{c.family}｜單元 {c.formula}｜¹H {c.h1Score ?? '—'}、IR {c.irScore ?? '—'}</p>
      {picture.svg ? <div className="flex justify-center overflow-hidden rounded-lg bg-white p-1 [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{__html: picture.svg}} /> : null}
      <p className="break-all font-mono text-xs text-slate-300">{c.smiles}</p>
      {c.h1Lines.length > 0 && <details className="text-xs text-slate-300" open={rank === 1}><summary className="cursor-pointer font-semibold">¹H 怎麼對上</summary><ul className="mt-1 list-disc space-y-0.5 pl-4">{c.h1Lines.map(l => <li key={l}>{l}</li>)}</ul></details>}
      {c.conflicts.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-xs text-amber-200">{c.conflicts.map(l => <li key={l}>{l}</li>)}</ul>}
    </article>
  );
}
