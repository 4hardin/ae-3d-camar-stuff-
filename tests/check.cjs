// Code-only tests: no AE, ScriptUI, external processes or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = '../Scattered 3D Objects/Scattered 3D Objects.jsx';
const api = require(file);
const {glb,directory} = require('../tools/models.cjs');
let acorn;
if (process.execArgv.includes('--expose-internals')) {
    acorn = require('internal/deps/acorn/acorn/dist/acorn');
    acorn.parse(fs.readFileSync(require.resolve(file),'utf8'),{ecmaVersion:3});
    console.log('PASS  JSX parses as ECMAScript 3');
}
function close(a,b,eps=1e-7) {
    assert.ok(Number.isFinite(a) && Math.abs(a-b)<eps, a+' != '+b);
}
function vector(a,b) {
    assert.equal(a.length,b.length);
    b.forEach((v,i)=>close(a[i],v));
}
const norm = v => Math.hypot(...v);
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const dot = (a,b) => a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
function rotate([x,y,z],angles) {
    const [a,b,c] = angles.map(v=>v*Math.PI/180);
    const {cos,sin}=Math;
    [x,y]=[x*cos(c)-y*sin(c),x*sin(c)+y*cos(c)];
    [x,z]=[x*cos(b)+z*sin(b),z*cos(b)-x*sin(b)];
    [y,z]=[y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)];
    return [x,y,z];
}
for (const [key,value] of [['Count',9],['Count',2001],['Count','11px'],['Count',10.1],
    ['Seed',''],['Seed',NaN],['Size X',Infinity],['Light %',-1],['Far fade',12],
    ['Max scale %',3],['Parallax %',101],['color','12R34F'],['type',5]]) {
    assert.throws(()=>api.validate({...api.defaults(),[key]:value}));
}
for (const ext of ['GLB','gltf','obj','FBX']) {
    assert.ok(api.validate({...api.defaults(),type:5,file:{exists:true,name:'part.'+ext}}).gpu);
}
assert.throws(()=>api.validate({...api.defaults(),type:5,file:{exists:true,name:'mesh.glb.jsx'}}));
assert.equal(api.validate({...api.defaults(),Count:10,'Lag seconds':'0,4'})['Lag seconds'],0.4);
assert.equal(api.validate({...api.defaults(),Count:'2000'}).Count,2000);
console.log('PASS  Input validation, native model extensions and count bounds');

for (const sphere of [false,true]) {
    for (const seed of [-999999,0,73,999999]) {
        const unique = new Set();
        let meanRadius = 0;
        for (let i=1;i<=2000;i++) {
            const v = api.point(seed,i,sphere);
            vector(v,api.point(seed,i,sphere));
            assert.ok(v.every(x=>Math.abs(x)<=0.5));
            if (sphere) assert.ok(norm(v)<=0.5);
            meanRadius += norm(v)/2000;
            unique.add(v.join(','));
        }
        assert.equal(unique.size,2000);
        if (sphere) close(meanRadius,0.375,0.01);
    }
}
console.log('PASS  16,000 deterministic samples, volumes, uniqueness and radial distribution');

for (let type=0;type<5;type++) {
    const edges = new Map();
    const pointKey = p=>p.map(v=>Math.round(v*1e6)).join(',');
    for (const f of api.mesh(type,false)) {
        const plane = api.plane(f);
        vector(rotate([0,0,-1],plane.angles),f.normal);
        f.points.forEach((p,i)=>{
            const local = rotate([...plane.path[i],0],plane.angles);
            vector(local,sub(p,plane.center));
            const a=pointKey(p), b=pointKey(f.points[(i+1)%f.points.length]);
            const key=[a,b].sort().join('|');
            edges.set(key,(edges.get(key)||[]).concat(a<b?1:-1));
        });
    }
    for(const dirs of edges.values()) assert.deepEqual(dirs.sort(),[-1,1]);
    for(let m=0;m<3;m++) {
        const name = api.types[type]+'-'+api.finishes[m]+'.glb';
        const bytes=fs.readFileSync(path.join(directory,name));
        assert.deepEqual(bytes,glb(type,m));
        const u=i=>bytes.readUInt32LE(i);
        assert.equal(bytes.toString('ascii',0,4),'glTF');
        assert.equal(u(4),2);
        assert.equal(u(8),bytes.length);
        const binStart=28+u(12);
        assert.equal(binStart%4,0);
        assert.equal(u(16),0x4e4f534a);
        assert.equal(u(binStart-4),0x004e4942);
        assert.equal(u(binStart-8),bytes.length-binStart);
        const json=JSON.parse(bytes.toString('utf8',20,binStart-8));
        const {count,min,max}=json.accessors[0];
        assert.equal(count%3,0);
        assert.equal(count*24,json.buffers[0].byteLength);
        assert.equal(json.buffers[0].byteLength,bytes.length-binStart);
        const vec=(i,k)=>[0,4,8].map(x=>bytes.readFloatLE(binStart+json.bufferViews[k].byteOffset+12*i+x));
        for (let i=0;i<count;i+=3) {
            const a=vec(i,0), b=vec(i+1,0), c=vec(i+2,0);
            const face=cross(sub(b,a),sub(c,a));
            for (let j=i;j<i+3;j++) {
                const n=vec(j,1);
                assert.ok(dot(n,face)>0);
                close(norm(n),1);
                vec(j,0).forEach((v,k)=>assert.ok(v>=min[k] && v<=max[k]));
            }
        }
    }
}
console.log('PASS  Closed Classic meshes, plane reconstruction and all 15 binary glTF assets');

// Run the actual expression strings on explicit numerical inputs.
let p=api.validate(api.demoSettings()), time=1, angles=[0,0,0];
const name='Cam "Test"\\d\n\u2028', ref=api.links(name,'Field');
const cam = {toWorld:(v,t)=>[t*120,t*10,0], toWorldVec:v=>rotate(v,angles),
             zoom:{valueAtTime:()=>1100}};
let speed;
const effect=key=>i=>{
    assert.equal(i,1);
    if (key==='Camera index') return {value:2};
    if (key==='Spin deg per sec' && speed) return speed;
    assert.ok(Object.hasOwn(p,key),key);
    return {value:p[key],numKeys:0};
};
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const ctx={
    comp:n=>{assert.equal(n,name);return {layer:k=>{if(k===2)return cam;assert.equal(k,'Field');return {effect};}};},
    effect,clamp,normalize:v=>v.map(x=>x/norm(v)),length:(a,b)=>norm(sub(a,b)),
    ease:(v,lo,hi)=>{const x=clamp((v-lo)/(hi-lo),0,1);return x*x*(3-2*x);},
    thisComp:{frameDuration:1/30,layer:k=>{assert.equal(k,2);return cam;},activeCamera:{fromWorld:v=>v}},
    parent:{toWorld:v=>v,effect:()=>()=>({value:28})}
};
function run(code,more={}) {
    if (acorn) acorn.parse(code,{ecmaVersion:3});
    return vm.runInNewContext(code,{...ctx,time,...more},{timeout:1000});
}
for (const sphere of [false,true]) {
    p.sphere=sphere;
    for (const id of [1,10,76,2000]) {
        const original=api.objectCode(ref,p,id), seed=p.Seed, value=api.point(seed,id,sphere);
        const pos=run(original.position,{value});
        vector(pos,[value[0]*p['Size X'],value[1]*p['Size Y'],value[2]*p['Size Z']+p['Center depth']]);
        p.Seed=-901;
        const updated=api.objectCode(ref,p,id);
        vector(run(original.position,{value}),run(updated.position,{value:api.point(p.Seed,id,sphere)}));
        vector(run(original.scale),run(updated.scale));
        vector(run(original.orientation),run(updated.orientation));
        p.Seed=seed;
        vector(run(original.position,{value}),pos);
    }
}
function opacity(depth,id=1) {
    return run(api.objectCode(ref,p,id).opacity,{transform:{position:{value:[0,0,depth]}}});
}
const fitted=api.objectCode(ref,p,1,124/634.88);
vector(run(fitted.scale),run(api.objectCode(ref,p,1).scale).map(v=>v*124/634.88));
close(opacity(-1),0); close(opacity(180),0); close(opacity(420),50);
close(opacity(1900),100); close(opacity(4560),50); close(opacity(4800),0);
const code=api.objectCode(ref,p,76).opacity;
p.Count=10;
close(run(code,{transform:{position:{value:[0,0,900]}}}),0);
p['Fade width']=0;
close(opacity(181),100);
for (angles of [[0,0,0],[30,40,50],[60,90,-8],[-20,-90,40],[137,96,130]]) {
    const result=run(api.orientationCode(ref,'time'));
    for (const axis of [[1,0,0],[0,1,0],[0,0,1]]) vector(rotate(axis,result),rotate(axis,angles));
}
angles=[0,0,0];
p['Follow %']=0;
vector(run(api.followCode(ref)),[0,0,0]);
p['Parallax %']=0;
vector(run(api.followCode(ref)),[120,10,0]);
p['Parallax %']=100; p['Follow %']=100; p['Lag seconds']=0.2; p['Smoothing seconds']=0.4;
vector(run(api.followCode(ref)),[72,6,0]);
p['Speed threshold']=100; close(run(api.echoCode),3);
p['Speed threshold']=300; close(run(api.echoCode),0);
p['Trail frames']=0; p['Speed threshold']=0; close(run(api.echoCode),0);
close(run(api.phaseCode(ref)),32);
speed={numKeys:2,key:i=>({time:i-1}),valueAtTime:t=>40*Math.min(1,t)};
close(run(api.phaseCode(ref)),20);
time=1.5; close(run(api.phaseCode(ref)),40);
console.log('PASS  Generated expressions, cache and reseed parity, opacity, orientation, lag, speed and spin');
