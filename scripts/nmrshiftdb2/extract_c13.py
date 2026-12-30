"""
v1.5.0: extraction of MEASURED 13C spectra from the nmrshiftdb2 SD file (nmrshiftdb2withsignals.sd).

Contains information from nmrshiftdb2 (www.nmrshiftdb.org), which is made available here under the nmrshiftdb2 Database License.
License: https://nmrshiftdb.nmr.uni-koeln.de/nmrshiftdbhtml/nmrshiftdb2datalicense.txt (full text: tests/fixtures/v140/nmrshiftdb2/nmrshiftdb2datalicense.txt).

Together with build_c13_table (tests/tools/buildC13Table.test.ts) this script is the "method of making the alterations" (license, section 4.7 b) for src/engines/scientificEngines/c13Table.ts. The SD file is NOT in the repository.

Usage (needs RDKit for Python):
    python scripts/nmrshiftdb2/extract_c13.py <path to nmrshiftdb2withsignals.sd> <output directory>
Output: c13_records.jsonl, one line per molecule: {"s": stereo-free canonical SMILES, "g": Murcko scaffold, "c": [[atom index in that SMILES, shift], ...]} and c13_stats.json (counts only).

Rules: computed spectra, spectra without a solvent entry and "nmrshiftdb2 auto assignment" are dropped exactly as in extract_h1.py; spectra in water are dropped (other zero point); signals must sit on a carbon and lie in -20..240 ppm; elements outside
H B C N O F Si P S Cl Br I, charged molecules other than nitro-type zwitterions, isotopes, radicals, more than 60 heavy atoms and multi-component records are dropped. Several values for one atom (several spectra of one molecule,
or several signals) become their median; an atom whose values lie more than 5 ppm apart is
dropped unless two thirds of at least three values agree within 2.5 ppm.
"""
import json
import os
import re
import statistics
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract_h1 import AUTO_ASSIGNMENT, COMPUTED_FIELDS, heavy_molblock, per_spectrum, records, split_record  # noqa: E402
from rdkit import Chem, RDLogger  # noqa: E402
from rdkit.Chem.Scaffolds import MurckoScaffold  # noqa: E402

RDLogger.DisableLog('rdApp.*')
OK = {5, 6, 7, 8, 9, 14, 15, 16, 17, 35, 53}


def main():
    sd, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    st, values, scaffold = Counter(), defaultdict(lambda: defaultdict(list)), {}
    for lines in records(sd):
        if not any(l.startswith('M  END') for l in lines):
            continue
        mol, fields = split_record(lines)
        specs = {int(m.group(1)): v for k, v in fields.items() for m in [re.match(r'^Spectrum 13C (\d+)$', k)] if m}
        if not specs:
            continue
        meta = {k: per_spectrum(fields.get(k, '')) for k in ['Solvent', 'Assignment Method'] + COMPUTED_FIELDS}
        keep = {}
        for n, raw in specs.items():
            st['13C spectra'] += 1
            if any(n in meta[f] for f in COMPUTED_FIELDS):
                st['excluded: computed'] += 1
            elif not meta['Solvent'].get(n):
                st['excluded: no solvent entry'] += 1
            elif meta['Assignment Method'].get(n, '') == AUTO_ASSIGNMENT:
                st['excluded: auto assignment'] += 1
            elif re.search(r'D2O|H2O|water|deuteriumoxide', meta['Solvent'][n], re.I):
                st['excluded: water (its zero point, DSS or TSP, lies 2-3 ppm off TMS)'] += 1
            else:
                keep[n] = raw
                st['kept as measured'] += 1
        if not keep:
            continue
        try:
            hb, newidx, _, _ = heavy_molblock(mol)
            m = Chem.MolFromMolBlock(hb)
        except Exception:
            m = None
        if m is None:
            st['spectra dropped: structure not readable'] += len(keep)
            continue
        if m.GetNumHeavyAtoms() > 60 or len(Chem.GetMolFrags(m)) > 1 or Chem.GetFormalCharge(m) != 0 or any(a.GetAtomicNum() not in OK or a.GetIsotope() or a.GetNumRadicalElectrons() for a in m.GetAtoms()):
            st['spectra dropped: outside the scope'] += len(keep)
            continue
        Chem.RemoveStereochemistry(m)
        smi = Chem.MolToSmiles(m)
        order = list(m.GetPropsAsDict(True, True)['_smilesAtomOutputOrder'])
        pos = {a: i for i, a in enumerate(order)}
        for raw in keep.values():
            for item in raw.split('|'):
                p = item.strip().split(';')
                if len(p) < 2:
                    continue
                try:
                    v, a = float(p[0]), int(p[-1])
                except ValueError:
                    st['signals unreadable'] += 1
                    continue
                h = newidx[a] if 0 <= a < len(newidx) else None
                if h is None or m.GetAtomWithIdx(h).GetAtomicNum() != 6 or not -20 <= v <= 240:
                    st['signals dropped: not on a carbon or out of range'] += 1
                    continue
                values[smi][pos[h]].append(v)
        if smi not in scaffold:
            try:
                scaffold[smi] = MurckoScaffold.MurckoScaffoldSmiles(smi) or '-'
            except Exception:
                scaffold[smi] = '-'
    with open(os.path.join(outdir, 'c13_records.jsonl'), 'w', encoding='utf-8') as out:
        for smi in sorted(values):
            c = []
            for a, v in sorted(values[smi].items()):
                if max(v) - min(v) > 5:
                    mid = statistics.median(v)
                    agree = [x for x in v if abs(x - mid) <= 2.5]
                    if len(v) < 3 or 3 * len(agree) < 2 * len(v):
                        st['atoms dropped: values more than 5 ppm apart'] += 1
                        continue
                    v = agree
                c.append([a, round(statistics.median(v), 2)])
            if c:
                st['molecules'] += 1
                st['carbon atoms with a value'] += len(c)
                out.write(json.dumps({'s': smi, 'g': scaffold[smi], 'c': c}) + '\n')
    with open(os.path.join(outdir, 'c13_stats.json'), 'w', encoding='utf-8') as f:
        json.dump({'notice': 'Contains information from nmrshiftdb2 (www.nmrshiftdb.org), which is made available here under the nmrshiftdb2 Database License.', 'counts': dict(st)}, f, indent=1)
    print(dict(st))


if __name__ == '__main__':
    main()
