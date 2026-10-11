STORE WALKTHROUGH - how to run it on your PC
=============================================

FOLDER LAYOUT (put all four files together in one folder)
  store-walkthrough/
    index.html     the page
    main.js        all the code (heavily commented)
    building.glb   YOUR model - copy it here from D:\grizz\Downloads\
    run.bat        double-click to start (optional)

RUN IT
  Option A (easiest): double-click run.bat. It starts a tiny web server and
  opens your browser at http://localhost:8000
  Option B: open a terminal IN this folder and run:
        python -m http.server 8000
     then open http://localhost:8000 in Chrome or Edge.
  Option C: VS Code -> install "Live Server" -> right-click index.html -> Open with Live Server.

  Stop the server with Ctrl+C in the terminal.

WHY A SERVER? Double-clicking index.html opens it as file://. Browsers block a
page from reading other files (like building.glb) and from loading ES modules
that way, for security. A local server makes it a normal http:// page.

NEEDS INTERNET the first time: three.js is loaded from a CDN (see index.html).

CONTROLS
  Click to start, WASD walk, Shift run, mouse look, Esc frees the mouse
  1-6 jump to a floor, R respawn, [ and ] make the player smaller/bigger
  Look at a shelf (it shows in the top-left), press E to rearrange its items:
    drag a product to an empty slot, or onto another product to swap.
    Shuffle / Reset shelf buttons, Done or E or Esc to go back to walking.
  Layouts are saved in your browser (localStorage), so they survive a refresh.
  To wipe a saved layout, change SAVE_KEY in main.js (e.g. 'store-layout-v2').

DECISIONS (and why)
  1. Plain three.js, no build tools: nothing to install, you can read every line.
  2. Raycasting instead of a physics engine: a ray down finds the floor, a ray
     forward finds walls. About 40 lines, easy to understand and debug.
  3. Scale: your floors are ~10.2 units apart, so the world is ~3x real size.
     The player is scaled to match (worldScale in main.js).
  4. Floor jump keys: I did not find stairs in the file, so 1-6 teleport you.
     Once you model stairs, walking up them already works (step-up logic).
  5. Furniture is walk-through for now (COLLIDE_WITH_FURNITURE = false).
  6. Glass simplified and no shadows, to keep it fast on your 6 GB RTX 4050.
  7. Walls are made double-sided so you cannot walk through a wall that only
     faces outward.
  8. Shelf slots are computed from your shelf model (board heights measured from
     the file) and converted with each shelf's own position/rotation, so you
     do not need to add markers in Blender yet. Later you can switch to
     named Empties for custom shelves.
  9. Items and slots are two lists pointing at each other; one function
     (place) changes who sits where and meshes glide to their target. This
     keeps swapping, shuffling and loading a save simple and bug-free.
 10. Edit mode is separate from walk mode, with a free cursor: dragging with
     the mouse while walking would fight mouse-look.

KNOWN LIMITS OF THIS FIRST VERSION
  - Desktop only (no touch controls).
  - building.glb is 46 MB; fine locally, too big to host as one page. Most of
    the weight is furniture meshes (for example a 143k-vertex text mesh in the
    checkout counter). Shrink it before sharing online.
  - Walls slide along world axes only, so slanted walls feel a bit sticky.
  - Products can only move within the shelf you are editing (not between shelves).
  - Products are fake placeholder shapes (boxes and cylinders); real models come later.

IF SOMETHING LOOKS WRONG
  - Black screen / "Could not load": building.glb is not in the folder, or you
    opened index.html by double-click instead of through the server.
  - Fall through the floor: press R, or lower FLOOR_Y / SPAWN in main.js.
  - Everything feels huge or tiny: press [ or ].
  - Stuck in a wall: press R.
