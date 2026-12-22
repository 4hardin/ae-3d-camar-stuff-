// Small in-memory stand-ins for the project mutations used in build().
// Deliberately no UI, disk imports, renders or Adobe application calls.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const api = require('../Scattered 3D Objects/Scattered 3D Objects.jsx');
let parse = s => new Function(s);
if (process.execArgv.includes('--expose-internals')) {
    const acorn = require('internal/deps/acorn/acorn/dist/acorn');
    parse = s=>acorn.parse(s,{ecmaVersion:3});
}
let items = [], uid = 0, undo = 0, imports = 0, approve = true, failAt = '', hasOpacity = true;
let checks = 0;
const seen = new Set();
class Property {
    constructor(name) {
        this.name=name; this.children=[]; this.canSetExpression=name!=='ADBE Opacity' || hasOpacity;
        this.isSeparationLeader=this.dimensionsSeparated=name==='ADBE Position';
    }
    property(name) {
        return this.children.find(c=>c.name===name) || this.addProperty(name);
    }
    canAddProperty() { return true; }
    addProperty(name) {
        const child=new Property(name);
        child.owner=this.owner;
        child.parentGroup=this;
        child.matchName=name;
        this.children.push(child);
        return child;
    }
    setValue(v) {
        if (this.owner?.lightType===LightType.PARALLEL && this.name==='ADBE Orientation') {
            throw Error('Parallel light orientation is hidden in AE 26.2.1');
        }
        if (this.parentGroup?.matchName==='ADBE Layer Control' &&
            this.owner.containingComp.stack[v-1] instanceof CameraLayer) {
            throw Error('Cannot set LAYER_INDEX to '+v+'. The layer is not an AVLayer.');
        }
        assert.notEqual(v,undefined);
        this.value=v;
    }
    setValuesAtTimes(t,v) { assert.equal(t.length,v.length);this.numKeys=t.length; }
    setInterpolationTypeAtKey() {}
    setTemporalAutoBezierAtKey() {}
    setSpatialAutoBezierAtKey() {}
    set expression(expr) {
        assert.ok(!this.dimensionsSeparated && this.canSetExpression);
        if (failAt === this.name) throw Error('Simulated failure: '+this.name);
        const key=expr.replace(/var slot=\d+/, 'var slot=1').replace(/===123\?[\d.,[\]]+:/g,'===123?0:');
        if (!seen.has(key)) {parse(expr);seen.add(key);}
        this.code=expr;
        this.expressionEnabled=true; checks++;
    }
}
class Layer extends Property {
    constructor(comp,name,source) {
        super(name);
        this.owner=this;
        this.source=source;
        this.containingComp=comp;
        comp.stack.unshift(this);
    }
    get index(){return this.containingComp.stack.indexOf(this)+1;}
    remove() {this.containingComp.stack.splice(this.index-1,1);}
    setParentWithJump(parent) {this.parent=parent;}
    duplicate() {
        const copy=new this.constructor(this.containingComp,this.name,this.source);
        copy.parent=this.parent;
        return copy;
    }
}
class CameraLayer extends Layer {}
class ThreeDModelLayer extends Layer {
    sourceRectAtTime() {return {width:600,height:480};}
}
class ProjectItem {
    constructor(name) {this.name=name;this.id=++uid;items.push(this);}
    get numItems() {return items.filter(i=>i.parentFolder===this).length;}
    remove() {assert.equal(this.numItems,0);items.splice(items.indexOf(this),1);}
}
class FootageItem extends ProjectItem {}
class CompItem extends ProjectItem {
    constructor(name,width=1920,height=1080,pixelAspect=1,duration=12,frameRate=30) {
        super(name);
        Object.assign(this,{width,height,pixelAspect,duration,frameRate,frameDuration:1/frameRate});
        this.stack=[];
        this.renderers=['ADBE Advanced 3d','ADBE Calder'];
        this.renderer='ADBE Ernst';
        this.layers={
            add:source=>source instanceof FootageItem ? new ThreeDModelLayer(this,'model',source) : new Layer(this,'comp',source),
            addShape:()=>new Layer(this,'shape'),addCamera:n=>new CameraLayer(this,n),
            addLight:n=>new Layer(this,n),byName:n=>this.stack.find(l=>l.name===n)
        };
    }
    get activeCamera() {return this.stack.find(l=>l instanceof CameraLayer);}
    get selectedLayers() {return this.stack.filter(l=>l.selected);}
    openInViewer() {this.viewed=true;}
}
const project={
    items:{addComp:(...args)=>new CompItem(...args),addFolder:n=>new ProjectItem(n)},
    get numItems() {return items.length;},item:i=>items[i-1],
    importFile:()=>{imports++;return new FootageItem('native');}
};
Object.assign(global,{
    app:{version:'26.3',project,beginUndoGroup(){undo++;},endUndoGroup(){undo--;}},
    CompItem,CameraLayer,ThreeDModelLayer,FootageItem,Shape:class {},
    LightType:{ENVIRONMENT:1,PARALLEL:2,AMBIENT:3},AutoOrientType:{NO_AUTO_ORIENT:0,CAMERA_OR_POINT_OF_INTEREST:1},
    KeyframeInterpolationType:{BEZIER:1},ImportAsType:{FOOTAGE:1},
    ImportOptions:class {canImportAs(){return true;}},confirm:()=>approve
});
const shot = project.activeItem = new CompItem('Shot');
const bg = shot.layers.addShape();
assert.throws(()=>api.build(api.defaults(),false),/camera/);
const chosen=shot.layers.addCamera('Chosen "A" \\ camera');
chosen.selected=true;
const active=shot.layers.addCamera('Active');
const dup=new CompItem('Shot');
assert.throws(()=>api.build(api.defaults(),false),/unique name/);
dup.remove();
const heavy={...api.demoSettings(),Count:2000};
approve=false;
assert.equal(api.build(heavy,false),null);
assert.equal(items.length,1);
approve=true;
const model={...api.defaults(),type:5,file:{exists:true,name:'asset.glb',length:250},Count:10,motion:true};
for(const [p,demo] of [[api.defaults(),false],[api.demoSettings(),true],[model,false]]) {
    const before=shot.stack.slice();
    failAt='ADBE Opacity';
    assert.throws(()=>api.build(p,demo),/Simulated failure/);
    assert.deepEqual(shot.stack,before);
    assert.deepEqual(items,[shot]);
    assert.equal(undo,0);
}
failAt='';
function checkBinding(out,expected) {
    const host=out.containingComp;
    const group=out.property('ADBE Effect Parade').property('Camera index');
    assert.equal(group.matchName,'ADBE Slider Control');
    const code=group.property(1).code;
    const thisComp={layer:n=>host.layers.byName(n)};
    const idx=vm.runInNewContext(code,{thisComp,index:out.index});
    assert.equal(idx,expected.index);
    assert.equal(host.stack[idx-1],expected);
}
const demo=api.build(api.demoSettings(),true).layer;
assert.equal(demo.containingComp.activeCamera.index,2);
checkBinding(demo,demo.containingComp.activeCamera);
assert.equal(demo.containingComp.duration,8);
assert.ok(demo.containingComp.viewed);
assert.equal(demo.source.stack.filter(l=>l.parent).length,76);
const keyLight=demo.source.layers.byName('Key').property('ADBE Transform Group');
assert.deepEqual(keyLight.property('ADBE Anchor Point').value,[0,0,0]);
assert.ok(keyLight.property('ADBE Position').value[2]<0);
const field=api.build(heavy,false).layer;
assert.equal(field.source.stack.filter(l=>l.parent).length,2000);
checkBinding(field,chosen);
shot.layers.addShape();
checkBinding(field,chosen);
assert.equal(field.source.renderer,'ADBE Advanced 3d');
app.version='26.2';
const imported=api.build(model,false);
checkBinding(imported.layer,active);
checkBinding(field,chosen);
assert.ok(imported.notes[0].includes('26.3'));
assert.equal(imported.layer.source.renderer,'ADBE Calder');
assert.equal(imports,2); // one rolled-back build, one completed build
const copies=imported.layer.source.stack.filter(l=>l instanceof ThreeDModelLayer);
assert.equal(copies.length,10);
assert.ok(copies.every(l=>l.source===copies[0].source));
const scaleCode=copies[0].property('ADBE Transform Group').property('ADBE Scale').code;
assert.match(scaleCode,/\*0\.2;/); // 120 world units / 600 model units
app.version='26.3';
hasOpacity=false;
assert.match(api.build(model,false).notes.join(' '),/Fades use scale/);
hasOpacity=true;
shot.layers.addCamera(chosen.name);
chosen.selected=true;
const duplicateCamera=api.build({...api.defaults(),Count:10},false);
assert.match(duplicateCamera.notes.join(' '),/Duplicate camera/);
checkBinding(duplicateCamera.layer,chosen);
shot.layers.addShape();
checkBinding(duplicateCamera.layer,chosen);
console.log('PASS  Camera binding at index 2, selected and active cameras, inserted layers and duplicate names');
assert.equal(shot.renderer,'ADBE Ernst');
assert.equal(shot.stack.at(-1),bg);
assert.equal(undo,0);
console.log('PASS  Mock project, demo, 2,000 slots, model reuse, cancellation and rollback ('+checks+' expression assignments)');
