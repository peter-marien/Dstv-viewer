# DSTV Viewer

Standalone desktop viewer for DSTV / NC1 steel part files. Renders the beam in 3D
with its drilled holes, slotted holes and saw angles, and shows the raw file
alongside it.

## Running it

Needs Node 26, see `.nvmrc`.

```bash
npm install

npm run dev        # Vite dev server + Electron with hot reload
npm start          # production build, then run Electron against it
npm test           # unit tests
npm run lint       # ESLint, warnings count as errors
npm run typecheck  # TypeScript
npm run dist       # build installers into release/
```

`npm run dist:win`, `dist:mac` and `dist:linux` target one platform. Cross-building
a Windows installer from Linux needs Wine; building on the target OS is simpler.

`npm run dev:web` serves the renderer at http://127.0.0.1:5173 in any browser.
Without the Electron shell, **Open parts** uses the browser's file picker, and the
native menu, file associations, opening folders and the recent list are not available.

Electron downloads its binary the first time it runs. If that went wrong, run
`npx install-electron`.

## What it shows

**Model tab** — the part in 3D. Drag to orbit, shift-drag to pan, scroll to zoom,
click a hole to select it. The buttons above the model look at it from the four corners
(`front left`, `front right`, `back left`, `back right`), from each side and from the
top and bottom; left is the start of the part, x = 0.
`notes` toggles the angle and dimension callouts. The sidebar lists the profile
dimensions, the web and flange saw angles at each end and everything else in the file,
block by block. The eye beside an item or a section heading hides it in the model, and
in the PNG export, or shows it again: holes, markings, powder and punch marks, inner
contours (the cut-out is filled) and outer contours (the steel of that face goes).
Sections marked "not drawn" are listed only. Clicking a hole in the list selects it in
the model, and clicking a section heading folds that section away.
Hovering a heading shows which blocks of the file it comes from, with their line numbers.
Drag the bottom edge of the hole list to make it higher; double-click it to show all holes,
and once more to go back.

**Source tab** — the raw file with line numbers and colour-coded block keywords.
Every `BO` data line is clickable: clicking it selects that hole, and selecting a
hole anywhere in the app scrolls the source to its line. Hovering a line
explains it: the meaning of an `ST` field or block keyword, or a sentence describing the
hole, contour point, marking, cut, bend, camber or tolerance on that line.

## Several files at once

Open several files from the dialog, by dropping them on the window, from the command
line or from the file manager. **Open folder** (in the icon bar on the left, or
`Ctrl/Cmd+Shift+O`), or dropping a folder, opens every `.nc1`, `.nc` and `.dstv` file
directly in it; subfolders are not searched. A folder with more than 10 parts asks
first.

Opening always adds to the open files. Opening a file again reads it from disk again;
files are not watched for changes. The set is not remembered after a restart.

With more than one file open, a list appears on the left of both tabs, sorted by piece
mark (`B-2` before `B-10`). Its filter matches piece mark, profile and file name.
`Ctrl+Tab` and `Ctrl+Shift+Tab` step through the filtered parts, as do the up and down
arrows while the list has focus. `Ctrl/Cmd+W` closes the current part and
`Ctrl/Cmd+Shift+W` closes all of them.

Each file keeps its own selected hole and hidden items. The viewing direction, tab and `notes` toggle
are shared, so you can compare parts from the same angle; the zoom refits each part.

A file without an `ST` block is listed as "Not a DSTV file" and only its source is
shown. `!` marks a file that opened with warnings.

## How the file is read

| Block | Meaning | Used for |
|---|---|---|
| `ST` | Part header | Profile name, grade, piece mark, length, height, flange width, flange and web thickness; web and flange cut angles for faces without an `AK` contour |
| `BO` | Holes | Round and slotted holes on any face |
| `AK` | Outer contour | The sawn outline of each face — the preferred source of saw angles |
| `IK` | Inner contour | Cut-outs, rendered as holes in the plate |
| `SI` | Marking text | Text drawn flat on the outside of its face, listed in the sidebar |
| `PU`, `KO` | Powder and punch marks | Lines on the outside of their face, punch marks with a dot on every point |
| `SC`, `TO`, `UE`, `KA` | Cut, tolerance, camber, bending | Listed in the sidebar and explained in the Source tab, not drawn |
| `PR`, `IN` | Custom profile section, order information | Listed in the sidebar and explained in the Source tab, not drawn |
| `E0`-`E9` | Extra plane, for geometry that lies on none of the faces | Listed in the sidebar and explained in the Source tab, not drawn |
| `B1`, `S1`, `A1`, `I1`, `P1`, `K1` | As `BO`, `SI`, `AK`, `IK`, `PU`, `KO`, but on extra plane 1 (0-9) | Listed in the sidebar and explained in the Source tab, not drawn |

`PR`, `IN` and the numbered codes are only read as a block when they start in the first
column, outside the fixed fields of the `ST` header, since `B1` can also be a piece mark.

Face codes are `v` (web front), `h` (web back), `o` (top flange), `u` (bottom
flange). A face code appears on the first row of a block and is inherited by the
rows below it, which is what real post-processor output does.

### Profile shapes

The profile code in the `ST` header selects the cross-section. Positions follow the
DSTV piece coordinate system (7th edition, July 1998, page 7): contour y on the web
runs from the bottom to the top face, contour y on a flange from the back to the front.

| Code | Drawn as |
|---|---|
| `I` | Web in the middle, two flanges |
| `U` | Web at the back, flanges pointing to the front |
| `C` | As `U`, with lips; the header has no lip length, so it is approximated |
| `L` | One leg at the back, one along the bottom |
| `T` | Flange at the back, stem pointing to the front; height is read as the stem direction |
| `M` | Rectangular tube |
| `RO` / `RU` | Round tube / round bar |
| `B` | Sheet - height is its width, web thickness its thickness |
| `SO`, unknown | Bounding box, with a warning |

Without `AK`/`IK` contours the section is drawn as one solid, including the root
radius. With contours it is built from one plate per face.

### Holes vs slotted holes

A `BO` row is `face x y diameter depth travel height angle`. The last three describe
slots and rectangular holes the way the DSTV standard draws them (7th edition, page 10):
as the outline around equal circles of the given diameter.

- `x y` is the centre of the **first** circle, not the middle of the slot.
- `travel` is the distance to the next circle, in the direction of `angle`.
- `height` is the distance to the next row of circles, at right angles to that. It is
  zero for a slot; anything else makes a rectangular hole with rounded corners.

So the hole is `travel + diameter` long and `height + diameter` wide, and turns around
the first circle. A program that writes the full slot width as `height` does not follow
the standard, and its slots will show as rectangular holes.

Round holes render red, slots and rectangular holes amber.

### Saw angles

The sidebar shows web and flange start and end angles, measured off the **outer
contours** (`AK`) rather than read from the `ST` header. If the two disagree, the
contour is what the saw actually cuts. Each face is extruded from its own `AK`
contour — web at web thickness, flanges at flange thickness — so mitres and copes
appear in the geometry rather than being drawn on top of a rectangular block.

When a face has no `AK` contour, its outline is built from the `ST` header cut
angles instead (web start/end, flange start/end), treating each end as one plane
cut. Angles are positive counter-clockwise, the web angle in the front view and the
flange angle in the bottom view, as the DSTV standard draws them: a positive start
angle and a negative end angle both shorten the part at web y = 0 / flange y = 0.
x = 0 is the outermost point. See `headerCuts` in `src/section.ts`.

The sidebar note under the angles says which source was used.

### Markings

An `SI` row is `face x y … angle height text`. Post-processors put either four or
five numbers before the text, so the parser reads the run of numbers and takes the
angle and letter height from its end. These are both read the same way:

```
  u  737.88u  40.00  0.00  20  PR64          4 numbers: x y angle height
  v 1150.00  210.00  0.00  0.00  10.00  B-101  5 numbers: x y ? angle height
```

A reference suffix on a coordinate (`737.88u`) is ignored, text may contain
spaces, and a marking that is only a number (`101`) is still read as text. Each
marking is drawn flat on the outside of its face at its letter height, starting at
`x y` and turned by `angle`, so it reads correctly when that face is viewed from
outside the part. Markings render green, powder marks (`PU`) blue and punch marks (`KO`) pink.

## Known limits

- Arc radii on contours and on powder and punch marks are drawn as straight chords. You get a warning
  banner when a file uses them.
- Holes are drawn as coloured solids sitting in the plate, not boolean-subtracted
  bores. Real subtraction needs a CSG pass — `three-bvh-csg` would slot in at the
  hole loop in `src/Viewport.tsx`.
- Flanges have constant thickness; the taper of UPN and INP flanges is not drawn.
- Contours on round profiles (`RO`, `RU`) and special profiles (`SO`) are ignored.
- The camera stops just short of looking exactly straight up or down, so the top and
  bottom views are slightly tilted.
- Markings and `SI` lines are not selectable; only holes are linked between the
  model, the sidebar and the Source tab.

## Layout

```
electron/
  main.ts         main process: window, menu, dialogs, file associations, argv
  parts.ts        paths and folders to part contents - no Electron
  recent.ts       the Open Recent list - no Electron
  settings.ts     the settings file and the window colours per theme - no Electron
  updates.ts      when to look for a new version, and how far that is - no Electron
  api.ts          the types of what the shell offers the page
  preload.ts      contextBridge - open parts, recent list, settings, save PNG, event subscriptions
src/
  main.tsx        React entry
  App.tsx         shell: tabs, sidebar, native wiring
  FileList.tsx    the open files on the left
  PanelSection.tsx  a collapsible sidebar section
  ItemList.tsx    the items in a sidebar section, with show/hide buttons
  EyeButton.tsx   shows or hides something in the model
  items.ts        everything in the file, grouped for the sidebar - no React
  IconBar.tsx     icons on the far left: open parts, open folder, the recent list, shortcuts, settings
  Settings.tsx    the settings screen
  UpdateNotice.tsx  the bar that offers a new version
  useUpdates.ts   updating the app: the state, the interval and what was put off
  useTheme.ts     the appearance setting: reads, stores and applies it
  theme.ts        the light and dark colours of the 3D view - no React
  shortcuts.ts    every shortcut and what it does; a test checks it against the menu - no React
  files.ts        the set of open files: reducer, sorting, filtering - no React
  Viewport.tsx    three.js scene, geometry build, picking
  SourceTab.tsx   raw file view
  dstv.ts         parser and geometry helpers - no React, no three.js
  lineHelp.ts     explains each source line in words - no React
  section.ts      cross-section per profile code, header saw cuts - no React, no three.js
  views.ts        preset camera directions
  sample.ts       built-in demo part
  index.css       all styling
test/             node --test suites
```

`src/dstv.ts` has no dependency on React or three.js, so it can be reused in a
CLI or test harness directly.

## Security posture

`contextIsolation` on, `nodeIntegration` off, `sandbox` on. The renderer reaches
the filesystem only through the `window.dstv` bridge in `preload.ts` — open
dialogs, open dropped paths, the recent list, the settings, save a PNG, app info, updates, and event
subscriptions for opened files, recent list changes, updates and menu commands; there is no `fs` or `ipcRenderer` on `window`. A CSP in `index.html` restricts script
and font sources to the bundle, so the page loads nothing from the internet. Only the main process goes online, to look for
new versions on GitHub; that can be turned off in the settings. External links open in the system browser rather than in an
Electron window.

## Desktop integration

- The app's header doubles as the title bar: drag the window by it. The system adds only
  its window buttons. On Windows and Linux there is no visible menu bar, but the
  shortcuts of the menu still work; macOS keeps its menu at the top of the screen.
- `.nc1`, `.nc` and `.dstv` are registered as file associations by the installer,
  so double-clicking a part opens it.
- Paths passed on the command line open on launch; a second launch hands its
  files to the running instance instead of opening a second window.
- The last 10 files and folders appear under the clock icon in the icon bar, below
  **Open parts** and **Open folder**. A folder is one entry. The list is kept in `recent.json` in
  the app's user data folder; an entry that no longer exists is removed when clicked.
- **Export PNG** (`Ctrl/Cmd+E`) writes the current 3D view.
- `Ctrl/Cmd+1` / `2` switch tabs; `Ctrl/Cmd+I`, `F`, `T`, `R` show the front
  left, front, top and right view. The other views have buttons above the model.
- The keyboard icon near the bottom of the icon bar lists every shortcut and what it does.
- The gear icon below it, or `Ctrl/Cmd+,`, opens the settings. **Appearance** is light, dark or
  system, which follows the operating system and is the default. It is kept in `settings.json`
  in the app's user data folder, or in the browser's local storage without the Electron shell.

## Updates

The installed Windows app looks for a newer [release](https://github.com/peter-marien/Dstv-viewer/releases)
when it starts, after the computer wakes, and every hour or at the interval chosen in the
settings. It downloads the new version and then shows a bar with **Restart now** and **Later**;
put off, it is installed when the app quits. A failed check is tried again three times and is
only mentioned in the settings. **Never** also skips the check at the start; **Check now** always
works. A version from before this feature has to be replaced by hand once.

The installer is not signed. Windows may warn when it is downloaded and run by hand, and an
update is checked against the release on GitHub, not against a certificate.

## Releasing a new version

`ci.yml` runs on every push and pull request to `main`: lint, tests, types, and building the
installer without publishing it. To release:

1. Push the changes to `main`.
2. On GitHub, open **Actions > Release > Run workflow** on `main` and enter `patch`, `minor`,
   `major` or a version such as `1.2.0`. It runs CI, raises the version, builds the installer,
   pushes the version commit and tag, and makes a draft release.
3. Edit the notes of the draft, which start as the list of commits, and publish it. Installed
   apps only see it from then on.

## Notes for packaging

`build/` is where electron-builder looks for icons. `icon.ico` is drawn from `icon.svg`. macOS
and Linux still need an `icon.icns` and a 512×512 `icon.png`, or they get the default Electron
icon. Only the Windows installer is released; the other platforms can be built by hand.
