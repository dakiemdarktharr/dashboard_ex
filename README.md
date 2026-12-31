# Mayfly Cargo

A loading dashboard for an overnight air cargo company that carries things that spoil: mangoes, tulips, tuna, strawberries, oysters, avocados, vaccines and pineapples.

**Mayfly Cargo is fictional.** The company, its flights, growers, shipments and figures were invented for this portfolio project.

## What you can do

- **Loading:** drag cargo into the cutaway plane, or click it. Keep the plane level, under 30 tonnes, and quick enough that nothing spoils. Release it and it takes off across the page.
- **Map:** scrub or play the night, and fly around the storm if the freight can take the extra hours.
- **Shipments:** filter, search and sort. Open a load to spin it and see how it will age.
- **Book a load:** add a shipment to tonight's flights.
- **Reports:** fourteen nights of freight as 3D stacks, with a CSV download.

## Run it

```
npm install
npm run dev        # http://localhost:5190
npm test           # the business rules, and the rules that decide when the browser walk has passed
npm run build      # dist/ for hosting, and mayfly-dashboard.html, one file that opens from disk
node tools/behaviour.mjs   # walks the running site with mouse, keyboard and touch
```

`tools/behaviour.mjs` and the other browser tools use a Chromium that Playwright has installed, or the one named in `CHROME`.

`node tools/behaviour.mjs storage flat` runs only those flows. Names are exact, and a wrong one stops the run before a browser opens and lists the right ones. The last lines say how many flows were selected, started, completed and failed, and how many checks were made. `LANES=1` runs one flow at a time, and `ANGLE=d3d11-warp` draws without a graphics card. Exit codes:

- 0: every selected flow finished, checked something and had no failed check
- 1: something failed, stopped or checked nothing
- 2: a name is wrong, so nothing was run
- 3: only `speed` was run. It measures frame rates and checks nothing, so it never counts as a pass

## How it is built

React, TypeScript, three.js and Vite. Every 3D model is made in code. One canvas covers the page, and each model stands on the HTML element it belongs to, so everything in 3D can also be reached with an ordinary button. Add `?flat` before the `#` to see the version for computers without 3D. A computer that is too slow for 3D gets a lighter drawing first, with fewer pixels and then no shadows, and this version if that is still under 5 frames a second.

There is no server. The shift is saved in the visitor's own browser, and checked when it is read back. The packed file has a content security policy that runs only its own script and blocks every network request. `vercel.json` sends matching headers for hosting `dist/`.

## Licences

Fonts: [Anybody](https://github.com/Etcetera-Type-Co/Anybody) and [Figtree](https://github.com/erikdkennedy/figtree), SIL Open Font License. three.js, React, topojson-client and world-atlas: MIT and ISC. Map outlines: Natural Earth, public domain.
