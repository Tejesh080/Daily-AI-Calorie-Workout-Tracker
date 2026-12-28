import{readFileSync,writeFileSync}from'fs';import{stripTypeScriptTypes}from'module';
const src=stripTypeScriptTypes(readFileSync(process.argv[2]+'/src/body.worker.ts','utf8'));writeFileSync('w.mjs',src);const{readBody}=await import('./w.mjs');
for(const n of['light','fine']){const b=readBody(new Uint8Array(readFileSync(`${process.argv[2]}/src/objects/body-${n}.bin`)));writeFileSync(n+'.pts',new Uint8Array(b.points));writeFileSync(n+'.tri',new Uint8Array(b.faces))}
