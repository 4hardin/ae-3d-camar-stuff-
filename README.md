# Scattered 3D Objects

hello 👋

A dockable ExtendScript panel for **Adobe After Effects 2026**. Scatter shards, spheres, cubes, pyramids, rings or your own model around a camera. Move the camera to reveal the field. Adjust the layout and motion with native keyframes.

[Download the panel and presets](https://github.com/4hardin/ae-3d-camar-stuff-/raw/refs/heads/main/Scattered-3D-Objects.zip) · [View JSX source](Scattered%203D%20Objects/Scattered%203D%20Objects.jsx) · [Chat export](CHAT.md)

![Blue Hour demo frame rendered in After Effects](Blue-Hour.png)

**v1.0.2 was tested in After Effects 26.2.1 on Windows.** Both panel buttons, all five Classic shapes, Advanced 3D models, the custom GLB path, camera linking, animated count and seed, rotation and speed trails were exercised in AE. The saved demo was reopened and checked for expression errors. The 2,000-layer stress test uses an offline mock. macOS and other imported file formats remain unverified.

## Install

**Updating from v1.0.0 or v1.0.1?** Replace the installed JSX, keep the existing models folder and restart AE. Confirm the panel header shows **v1.0.2**. New fields include the camera assignment fix, corrected parallel lights and automatic model sizing. Existing fields keep their original expressions.

1. Extract `Scattered-3D-Objects.zip`. Copy **Scattered 3D Objects.jsx** and its sibling **S3D Models** folder together into the appropriate folder below. The JSX goes directly inside `ScriptUI Panels`.
2. Restart After Effects. Open **Window → Scattered 3D Objects.jsx** and drag the tab to dock it. The menu may omit the extension.
3. For a floating panel, use **File → Scripts → Run Script File** on the extracted JSX. No build step, network access or separate plug-in is required.

| Platform | Typical destination |
| --- | --- |
| Windows, current user on AE 26.2 | `%APPDATA%\Adobe\After Effects\26.2\Scripts\ScriptUI Panels\` |
| Windows | `C:\Program Files\Adobe\Adobe After Effects 2026\Support Files\Scripts\ScriptUI Panels\` |
| macOS | `/Applications/Adobe After Effects 2026/Scripts/ScriptUI Panels/` |

If your install uses a different name, choose the matching [After Effects scripts folder](https://helpx.adobe.com/after-effects/desktop/automate-in-after-effects/automate-animation/scripts.html). The Classic presets and demo can run from just the JSX.

## Open or build the demo

Open **Blue Hour - Scattered 3D Objects.aep** from the ZIP to preview the saved project. It uses only native Classic 3D layers. No panel installation, fonts or external footage are needed.

In a new, empty project, click **Build demo**. The panel creates an eight-second, 1920 × 1080, 30 fps composition called **S3D … – Blue hour** with a two-node camera, 76 glossy shards, a gradient backdrop, focus pulls, color changes and speed-triggered echoes. Scrub through the fast move between 2.8 and 4.25 seconds. Use **File → Save As** to make your own `.aep`.

The demo builder adds items to the current project. It never opens, closes or saves a project for you.

## Build a field in your shot

1. Open a uniquely named composition. Put footage, a still, a solid or any other background in the timeline. Select one camera. If you leave all cameras unselected, the panel uses the active camera at the playhead.
2. Choose an **Object**, **Field renderer** and **Volume**. Start with 30–80 objects. For a GLB, choose **Custom model → Choose model…**. If AE shows Model Settings, check the origin and up axis. The panel measures the first model layer at time zero to set the starting size.
3. Click **Build field**. The panel adds a transparent **S3D … - Field** layer above the shot. The source composition contains a linked camera, an origin, lights and object layers. Each click creates a separate field in one undo group.
4. Select the field and open **Effect Controls** (F3). Use the stopwatches here to animate every numeric input and the color. The panel itself sets starting values for new fields. Object type, renderer, volume shape, material preset and motion blur mode are build choices.

The field uses the chosen camera's position and axes at composition time zero as its starting frame. **Center depth** offsets the volume along its forward axis. With **Parallax** at 100 and **Follow** at 0, the volume stays fixed in world space. A longer move may need a larger volume or more follow.

## Controls

| Control | What it does |
| --- | --- |
| Object | Shard, Sphere, Cube, Pyramid, Ring or Custom model. One type per field. |
| Field renderer | Classic 3D builds faceted shapes from native 3D planes. Advanced 3D loads a supplied GLB or a custom file. |
| Volume | Box distributes points independently along each axis. Sphere distributes them uniformly through the interior. Unequal dimensions produce an ellipsoid. |
| Count | Allocates 10–2,000 slots. Animate the visible count from 10 to the built capacity. Build at your highest planned count. |
| Seed | Integer from −999999 to 999999. The same seed and settings reproduce the same slots. Hold keyframes give clean layout changes. |
| Size X, Y, Z | Full width, height and depth in AE world units. Zero flattens an axis. |
| Center depth | Signed distance from the initial camera to the volume center. Zero centers it on that camera. |
| Min scale %, Max scale % | Uniform size range. At 100%, preset models match the Classic shapes. Custom models target 120 world units on the longer of the initial width and height. If AE reports no usable dimensions, the panel uses native units. |
| Spin deg per sec | Rotation rate. Negative values reverse the direction. Animated speed is integrated per key interval with eight samples. |
| Spin randomness % | Varies starting orientation and rate. At zero every object spins in sync. |
| Parallax % | 100 gives natural perspective during camera travel. Zero follows translation fully. Camera rotation and zoom still apply. |
| Follow % | How much of the remaining camera translation the field follows after a delay. Zero disables the drift. |
| Lag seconds, Smoothing seconds | Delay and trailing averaging window for Follow. A zero window uses one sample. |
| Trail frames | 0 disables trails. 1–24 adds fading echoes from previous frames above the threshold. |
| Speed threshold | Trigger in approximate world units per second, including movement, rotation at the focus distance and zoom change. |
| Motion blur | Classic uses native layer and composition switches. Advanced uses Pixel Motion Blur on the isolated field when checked. |
| Material | Matte, Glossy or Metallic. Classic adjusts shading coefficients. Advanced presets have embedded material values. Custom files retain their own materials. |
| Color, Tint custom model | Pick a color or enter six hex digits. Animate **Field color**. Imported models keep their colors unless tinting is enabled. **Model tint** adjusts the mix in Effect Controls. |
| Light % | Scales the Classic three-light setup or Advanced environment light. |
| Near fade, Far fade | Camera-space depth cutoffs. Objects behind the camera or outside the interval are hidden. |
| Fade width | Distance inside each cutoff over which the object appears or disappears. Zero gives a hard cutoff. |
| Focus distance, Blur % | Distance to the sharp plane and camera blur strength. Set blur to zero for a sharp preview. |
| Camera index | An expression tracks the chosen camera by name for the field and trails. To retarget, edit the camera name in that expression. For a fixed index, disable the expression and enter the camera layer number. The field does not follow camera cuts automatically. |

## Renderer and performance notes

- The output is a 2D composite. The host can use Classic, Advanced or Cinema 4D. Existing lights, camera settings, background and renderer stay intact. Objects intersect within the field. For occlusion by your original layers, use layer order or a matte. Leave Collapse Transformations off on the output.
- Give the camera a unique layer name so it stays linked when layers move. When another layer above the camera shares its name, the panel warns you and uses the camera's offset from the field. Keep that spacing intact or rename the camera and rebuild.
- [Adobe's Advanced 3D renderer](https://helpx.adobe.com/after-effects/desktop/work-with-3d-composition/advanced-3d-renderer/advanced-3d-renderer.html) requires a compatible GPU. [Model import](https://helpx.adobe.com/after-effects/desktop/import-files/import-and-add-3d-models/import-3d-model.html) uses AE's installed GLB, glTF, OBJ and FBX support. Keep external textures, MTL and BIN files available. Collect footage when transferring a project, including any supplied GLBs.
- [Advanced 3D camera blur](https://helpx.adobe.com/after-effects/desktop/work-with-3d-composition/work-with-3d-scene-depth-data/enable-in_engine-depth-of-field-in-advanced-3d.html) needs AE 26.3 or later. Earlier 26.x builds still support Classic camera blur. If a model lacks expression-enabled opacity, the panel reports that it uses a size fade.
- Each object has a cached normalized position for the original seed. Changing the seed evaluates a deterministic replacement. The panel shares one source per field and samples camera follow once on the origin. Each object still has its own AE layer. There is no custom GPU kernel or guarantee of real-time playback at 2,000 objects.
- Above 250 layers or 4,500 Classic face instances, the panel asks before building. Classic spheres and rings use many faces. For large fields try Advanced, reduce preview resolution and turn off trails and blur. [Echo](https://helpx.adobe.com/after-effects/desktop/apply-effects-and-animation-presets/list-of-effects/time-effects.html) can require additional frames per preview.
- If the field is empty, check camera selection, count, model scale, depth cutoffs and center depth. Keep linked composition and control names unique. Avoid retiming the field independently of its camera. Rebuild after changing host dimensions or duration. Keep the camera parent chain free of nonuniform scale and shear.

## Repository files

```text
Scattered 3D Objects/
  Scattered 3D Objects.jsx     Complete panel, expressions and demo builder
  S3D Models/
    {Shard,Sphere,Cube,Pyramid,Ring}-{Matte,Glossy,Metallic}.glb
tools/models.cjs               Rebuilds all 15 optional presets
tests/check.cjs                Geometry, parameters, sampling and expression checks
tests/build.cjs                In-memory project, cancellation and cleanup checks
Blue Hour - Scattered 3D Objects.aep   Self-contained AE 26.2 demo
Blue-Hour.png                  Demo frame rendered at 1.5 seconds
Scattered-3D-Objects.zip       Panel, presets, demo, preview and this guide
CHAT.md                        Visible conversation through packaging
README.md                      Installation, controls and file list
```

## Code checks

Use Node.js 26 for the same offline checks used here. No npm installation is needed. The optional `--expose-internals` flag enables an ES3 parse through the Acorn version bundled with Node 26. Omit it for regular JavaScript tests on other Node builds.

```sh
node --expose-internals tests/check.cjs
node --expose-internals tests/build.cjs
```

Run `node tools/models.cjs` only to regenerate the supplied GLBs from the JSX mesh definitions. This overwrites the 15 generated files. Neither test starts After Effects or simulates rendering.
