`office3d.js` is the source of the 3D desk on the home page. To rebuild it:

    npm i three esbuild
    npx esbuild src/office3d.js --bundle --minify --format=esm --outfile=assets/office3d.js
