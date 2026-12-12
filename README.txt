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

PHONE / TABLET
  Open the page on the phone through your PC's address instead of localhost
  (same Wi-Fi): find your PC's IPv4 address with `ipconfig`, then on the phone open
  http://YOUR-IP:8000 . Tap to start, landscape works best.
  Left circle = joystick (push to the edge to run). Drag anywhere else to look.
  Aim the centre dot at a product / shelf / counter / machine, then tap:
    Use (= E)   Grab (= F)   Drink (= Q)   Put back (= X)   Jump (= Space)
  Floors 1-6 (number keys) and respawn (R) are keyboard-only for now.
  Fullscreen/landscape lock is requested on tap where the browser allows it.

MODEL: your updated file is building_1.glb. Rename it to building.glb and put it
  in this folder (replacing the old one). It is ~91 MB: fine locally, far too big to
  host or open on a phone. Before sharing, shrink the textures (40 images) in Blender
  or with the free `gltf-transform` tool.

LEVEL 1 (the floor with the half-floor you added)
  East half  = AURUM boutique (jewellery.js): dark marble, brass, warm spotlights,
               six lit display cases, backlit wall niches, a sofa lounge, glass partition
               with a doorway into the waiting lounge.
  West half  = premium WAITING LOUNGE (also jewellery.js): your floating bookshelf and
               premium podium stay where you put them; added: two seating groups
               (sofas + armchairs + marble tables), four glass-top "show tables" with
               jewellery, a concierge desk with a welcome sign, a refreshment console,
               a pamphlet wall rack, two brochure stands, brochures and catalogues on
               the tables, plants, pendant lights and a large artwork.
  Look at any piece of jewellery: its name, metal and price show.
  Because your slab has a big gap in this half (the old stair opening), we lay our own
  floor over the whole west half and cut the elevator shaft out of it.

ELEVATOR (north-west corner, where the stairs were)
  A real moving glass-sided car with sliding doors on the ground floor and on level 1.
  Look at it, press E:  outside + car elsewhere = call it; car here = open the doors;
  inside the car = doors close, it carries you to the other floor, doors open.
  Key 2 teleports to the lounge too. Two leftover stair objects (a pole and a bar,
  Cylinder.002 and Cube.059) stood where the shaft is, so they are hidden (HIDE list
  in main.js; remove a name to get it back).
  Layout numbers (x -10..10, z -17..19, floor 10.4) come from your model. If something
  overlaps your walls, tweak the numbers at the top of jewellery.js.

CONTROLS
  Click to start, WASD walk, Shift run, mouse look, Esc frees the mouse
  1-6 jump to a floor, R respawn, [ and ] make the player smaller/bigger
  Look at a shelf (it shows in the top-left), press E to rearrange its items:
    drag a product to an empty slot, or onto another product to swap.
    Shuffle / Reset shelf buttons, Done or E or Esc to go back to walking.
  SHOPPING: look at a product (name + price show top-left), F puts it in your
    basket (bottom-right of the screen). X puts the last item back on its shelf.
    Walk to the checkout counter, look at it, press E: the cashier screen lists
    your basket. "Take out" returns an item to its shelf, "Pay" gives a receipt,
    "Restock store" resets every product to its starting place.
  MOVEMENT: WASD or arrow keys (left/right arrows turn), Space jumps.
  VENDING MACHINE (the two on the back wall): look at it, E opens the buy panel.
    Pick a drink: the machine lights up, the can drops into the tray with a
    clunk. Look at the can, F to grab it, Q to drink it for a short power-up:
    Cola/Coffee = speed, Orange juice = moon jump, Energy = both, Mystery = random.
    Drinks cost wallet money (the checkout uses the same wallet, START_WALLET).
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
 13. Vending: DRINKS table in main.js (prices, colours, effects). Can start/end
     positions are read from the machine model (VM_COLS, VM_ROWS, VM_TRAY).
     If a can lands in the wrong spot, change VM_TRAY.
17. Lounge/elevator: every piece of furniture is a few boxes + cylinders, but the
     look comes from the same five rules (dark palette, brass, warm light, gloss,
     space). The elevator is a real moving object: tween() animates doors and car,
     and the player is carried by copying the car's height every frame.
16. Jewellery: separate file (jewellery.js) so main.js stays readable. Premium =
     dark palette + brass + warm light pools + glossy floor + empty space. A lift
     (fade, move, fade) instead of stairs: your upper floors have no stairs and
     a lift is faster and looks premium.
15. Touch: the buttons dispatch the same key events as the keyboard, so the game
     logic exists once. Phones have no mouse capture (pointer lock), so touch
     mode skips it. The joystick gives an amount (0 to 1), so half-pushed = slower.
14. Jump: launch speed = sqrt(2 * gravity * height). Arrow keys turn because
     mouse-look needs a mouse; this also works on a laptop touchpad.
11. Basket: a list of item numbers. Picking up frees the slot and hides the
     mesh; putting back finds a free slot on the item's own shelf. The held
     basket is drawn in a second scene on top of the world so it never clips
     into walls. Prices come from PRODUCTS in main.js (CURRENCY sets the symbol).
12. Checkout is a normal HTML panel with a free cursor, like edit mode.
10. Edit mode is separate from walk mode, with a free cursor: dragging with
     the mouse while walking would fight mouse-look.

KNOWN LIMITS OF THIS FIRST VERSION
  - Desktop only (no touch controls).
  - building.glb is 46 MB; fine locally, too big to host as one page. Most of
    the weight is furniture meshes (for example a 143k-vertex text mesh in the
    checkout counter). Shrink it before sharing online.
  - Walls slide along world axes only, so slanted walls feel a bit sticky.
  - Bought items stay off the shelves until you press Restock (or refresh).
  - The checkout is a screen panel, not 3D items laid out on the counter yet.
  - Products can only move within the shelf you are editing (not between shelves).
  - Products are fake placeholder shapes (boxes and cylinders); real models come later.

IF SOMETHING LOOKS WRONG
  - Black screen / "Could not load": building.glb is not in the folder, or you
    opened index.html by double-click instead of through the server.
  - Fall through the floor: press R, or lower FLOOR_Y / SPAWN in main.js.
  - Everything feels huge or tiny: press [ or ].
  - Stuck in a wall: press R.
