// Scattered 3D Objects | After Effects 26.x | dockable ScriptUI panel
// This file is the complete runtime. Only the optional Advanced presets need disk assets.
(function (host) {
    var TITLE = "Scattered 3D Objects", CLASSIC = "ADBE Advanced 3d", ADVANCED = "ADBE Calder";
    var TYPES = ["Shard", "Sphere", "Cube", "Pyramid", "Ring", "Custom model"];
    var FINISHES = ["Matte", "Glossy", "Metallic"];
    var MAX = 2000, WARN = 250, MODEL = 5;
    var scriptFolder = typeof $ !== "undefined" ? File($.fileName).parent : null;

    // Tab, control name, default, lower bound, upper bound, integer.
    // These names also identify the animation controls on the output layer.
    var settings = [
        [0, "Count", 64, 10, MAX, true],
        [0, "Seed", 73, -999999, 999999, true],
        [0, "Size X", 3000, 0, 1000000],
        [0, "Size Y", 1800, 0, 1000000],
        [0, "Size Z", 3600, 0, 1000000],
        [0, "Center depth", 2300, -1000000, 1000000],
        [0, "Min scale %", 32, 0, 10000],
        [0, "Max scale %", 112, 0.01, 10000],
        [1, "Spin deg per sec", 24, -3600, 3600],
        [1, "Spin randomness %", 75, 0, 100],
        [1, "Parallax %", 100, 0, 100],
        [1, "Follow %", 12, 0, 100],
        [1, "Lag seconds", 0.45, 0, 30],
        [1, "Smoothing seconds", 0.25, 0, 10],
        [1, "Trail frames", 0, 0, 24, true],
        [1, "Speed threshold", 420, 0, 1000000],
        [2, "Light %", 100, 0, 500],
        [2, "Near fade", 180, 0, 1000000],
        [2, "Far fade", 4800, 0.01, 1000000],
        [2, "Fade width", 480, 0, 1000000],
        [2, "Focus distance", 1900, 1, 1000000],
        [2, "Blur %", 75, 0, 1000]
    ];

    function defaults() {
        var p = {type: 0, sphere: false, gpu: false, finish: 1, color: "68D8FF",
                 file: null, motion: false, tint: 0}, i;
        for (i = 0; i < settings.length; i++) p[settings[i][1]] = settings[i][2];
        return p;
    }

    function requireThat(ok, message) {
        if (!ok) throw new Error(message);
    }

    function validate(p) {
        var i, s, n, str;
        for (i = 0; i < settings.length; i++) {
            s = settings[i];
            str = String(p[s[1]]).replace(/^\s+|\s+$/g, "").replace(",", ".");
            n = Number(str);
            requireThat(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(str) && isFinite(n) &&
                n >= s[3] && n <= s[4] && (!s[5] || Math.floor(n) === n),
                s[1] + " must be " + (s[5] ? "a whole number " : "") + "between " + s[3] + " and " + s[4] + ".");
            p[s[1]] = n;
        }
        requireThat(p["Min scale %"] <= p["Max scale %"], "Min scale must be at or below Max scale.");
        requireThat(p["Near fade"] < p["Far fade"], "Far fade must be beyond Near fade.");
        requireThat(TYPES[p.type] && FINISHES[p.finish], "Choose an object and material.");
        requireThat(/^#?[0-9a-f]{6}$/i.test(p.color), "Enter a six-digit hex color, such as 68D8FF.");
        if (p.type === MODEL) {
            p.gpu = true;
            requireThat(p.file && p.file.exists && /\.(glb|gltf|obj|fbx)$/i.test(p.file.name),
                "Choose an existing GLB, glTF, OBJ or FBX model.");
        }
        return p;
    }

    function rgba(hex) {
        var n = parseInt(hex.replace("#", ""), 16);
        return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
    }

    // Put arbitrary comp names only inside escaped string literals in expressions.
    function quote(s) {
        return '"' + s.replace(/["\\\x00-\x1f\u2028\u2029]/g, function (c) {
            return "\\u" + ("0000" + c.charCodeAt(0).toString(16)).slice(-4);
        }) + '"';
    }

    function minus(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
    function dot3(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
    function cross3(a, b) {
        return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    }
    function unit(v) {
        var d = Math.sqrt(dot3(v, v));
        requireThat(d > 1e-8, "Degenerate mesh face.");
        return [v[0]/d, v[1]/d, v[2]/d];
    }

    // Both Classic's planes and the optional GLBs use the same closed meshes.
    function mesh(type, detailed) {
        var faces = [], i, j, k, a, b, c, d, t, ring, top, bottom, side;
        var tau = Math.PI * 2, slices = detailed ? 36 : (type === 4 ? 16 : 10);
        var bands = detailed ? 16 : (type === 4 ? 5 : 6);
        function face(points, inside) {
            var normal = unit(cross3(minus(points[1], points[0]), minus(points[2], points[0])));
            if (dot3(normal, minus(points[0], inside || [0,0,0])) < 0) {
                points.reverse();
                normal = minus([0,0,0], normal);
            }
            faces.push({points: points, normal: normal});
        }
        function surface(u, v) {
            var angle = tau*u/slices, phi = type === 4 ? tau*v/bands : Math.PI*(v/bands-0.5);
            var r = type === 4 ? 53+13*Math.cos(phi) : 62*Math.cos(phi);
            return [r*Math.cos(angle), r*Math.sin(angle), (type === 4 ? 13 : 62)*Math.sin(phi)];
        }
        if (type === 1 || type === 4) {
            for (i = 0; i < slices; i++) {
                t = tau*(i+0.5)/slices;
                for (j = 0; j < bands; j++) {
                    a = surface(i,j); b = surface(i+1,j);
                    c = surface(i+1,j+1); d = surface(i,j+1);
                    if (type === 4) face([a,b,c,d], [53*Math.cos(t),53*Math.sin(t),0]);
                    else if (j === 0) face([a,c,d]);
                    else if (j === bands-1) face([a,b,c]);
                    else face([a,b,c,d]);
                }
            }
        } else if (type === 2) {
            for (i = 0; i < 3; i++) {
                for (j = -1; j <= 1; j += 2) {
                    side = [];
                    for (k = 0; k < 4; k++) {
                        a = [0,0,0]; a[i] = j*49;
                        a[(i+1)%3] = k < 2 ? -49 : 49;
                        a[(i+2)%3] = k === 0 || k === 3 ? -49 : 49;
                        side.push(a);
                    }
                    face(side);
                }
            }
        } else {
            requireThat(type === 0 || type === 3, "Unknown mesh.");
            ring = type === 0 ? [[-21,0,-8],[4,-6,-23],[26,0,4],[1,8,18]] :
                [[-56,46,-56],[56,46,-56],[56,46,56],[-56,46,56]];
            top = type === 0 ? [15,-96,6] : [0,-68,0];
            bottom = [-9,71,-3];
            for (i = 0; i < 4; i++) {
                a = ring[i]; b = ring[(i+1)%4];
                face([a,b,top]);
                if (type === 0) face([b,a,bottom]);
            }
            if (type === 3) face(ring);
        }
        return faces;
    }

    // Flatten one polygon in its own local XY plane. AE's visible front is -Z.
    function plane(f) {
        var n = minus([0,0,0], f.normal), x = Math.atan2(-n[1],n[2]);
        var y = Math.asin(Math.max(-1, Math.min(1,n[0])));
        var right = [Math.cos(y),Math.sin(x)*Math.sin(y),-Math.cos(x)*Math.sin(y)];
        var down = [0,Math.cos(x),Math.sin(x)], center = [0,0,0], path = [], i, j, v;
        for (i = 0; i < f.points.length; i++) {
            for (j = 0; j < 3; j++) center[j] += f.points[i][j]/f.points.length;
        }
        for (i = 0; i < f.points.length; i++) {
            v = minus(f.points[i],center);
            path.push([dot3(v,right),dot3(v,down)]);
        }
        return {center: center, angles: [x*180/Math.PI,y*180/Math.PI,0], path: path};
    }

    // Slot numbers stay stable when users reorder layers or animate Count. Mixing
    // uses only exact integer operations available in both AE JavaScript engines.
    function sample(seed, id, stream) {
        var x = (seed+1000000)*2048 + id + stream*2654435761, i;
        for (i = 0; i < 3; i++) x = (((x >>> 16) ^ x)*40503) >>> 0;
        return ((x ^ (x >>> 16)) >>> 0)/4294967296;
    }
    function point(seed, id, sphere) {
        var u = sample(seed,id,0), v = sample(seed,id,1), w = sample(seed,id,2);
        if (!sphere) return [u-0.5,v-0.5,w-0.5];
        var h = 2*v-1, r = 0.5*Math.pow(w,1/3), s = r*Math.sqrt(1-h*h);
        return [s*Math.cos(2*Math.PI*u),s*Math.sin(2*Math.PI*u),r*h];
    }
    function list(a) { return "[" + a.join(",") + "]"; }

    // Expressions are self-contained. No installed scripts are needed at render time.
    function links(compName, layerName) {
        return "var shot=comp(" + quote(compName) + "), ctl=shot.layer(" + quote(layerName) + ");\n" +
               "function get(n){return ctl.effect(n)(1).value;}\n";
    }
    var cameraLink = "var cam=shot.layer(Math.round(get('Camera index')));\n";
    var randomCode =
        "function rnd(k){var x=(seed+1000000)*2048+slot+k*2654435761;\n" +
        "for(var i=0;i<3;i++) x=(((x>>>16)^x)*40503)>>>0;\n" +
        "return ((x^(x>>>16))>>>0)/4294967296;}\n";

    function objectCode(ref, p, id, modelScale) {
        var head = ref + "var slot=" + id + ", seed=Math.round(clamp(get('Seed'),-999999,999999));\n" + randomCode;
        var fresh = p.sphere ?
            "var h=2*rnd(1)-1, r=0.5*Math.pow(rnd(2),1/3), s=r*Math.sqrt(1-h*h), a=2*Math.PI*rnd(0);\n" +
            "q=[s*Math.cos(a),s*Math.sin(a),r*h];" :
            "q=[rnd(0)-0.5,rnd(1)-0.5,rnd(2)-0.5];";
        // Position's base value stores the normalized point. The hot path only
        // multiplies by the animated extents, even while the camera is moving.
        var pos = head + "var q=value;\nif(seed!==" + p.Seed + "){" + fresh + "}\n" +
            "[q[0]*Math.max(0,get('Size X')),q[1]*Math.max(0,get('Size Y'))," +
            "get('Center depth')+q[2]*Math.max(0,get('Size Z'))];";
        var scale = head + "var lo=Math.max(0,get('Min scale %')), hi=Math.max(lo,get('Max scale %'));\n" +
            "var f=seed===" + p.Seed + "?" + sample(p.Seed,id,3) + ":rnd(3);\n" +
            "var sz=(lo+(hi-lo)*f)*" + (modelScale || 1) + "; [sz,sz,sz];";
        var spin = head + "var q=seed===" + p.Seed + "?" +
            list([sample(p.Seed,id,4),sample(p.Seed,id,5),sample(p.Seed,id,6),sample(p.Seed,id,7)]) +
            ":[rnd(4),rnd(5),rnd(6),rnd(7)];\n" +
            "var amt=clamp(get('Spin randomness %'),0,100)/100;\n" +
            "var rot=parent.effect('Spin phase')(1).value*(1+amt*(2*q[3]-1));\n" +
            "[amt*360*q[0]+rot*0.48,amt*360*q[1]+rot*0.8,amt*360*q[2]+rot*0.36];";
        var opacity = ref + "var alpha=0;\nif(" + id + "<=clamp(Math.round(get('Count')),10," + p.Count + ")){\n" +
            "var depth=thisComp.activeCamera.fromWorld(parent.toWorld(transform.position.value))[2];\n" +
            "var nearZ=Math.max(0,get('Near fade')), farZ=get('Far fade');\n" +
            "var widthZ=Math.min(Math.max(0,get('Fade width')),(farZ-nearZ)/2);\n" +
            "if(depth>nearZ && depth<farZ) alpha=widthZ>0?100*ease(Math.min(depth-nearZ,farZ-depth),0,widthZ,0,1):100;\n" +
            "}\nalpha;";
        return {position: pos, scale: scale, orientation: spin, opacity: opacity};
    }

    // Recover AE's XYZ orientation from the camera basis, including parent
    // transforms, point of interest and roll. Keep the pole case finite.
    function orientationCode(ref, t) {
        return ref + cameraLink + "var t=" + t + ";\n" +
            "var right=normalize(cam.toWorldVec([1,0,0],t)), down=normalize(cam.toWorldVec([0,1,0],t));\n" +
            "var front=normalize(cam.toWorldVec([0,0,1],t)), xy=Math.sqrt(front[1]*front[1]+front[2]*front[2]);\n" +
            "var pitch=xy>1e-6?Math.atan2(-front[1],front[2]):Math.atan2(right[1],down[1])*(front[0]<0?-1:1);\n" +
            "var yaw=Math.atan2(front[0],xy), roll=xy>1e-6?Math.atan2(-down[0],right[0]):0;\n" +
            "[pitch*180/Math.PI,yaw*180/Math.PI,roll*180/Math.PI];";
    }

    // One shared transform samples the camera, regardless of population size.
    function followCode(ref) {
        return ref + cameraLink +
            "function eye(t){return cam.toWorld([0,0,0],Math.max(0,t));}\n" +
            "var start=eye(0), now=eye(time), f=clamp(get('Follow %'),0,100)/100, p=clamp(get('Parallax %'),0,100)/100;\n" +
            "var lag=clamp(get('Lag seconds'),0,30), win=clamp(get('Smoothing seconds'),0,10);\n" +
            "var count=win>0?5:1, mean=[0,0,0], i, j, v;\n" +
            "if(f*p>0) for(i=0;i<count;i++){\n" +
            "v=eye(time-lag-win*i/4); for(j=0;j<3;j++) mean[j]+=v[j]/count;\n}\n" +
            "var outPos=[]; for(j=0;j<3;j++) outPos[j]=(1-p)*now[j]+p*((1-f)*start[j]+f*mean[j]);\noutPos;";
    }

    // Integrate speed once per field. Midpoints also handle Hold keys without
    // the discontinuities of multiplying an animated speed by absolute time.
    function phaseCode(ref) {
        return ref + "var speed=ctl.effect('Spin deg per sec')(1), phase=0, a=0, b, i, j, dt;\n" +
            "if(speed.numKeys<2){phase=time*speed.value;}else{\n" +
            "for(i=1;i<=speed.numKeys+1 && a<time;i++){\n" +
            "b=i>speed.numKeys?time:Math.min(time,speed.key(i).time);\n" +
            "if(b>a){dt=(b-a)/8; for(j=0;j<8;j++) phase+=speed.valueAtTime(a+(j+0.5)*dt)*dt; a=b;}\n" +
            "}}\nphase;";
    }

    // Camera speed includes pans and rotations measured at the focus plane.
    var echoCode =
        "var n=clamp(Math.round(effect('Trail frames')(1).value),0,24), echoes=0;\n" +
        "if(n>0 && time>0){var cam=thisComp.layer(Math.round(effect('Camera index')(1).value)), dt=Math.min(time,thisComp.frameDuration);\n" +
        "var z=Math.max(1,effect('Focus distance')(1).value);\n" +
        "var distance=length(cam.toWorld([0,0,0],time),cam.toWorld([0,0,0],time-dt));\n" +
        "var angle=length(normalize(cam.toWorldVec([0,0,1],time)),normalize(cam.toWorldVec([0,0,1],time-dt)));\n" +
        "var roll=length(normalize(cam.toWorldVec([1,0,0],time)),normalize(cam.toWorldVec([1,0,0],time-dt)));\n" +
        "var zoomDelta=Math.abs(cam.zoom.valueAtTime(time)-cam.zoom.valueAtTime(time-dt));\n" +
        "if((distance+z*Math.max(angle,roll)+zoomDelta)/dt>Math.max(0,effect('Speed threshold')(1).value)) echoes=n;}\nechoes;";

    function tr(layer, name) {
        var prop = layer.property("ADBE Transform Group").property("ADBE " + name);
        // Only generated layers come through here. Undo the separate-dimensions
        // preference before setting a vector value or attaching a vector expression.
        if (name === "Position" && prop.isSeparationLeader && prop.dimensionsSeparated) {
            prop.dimensionsSeparated = false;
        }
        return prop;
    }
    function span(layer, comp) {
        // Ignore the preference to start new layers at the playhead.
        layer.startTime = 0;
        layer.inPoint = 0;
        layer.outPoint = comp.duration;
        return layer;
    }
    function expression(prop, code) {
        requireThat(prop && prop.canSetExpression, "A required AE property cannot take an expression.");
        prop.expression = code;
        requireThat(!prop.expressionError && prop.expressionEnabled, prop.name + " expression: " +
            (prop.expressionError || "not enabled"));
    }
    function effect(layer, match, label) {
        var stack = layer.property("ADBE Effect Parade");
        requireThat(stack.canAddProperty(match), "Missing effect: " + match);
        var fx = stack.addProperty(match);
        fx.name = label;
        return fx;
    }
    function slider(layer, name, value) {
        var prop = effect(layer, "ADBE Slider Control", name).property(1);
        prop.setValue(value);
        return prop;
    }
    function controls(out, camera, p, notes) {
        var i, fx, key;
        // Layer Control rejects CameraLayer. Resolve the camera's current index
        // on the host so the nested rig and the host's Echo share one binding.
        var binding = slider(out, "Camera index", camera.index);
        var first = out.containingComp.layers.byName(camera.name);
        if (first && first.index === camera.index) {
            expression(binding, "thisComp.layer(" + quote(camera.name) + ").index;");
        } else {
            // shortcut: duplicate names need a relative index, rebuild after reordering.
            expression(binding, "index + " + (camera.index - out.index) + ";");
            notes.push("Duplicate camera name. Keep the same number of layers between camera and field.");
        }
        for (i = 0; i < settings.length; i++) {
            key = settings[i][1];
            slider(out, key, p[key]);
        }
        effect(out, "ADBE Color Control", "Field color").property(1).setValue(rgba(p.color));
        if (p.gpu) {
            fx = effect(out, "ADBE Tint", "Model tint");
            fx.property(1).setValue([0,0,0,1]);
            expression(fx.property(2), "effect('Field color')(1).value;");
            fx.property(3).setValue(p.type === MODEL && !p.tint ? 0 : 100);
            if (p.motion) effect(out, "ADBE OFMotionBlur", "Model motion blur");
        }
        fx = effect(out, "ADBE Echo", "Speed trails");
        fx.property(1).setValue(-1 * out.containingComp.frameDuration);
        fx.property(3).setValue(1);
        fx.property(5).setValue(6); // Composite in Front keeps the current frame on top.
        expression(fx.property(2), echoCode);
        // Gate decay too, even if the host clamps Number of Echoes to one.
        expression(fx.property(4), echoCode + "\nechoes>0?Math.pow(0.08,1/echoes):0;");
    }

    function setRenderer(scene, id) {
        var ids = scene.renderers, i;
        for (i = 0; i < ids.length; i++) {
            if (ids[i].toLowerCase() === id.toLowerCase()) {
                if (scene.renderer !== ids[i]) scene.renderer = ids[i];
                return;
            }
        }
        throw new Error("Renderer unavailable: " + id + ". Check AE's 3D Renderer settings and GPU support.");
    }

    function rig(scene, ref, p, notes) {
        var camera = span(scene.layers.addCamera("Field camera", [scene.width/2,scene.height/2]), scene);
        camera.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
        expression(tr(camera,"Position"), ref + cameraLink + "cam.toWorld([0,0,0],time);");
        expression(tr(camera,"Orientation"), orientationCode(ref, "time"));
        var opts = camera.property("ADBE Camera Options Group");
        expression(opts.property("ADBE Camera Zoom"), ref + cameraLink + "cam.zoom.valueAtTime(time);");
        var dof = opts.property("ADBE Camera Depth of Field");
        if (p.gpu && parseFloat(app.version) < 26.3) {
            notes.push("Advanced 3D needs AE 26.3+ for camera blur.");
        } else {
            requireThat(dof, "This renderer has no camera depth-of-field control.");
            dof.setValue(1);
            expression(opts.property("ADBE Camera Focus Distance"), ref + "Math.max(1,get('Focus distance'));");
            opts.property("ADBE Camera Aperture").setValue(36);
            expression(opts.property("ADBE Camera Blur Level"), ref + "clamp(get('Blur %'),0,1000);");
            if (dof.canSetExpression) expression(dof, ref + "get('Blur %')>0?1:0;");
        }

        // An empty shape supplies a 3D parent without creating a solid in the project.
        var pivot = span(scene.layers.addShape(), scene);
        pivot.name = "Volume origin";
        pivot.threeDLayer = true;
        pivot.enabled = false;
        tr(pivot,"Anchor Point").setValue([0,0,0]);
        expression(tr(pivot,"Position"), followCode(ref));
        expression(tr(pivot,"Orientation"), orientationCode(ref,"0"));
        expression(slider(pivot, "Spin phase", 0), phaseCode(ref));
        return pivot;
    }

    function lighting(scene, ref, gpu) {
        function light(name, type, intensity, color, position) {
            var l = span(scene.layers.addLight(name, [scene.width/2,scene.height/2]), scene);
            l.lightType = type;
            var opts = l.property("ADBE Light Options Group");
            if (position) {
                // Parallel lights expose Position and Point of Interest, not Orientation.
                tr(l,"Position").setValue(position);
                tr(l,"Anchor Point").setValue([0,0,0]);
            }
            if (color) opts.property("ADBE Light Color").setValue(color);
            expression(opts.property("ADBE Light Intensity"), ref + "clamp(get('Light %'),0,500)*" + intensity + ";");
        }
        if (gpu) {
            light("Studio environment",LightType.ENVIRONMENT,1,null,null);
        } else {
            light("Sky",LightType.AMBIENT,0.31,[0.8,0.88,1,1],null);
            light("Key",LightType.PARALLEL,1.12,[1,0.97,0.91,1],[-616,-418,-668]);
            light("Rim",LightType.PARALLEL,0.82,[0.50,0.76,1,1],[777,-333,534]);
        }
    }

    function classicSource(comp, ref, p) {
        setRenderer(comp,CLASSIC);
        var faces = mesh(p.type,false), i, j, data, face, contents, path, fill, mat, tangents;
        var style = [[88,3,8,0],[74,94,68,12],[46,100,39,100]][p.finish];
        comp.motionBlur = p.motion;
        for (i = 0; i < faces.length; i++) {
            data = plane(faces[i]);
            face = span(comp.layers.addShape(), comp);
            face.name = "Face " + (i+1);
            face.threeDLayer = true;
            face.motionBlur = p.motion;
            tr(face,"Anchor Point").setValue([0,0,0]);
            tr(face,"Position").setValue([128+data.center[0],128+data.center[1],data.center[2]]);
            tr(face,"Orientation").setValue(data.angles);
            path = new Shape();
            path.vertices = data.path;
            tangents = [];
            for (j = 0; j < data.path.length; j++) tangents.push([0,0]);
            path.inTangents = tangents;
            path.outTangents = tangents;
            path.closed = true;
            contents = face.property("ADBE Root Vectors Group");
            contents.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").setValue(path);
            fill = contents.addProperty("ADBE Vector Graphic - Fill");
            expression(fill.property("ADBE Vector Fill Color"),ref + "ctl.effect('Field color')(1).value;");
            mat = face.property("ADBE Material Options Group");
            mat.property("ADBE Ambient Coefficient").setValue(100);
            mat.property("ADBE Diffuse Coefficient").setValue(style[0]);
            mat.property("ADBE Specular Coefficient").setValue(style[1]);
            mat.property("ADBE Shininess Coefficient").setValue(style[2]);
            mat.property("ADBE Metal Coefficient").setValue(style[3]);
        }
        return comp;
    }

    function addObjects(scene, source, pivot, ref, p, notes) {
        var i, layer, first, code, opacity, bounds, extent, modelScale = 1;
        for (i = 1; i <= p.Count; i++) {
            // Import just once. Duplicating the original layer also keeps AE's
            // model unit and anchor settings without a per-copy model dialog.
            if (i === 1) {
                layer = span(scene.layers.add(source), scene);
                first = layer;
                if (p.gpu) {
                    requireThat(typeof ThreeDModelLayer !== "undefined" && layer instanceof ThreeDModelLayer,
                        "AE did not create a 3D model layer. Check the file and Advanced 3D support.");
                    // A model's footage dimensions describe a canvas. Use its
                    // actual bounds once, before random scale or orientation.
                    bounds = layer.sourceRectAtTime(0,false);
                    extent = Math.max(bounds.width,bounds.height);
                    if (isFinite(extent) && extent > 0) {
                        modelScale = [167,124,98,114,132,120][p.type] / extent;
                    } else {
                        notes.push("Model bounds unavailable. Scale uses native units.");
                    }
                } else {
                    layer.threeDLayer = true;
                    layer.collapseTransformation = true;
                    layer.motionBlur = p.motion;
                    tr(layer,"Anchor Point").setValue([128,128,0]);
                }
                layer.setParentWithJump(pivot);
            } else {
                layer = first.duplicate();
            }
            layer.name = TYPES[p.type] + " " + ("0000" + i).slice(-4);
            code = objectCode(ref,p,i,modelScale);
            tr(layer,"Position").setValue(point(p.Seed,i,p.sphere));
            expression(tr(layer,"Position"),code.position);
            expression(tr(layer,"Orientation"),code.orientation);
            opacity = tr(layer,"Opacity");
            if (p.gpu && (!opacity || !opacity.canSetExpression)) {
                // Some model importers expose no Transform opacity. Still hide
                // inactive slots and ease boundaries via size in those builds.
                if (i === 1) notes.push("Model opacity unavailable. Fades use scale.");
                expression(tr(layer,"Scale"),code.opacity + "\n" + code.scale.slice(ref.length) +
                    "\nvar faded=sz*alpha/100; [faded,faded,faded];");
            } else {
                expression(tr(layer,"Scale"),code.scale);
                expression(opacity,code.opacity);
            }
        }
    }

    function demoSettings() {
        var p = defaults();
        p.Count = 76; p.Seed = 123;
        p["Size X"] = 3200; p["Size Y"] = 1740; p["Size Z"] = 3100;
        p["Center depth"] = 2140; p["Min scale %"] = 24; p["Max scale %"] = 126;
        p["Follow %"] = 18; p["Spin deg per sec"] = 32;
        p["Trail frames"] = 3; p["Speed threshold"] = 780; p["Blur %"] = 105;
        p.color = "7CEEFA"; p.motion = true;
        return p;
    }
    function demoCamera(comp) {
        // A radial wash on a full-frame shape needs no linked footage or fonts.
        var bg = span(comp.layers.addShape(),comp);
        bg.name = "Midnight gradient";
        tr(bg,"Anchor Point").setValue([0,0]);
        tr(bg,"Position").setValue([960,540]);
        var vectors = bg.property("ADBE Root Vectors Group");
        vectors.addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue([1920,1080]);
        vectors.addProperty("ADBE Vector Graphic - Fill");
        var ramp = effect(bg,"ADBE Ramp","Blue hour");
        ramp.property(1).setValue([690,250]);
        ramp.property(2).setValue([0.065,0.17,0.23,1]);
        ramp.property(3).setValue([1680,1000]);
        ramp.property(4).setValue([0.009,0.014,0.048,1]);
        ramp.property(5).setValue(2);
        var cam = span(comp.layers.addCamera("Flythrough",[960,540]),comp);
        cam.autoOrient = AutoOrientType.CAMERA_OR_POINT_OF_INTEREST;
        cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(1570);
        var pos = tr(cam,"Position"), aim = tr(cam,"Anchor Point"), roll = tr(cam,"Rotate Z");
        pos.setValuesAtTimes([0,2.8,4.25,8],[[490,720,-2380],[810,450,-2110],[1590,310,-1430],[1210,642,-1070]]);
        aim.setValuesAtTimes([0,4,8],[[910,520,0],[1050,520,120],[1000,470,500]]);
        roll.setValuesAtTimes([0,4,8],[-5,8,-3]);
        var i;
        for (i = 1; i <= pos.numKeys; i++) {
            pos.setInterpolationTypeAtKey(i,KeyframeInterpolationType.BEZIER,KeyframeInterpolationType.BEZIER);
            pos.setTemporalAutoBezierAtKey(i,true);
            pos.setSpatialAutoBezierAtKey(i,true);
        }
        return cam;
    }
    function nameTaken(name, except) {
        var i, item;
        for (i = 1; i <= app.project.numItems; i++) {
            item = app.project.item(i);
            if (item instanceof CompItem && item.name === name && item.id !== except) return true;
        }
        return false;
    }
    function chooseCamera(comp) {
        requireThat(comp && comp instanceof CompItem, "Open a composition with a 3D camera, or use Build demo.");
        requireThat(!nameTaken(comp.name,comp.id), "Give this composition a unique name so camera links are unambiguous.");
        var selected = comp.selectedLayers, i, camera = null;
        for (i = 0; i < selected.length; i++) {
            if (selected[i] instanceof CameraLayer) {
                requireThat(!camera,"Select only one camera.");
                camera = selected[i];
            }
        }
        camera = camera || comp.activeCamera;
        requireThat(camera, "Select a camera layer, or add one with Layer > New > Camera.");
        return camera;
    }

    function modelFile(p) {
        var file = p.type === MODEL ? p.file :
            File(scriptFolder.fsName + "/S3D Models/" + TYPES[p.type] + "-" + FINISHES[p.finish] + ".glb");
        requireThat(file && file.exists, "Missing model. Install the S3D Models folder beside the JSX, or use Classic 3D.");
        requireThat(file.length > 0, "The selected model file is empty.");
        return file;
    }

    // A build never overwrites an existing field, project file or source model.
    function build(p, demo) {
        validate(p);
        requireThat(parseInt(app.version,10) >= 26, "This panel targets After Effects 2026 (26.x).");
        requireThat(app.project, "Open or create a project first.");
        var comp = demo ? null : app.project.activeItem;
        var camera = demo ? null : chooseCamera(comp);
        var file = p.gpu ? modelFile(p) : null;
        var planes = p.gpu ? 0 : mesh(p.type,false).length * p.Count;
        if ((p.Count > WARN || planes > 4500) &&
            !confirm("Build " + p.Count + " object layers" + (planes ? " (" + planes + " face instances)" : "") +
            "?\nThis can take time and slow previews. Try fewer objects first.",true,TITLE)) return null;

        var folder, scene, source, out, pivot, ref, base, i, opts, notes = [], done = false, failed = false;
        function discard(obj) {
            if (obj) {
                try { obj.remove(); } catch (ignored) { failed = true; }
            }
        }
        function newComp(name, w, h, par, duration, fps) {
            var c = app.project.items.addComp(name,w,h,par,duration,fps);
            c.parentFolder = folder;
            return c;
        }
        app.beginUndoGroup(TITLE + (demo ? " - Demo" : " - Build"));
        try {
            folder = app.project.items.addFolder("S3D");
            base = "S3D " + folder.id;
            folder.name = base + " - " + TYPES[p.type];
            if (demo) {
                comp = newComp(base + " - Blue hour",1920,1080,1,8,30);
                requireThat(!nameTaken(comp.name,comp.id),"Demo name is already in use.");
                camera = demoCamera(comp);
            }
            while (comp.layers.byName(base + " - Field")) base += "A";
            scene = newComp(base + " - Space",comp.width,comp.height,comp.pixelAspect,comp.duration,comp.frameRate);
            setRenderer(scene,p.gpu ? ADVANCED : CLASSIC);
            scene.motionBlur = !p.gpu && p.motion;
            if (file) {
                opts = new ImportOptions(file);
                if (opts.canImportAs(ImportAsType.FOOTAGE)) opts.importAs = ImportAsType.FOOTAGE;
                source = app.project.importFile(opts);
                requireThat(source && source instanceof FootageItem, "AE could not import this file as 3D footage.");
                source.parentFolder = folder;
            }
            out = comp.layers.add(scene);
            span(out,comp);
            out.name = base + " - Field";
            out.comment = TITLE + " / " + TYPES[p.type] + " / capacity " + p.Count;
            out.label = 10;
            controls(out,camera,p,notes);
            ref = links(comp.name,out.name);
            pivot = rig(scene,ref,p,notes);
            lighting(scene,ref,p.gpu);
            if (!p.gpu) {
                source = newComp(base + " - " + TYPES[p.type],256,256,1,comp.duration,comp.frameRate);
                classicSource(source,ref,p);
            }
            addObjects(scene,source,pivot,ref,p,notes);
            if (demo) {
                var effects = out.property("ADBE Effect Parade");
                effects.property("Focus distance").property(1).setValuesAtTimes([0,3.2,5.2,8],[1540,2160,930,1670]);
                effects.property("Field color").property(1).setValuesAtTimes([0,4.5,8],
                    [rgba("72EAFA"),rgba("92AEFF"),rgba("FFC68A")]);
            }
            done = true;
            var selection = comp.selectedLayers;
            for (i = 0; i < selection.length; i++) selection[i].selected = false;
            out.selected = true;
            if (demo) comp.openInViewer();
            return {layer: out, notes: notes};
        } catch (err) {
            // Roll back only items created here. Never remove a nonempty folder:
            // a native importer may have placed other dependencies in it.
            if (!done) {
                discard(out);
                discard(scene);
                discard(source);
                if (demo) discard(comp);
                if (folder) {
                    if (folder.numItems === 0) discard(folder);
                    else failed = true;
                }
            }
            throw new Error((done ? "Field built, but final selection failed. " : "") +
                err.toString() + (err.line ? " (line " + err.line + ")" : "") +
                (failed ? "\nCleanup incomplete. Check the new S3D folder or undo the build." : ""));
        } finally {
            app.endUndoGroup();
        }
    }

    function panel(parent) {
        var win = parent instanceof Panel ? parent :
            new Window("palette",TITLE,undefined,{resizeable:true});
        win.orientation = "column";
        win.alignChildren = ["fill","top"];
        win.margins = 12;
        win.spacing = 8;
        var header = win.add("statictext",undefined,TITLE + "  v1.0.2");
        header.graphics.font = ScriptUI.newFont(header.graphics.font.name,"BOLD",15);

        function row(container, label) {
            var g = container.add("group");
            g.orientation = "row";
            g.alignChildren = ["fill","center"];
            if (label) g.add("statictext",undefined,label).preferredSize.width = 143;
            return g;
        }
        function menu(container, label, values, index) {
            var m = row(container,label).add("dropdownlist",undefined,values);
            m.minimumSize.width = 120;
            m.selection = index;
            return m;
        }

        var type = menu(win,"Object",TYPES,0);
        var renderer = menu(win,"Field renderer",["Classic 3D","Advanced 3D"],0);
        var fileRow = row(win), choose = fileRow.add("button",undefined,"Choose model...");
        var filename = fileRow.add("statictext",undefined,"GLB, glTF, OBJ, FBX",{truncate:"middle"});
        filename.preferredSize.width = 148;
        var file = null;
        var tabs = win.add("tabbedpanel"), panels = [], names = ["Field","Motion","Look"], i, s;
        tabs.alignChildren = ["fill","fill"];
        for (i = 0; i < names.length; i++) {
            var tab = tabs.add("tab",undefined,names[i]);
            tab.orientation = "column";
            tab.alignChildren = ["fill","top"];
            tab.margins = 10;
            tab.spacing = 5;
            panels.push(tab);
        }
        var volume = menu(panels[0],"Volume",["Box","Sphere"],0);
        var fields = {}, editor;
        for (i = 0; i < settings.length; i++) {
            s = settings[i];
            editor = row(panels[s[0]],s[1]).add("edittext",undefined,String(s[2]));
            editor.characters = 10;
            editor.helpTip = "Range: " + s[3] + " to " + s[4] + (s[5] ? " (integer)" : "");
            fields[s[1]] = editor;
        }
        var motion = panels[1].add("checkbox",undefined,"Motion blur");
        var finish = menu(panels[2],"Material",FINISHES,1);
        var colors = row(panels[2],"Color  #RRGGBB");
        var color = colors.add("edittext",undefined,defaults().color);
        color.characters = 7;
        var pick = colors.add("button",undefined,"Pick");
        pick.preferredSize.width = 52;
        pick.onClick = function () {
            var rgb = $.colorPicker(/^#?[a-f0-9]{6}$/i.test(color.text) ? parseInt(color.text.replace("#",""),16) : -1);
            if (rgb >= 0) color.text = ("000000"+rgb.toString(16)).slice(-6).toUpperCase();
        };
        var tint = panels[2].add("checkbox",undefined,"Tint custom model");
        tabs.selection = 0;

        var actions = row(win);
        var create = actions.add("button",undefined,"Build field");
        var demo = actions.add("button",undefined,"Build demo");
        var status = win.add("statictext",undefined,"",{multiline:true});
        status.preferredSize = [282,52];
        function update() {
            var model = type.selection.index === MODEL;
            if (model) renderer.selection = 1;
            renderer.enabled = !model;
            fileRow.enabled = model;
            finish.enabled = !model;
            tint.enabled = model;
            colors.enabled = !model || tint.value;
            motion.text = renderer.selection.index ? "Pixel Motion Blur" : "Native motion blur";
            status.text = model ? "Custom files use Advanced 3D and their own materials." :
                "Select a camera or use the active camera. Edit the result in Effect Controls.";
        }
        choose.onClick = function () {
            var filter = File.fs === "Windows" ? "3D models:*.glb;*.gltf;*.obj;*.fbx" :
                function (f) { return f instanceof Folder || /\.(glb|gltf|obj|fbx)$/i.test(f.name); };
            var picked = File.openDialog("Choose a model",filter,false);
            if (picked) {
                file = picked;
                filename.text = File.decode(file.name);
                filename.helpTip = file.fsName;
            }
        };
        type.onChange = renderer.onChange = tint.onClick = update;
        function run(isDemo) {
            actions.enabled = false;
            try {
                var p = isDemo ? demoSettings() : defaults(), k, result;
                if (!isDemo) {
                    p.type = type.selection.index;
                    p.gpu = renderer.selection.index === 1;
                    p.sphere = volume.selection.index === 1;
                    p.finish = finish.selection.index;
                    p.motion = motion.value;
                    p.file = file;
                    p.tint = tint.value;
                    p.color = color.text;
                    for (k = 0; k < settings.length; k++) p[settings[k][1]] = fields[settings[k][1]].text;
                }
                status.text = "Building field...";
                result = build(p,isDemo);
                status.text = !result ? "Build canceled." : result.layer.name + "\n" +
                    (result.notes.length ? result.notes.join(" ") :
                    (isDemo ? "Demo ready. Save the project to keep it." : "Select the field and press F3 to animate."));
            } catch (e) {
                status.text = "Check the message and try again.";
                alert(e.message || e.toString(),TITLE,true);
            } finally {
                actions.enabled = true;
            }
        }
        create.onClick = function () { run(false); };
        demo.onClick = function () { run(true); };
        update();
        win.onResizing = win.onResize = function () { this.layout.resize(); };
        win.layout.layout(true);
        if (win instanceof Window) { win.center(); win.show(); }
    }

    // Node imports just the source functions for offline checks and GLB generation.
    if (typeof app === "undefined" && typeof module !== "undefined") {
        module.exports = {types:TYPES, finishes:FINISHES, settings:settings, defaults:defaults,
            validate:validate, demoSettings:demoSettings, mesh:mesh, plane:plane, point:point,
            links:links, objectCode:objectCode, orientationCode:orientationCode, followCode:followCode,
            phaseCode:phaseCode, echoCode:echoCode, build:build};
        return;
    }
    panel(host);
})(this);
