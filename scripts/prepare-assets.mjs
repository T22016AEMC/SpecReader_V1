import {createRequire} from 'node:module';
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const require=createRequire(import.meta.url);
const rdkitDir=path.dirname(require.resolve('@rdkit/rdkit'));
await mkdir('public/rdkit',{recursive:true});
for(const name of ['RDKit_minimal.js','RDKit_minimal.wasm']) await copyFile(path.join(rdkitDir,name),path.join('public/rdkit',name));
await copyFile('docs/licenses/RDKit.txt','public/rdkit/LICENSE.txt');
const notices=await Promise.all(['RDKit.txt','Telex-Regular-OFL-1.1.txt','RDKit-WASM-components.txt','jcampconverter-9.6.4.txt','SheetJS-0.20.3.txt','Ambit-HNMR-1.2.txt','Tesseract-OCR.txt','Data-Sources.txt'].map(file=>readFile(`docs/licenses/${file}`,'utf8')));
await writeFile('public/THIRD_PARTY_NOTICES.txt',notices.join('\n\n---\n\n'));
// v1.4.4 stop 2: the OCR for image axis labels (tesseract.js) runs entirely from this site: worker, wasm core (LSTM-only builds) and the English "fast" language data are served from /tesseract/ (no CDN at run time).
// The npm packages are only the source of the worker and core files; the language data is the unmodified tessdata_fast file kept in third_party/tessdata_fast/.
const tessPkg=createRequire(import.meta.url).resolve('tesseract.js/package.json');
const tessCoreDir=path.dirname(createRequire(tessPkg).resolve('tesseract.js-core/package.json'));
await mkdir('public/tesseract/lang',{recursive:true});
await copyFile(path.join(path.dirname(tessPkg),'dist','worker.min.js'),'public/tesseract/worker.min.js');
for(const name of ['tesseract-core-relaxedsimd-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','tesseract-core-lstm.wasm.js']) await copyFile(path.join(tessCoreDir,name),path.join('public/tesseract',name));
await copyFile('third_party/tessdata_fast/eng.traineddata','public/tesseract/lang/eng.traineddata');
await copyFile('docs/licenses/Tesseract-OCR.txt','public/tesseract/LICENSE.txt');
