Grand Line  |  Pauldhinakaran (Ashwin)
HTML, CSS and JavaScript edition

OPEN THE SITE

Extract the whole ZIP to one folder. Open index.html in a modern browser.
Keep the folders beside it. The voyage uses WebGL 2. The illustrated view
keeps the portfolio accessible if the browser cannot run 3D.

The site includes Three.js and the assets it needs. No package installation,
compilation, account or Internet connection is required for the portfolio.
Links to external sites and credits use the Internet.

If your browser restricts local files, run the following optional command
from PowerShell in the folder containing index.html, with Python 3 installed.

    python -m http.server 5173 --bind 127.0.0.1

Open http://127.0.0.1:5173/ and press Ctrl+C in PowerShell when done.

EDIT THE SITE

index.html             Home, navigation, sections, chart and credits
css/                   Layout, responsive rules, type and animations
js/portfolio.js        Navigation, arrival popups, tabs and controls
js/scene/course.js     Sailing path, turning and camera framing
js/scene/ship.js       Ship model, wind, flags and sails
js/scene/waves.js      Sea movement, buoyancy and wake history
js/scene/ocean.js      Sky, sea shaders, reflections, foam and spray
js/scene/islands.js    The six main islands and two side trips
js/scene/world.js      Three.js renderer, lighting and animation loop
work/                  Each project has an index.html and a live/ demo
js/project.js          Project artwork viewer
projects/              Artwork for project pages
models/                Ship model and attribution
vendor/                Three.js r180 and its license

Edit the HTML, CSS or JavaScript, save and reload. Project cards are in
index.html. The full stories are in the relevant work/ subfolders.

PUBLISH

Upload the contents of this folder to a static web host, keeping all
relative paths intact. The site works at a domain root or in a subfolder.

Online previews use models/thousand-sunny.glb and sky.png. Local file
previews use the same two assets encoded in offline/assets.js. If you
replace the model or sky later, update the offline copy too. The offline
folder may be omitted from the web host. Font files are embedded in
css/fonts.css for local viewing. Keep the font, model and library credits.
