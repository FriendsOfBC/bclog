const esbuild = require("esbuild");

const BANNER = `// ==UserScript==
// @name BC Activity Logger
// @namespace https://www.bondageprojects.com/
// @version 1.0.0
// @description Panel to see all activity in a BC room, even if hidden
// @author 
// @match https://bondageprojects.elementfx.com/*
// @match https://www.bondageprojects.elementfx.com/*
// @match https://bondage-europe.com/*
// @match https://www.bondage-europe.com/*
// @match https://www.bondageeurope.com/
// @match http://localhost:*/*
// @grant none
// @run-at document-end
// ==/UserScript==

`;

esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  sourcemap: true,
  minify: true,
  banner: {
    js: BANNER,
  },
  outfile: 'out/bclog.user.js',
})
