// Optional offline build step. The panel never writes to its installation folder.
const fs = require('node:fs');
const path = require('node:path');
const { mesh, types, finishes } = require('../Scattered 3D Objects/Scattered 3D Objects.jsx');
const directory = path.join(__dirname, '..', 'Scattered 3D Objects', 'S3D Models');

function glb(type, finish) {
    const positions = [], normals = [];
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const {points, normal} of mesh(type, true)) {
        // Triangulate each convex face. Flip both Y and Z to preserve winding.
        for (let i = 2; i < points.length; i++) {
            for (const p of [points[0], points[i-1], points[i]]) {
                const pos = [p[0]/100, -p[1]/100, -p[2]/100].map(Math.fround);
                positions.push(...pos);
                let n = normal;
                if (type === 1) n = p;
                if (type === 4) {
                    const factor = 1 - 53 / Math.hypot(p[0],p[1]);
                    n = [p[0]*factor, p[1]*factor, p[2]];
                }
                const len = Math.hypot(...n);
                normals.push(n[0]/len, -n[1]/len, -n[2]/len);
                for (let j = 0; j < 3; j++) {
                    min[j] = Math.min(min[j],pos[j]);
                    max[j] = Math.max(max[j],pos[j]);
                }
            }
        }
    }
    const count = positions.length/3, size = positions.length*4;
    const data = Buffer.alloc(size*2);
    positions.forEach((v,i) => data.writeFloatLE(v,i*4));
    normals.forEach((v,i) => data.writeFloatLE(v,size+i*4));
    const doc = {
        asset: {version:'2.0', generator:'Scattered 3D Objects'},
        scene:0, scenes:[{nodes:[0]}], nodes:[{name:types[type],mesh:0}],
        meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},material:0}]}],
        materials:[{name:finishes[finish],pbrMetallicRoughness:{
            baseColorFactor:[0.86,0.86,0.86,1],metallicFactor:[0,0.06,1][finish],
            roughnessFactor:[0.93,0.23,0.29][finish]
        }}],
        buffers:[{byteLength:data.length}],
        bufferViews:[0,1].map(i=>({buffer:0,byteOffset:i*size,byteLength:size,target:34962})),
        accessors:[{bufferView:0,componentType:5126,type:'VEC3',count,min,max},
                   {bufferView:1,componentType:5126,type:'VEC3',count}]
    };
    const json = JSON.stringify(doc);
    const padded = Buffer.from(json.padEnd(Math.ceil(json.length/4)*4));
    const header = Buffer.alloc(20), bin = Buffer.alloc(8);
    header.write('glTF');
    header.writeUInt32LE(2,4);
    header.writeUInt32LE(28+padded.length+data.length,8);
    header.writeUInt32LE(padded.length,12);
    header.write('JSON',16);
    bin.writeUInt32LE(data.length);
    bin.write('BIN\0',4);
    return Buffer.concat([header,padded,bin,data]);
}

if (require.main === module) {
    fs.mkdirSync(directory,{recursive:true});
    types.slice(0,-1).forEach((name,i) => finishes.forEach((finish,j) => {
        fs.writeFileSync(path.join(directory,name+'-'+finish+'.glb'),glb(i,j));
    }));
}
module.exports = {glb,directory};
