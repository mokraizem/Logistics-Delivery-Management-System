import type { ReactNode } from 'react';
import scene from '../scene/scene.module.css';

type Props = { className?: string };

/** The same rectangle again and again: windows, shelves, cartons. */
function grid(
  [x, y]: [number, number],
  [columns, rows]: [number, number],
  [dx, dy]: [number, number],
  [w, h]: [number, number],
  skip: (i: number) => boolean = () => false,
) {
  let d = '';
  for (let i = 0; i < columns * rows; i++)
    if (!skip(i))
      d += `M${x + (i % columns) * dx} ${y + Math.floor(i / columns) * dy}h${w}v${h}h-${w}z`;
  return d;
}

/** All of them stand on the ground at the lower edge of 520 by 330. */
const Plot = ({ className, children }: Props & { children: ReactNode }) => (
  <svg className={`${scene.parts} ${className}`} viewBox="0 0 520 330" aria-hidden="true">
    {children}
  </svg>
);

/** Someone at work, in the color of their job. */
const Person = ({ x, y = 330, part }: { x: number; y?: number; part: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path data-part="dark" d="M-7-26h6v26h-6zM1-26h6v26H1z" />
    <path data-part={part} d="M-9-54q9-5 18 0v30H-9zM-13-51h5v22h-5zM8-51h5v22H8z" />
    <circle data-part="skin" cy="-63" r="7.500" />
    <path data-part="dark" d="M-8-65q1-8 8-8t8 8z" />
  </g>
);

export const Palm = ({ x, high = 96 }: { x: number; high?: number }) => (
  <g transform={`translate(${x} ${330 - high})`}>
    <path data-part="roof" d={`M-3 0q4 ${high / 2}-2 ${high}h8Q7 ${high / 2} 3 0z`} />
    <path
      data-part="green"
      d="M0 2Q-16-14-36 4-20-8 0 2-22 2-28 24-14 6 0 2-6 12-4 30 4 14 0 2 6 10 14 28 14 10 0 2 20 0 30 22 26-2 0 2 18-14 36 0 18-20 0 2-4-16-18-20-6-10 0 2z"
    />
  </g>
);

/** The customer's shop: goods in the window, the order written at the counter. */
export const Shop = ({ className }: Props) => (
  <Plot className={className}>
    <Palm x={36} high={128} />
    <path data-part="wall" d="M84 70h330v260H84z" />
    <path data-part="shade" d="M388 70h26v260h-26z" />
    <path data-part="roof" d="M76 58h346v16H76z" />
    <path
      data-part="trim"
      d="M120 34h44v24h-44zM176 44h26v14h-26zM330 26h6v32h-6zM318 26h30v4h-30z"
    />
    <path data-part="glass" d={grid([108, 92], [5, 1], [56, 0], [38, 50])} />
    <path data-part="trim" d={grid([104, 144], [5, 1], [56, 0], [46, 5])} />
    <path data-part="line" d={`${grid([127, 92], [5, 1], [56, 0], [0, 50])}M108 112h262`} />
    <path data-part="band" d="M96 164h296v26H96z" />
    <path data-part="white" d="M116 174h64v6h-64zM188 174h34v6h-34z" />
    <path data-part="awning" d="M92 190h304l12 24H80z" />
    <path
      data-part="white"
      d="M130 190h38l-4 24h-42zM206 190h38v24h-40zM282 190h38l6 24h-42zM358 190h34l12 24h-40z"
    />
    <path data-part="glass" d="M104 222h170v82H104z" />
    <path data-part="door" d="M294 222h72v108h-72z" />
    <path data-part="glass" d="M302 230h56v64h-56z" />
    <path data-part="trim" d="M348 270h4v18h-4zM100 304h178v7H100z" />
    <path data-part="yellow" d="M118 280h26v24h-26zM206 284h22v20h-22z" />
    <path data-part="blue" d="M148 272h30v32h-30zM122 262h20v18h-20z" />
    <path data-part="pink" d="M182 288h20v16h-20zM154 256h20v16h-20z" />
    <path
      data-part="line"
      d="M131 280v24M163 272v32M217 284v20M192 288v16M104 262h170M330 222v108"
    />
    <path data-part="lamp" d="M240 232h22v5h-22zM318 212h24v5h-24z" />
    <path data-part="green" d="M424 330v-30q-14-10-2-24 14-12 24 2 8 12-6 22v30z" />
    <path data-part="trim" d="M420 312h26v18h-26z" />
    <Person x={476} part="blue" />
  </Plot>
);

/** The depot with its front taken off: racks full of goods, a forklift, and the dock. */
export const Depot = ({ className }: Props) => (
  <Plot className={className}>
    <path data-part="wall" d="M10 84h500v246H10z" />
    <path data-part="shade" d="M22 118h344v212H22z" />
    <path data-part="band" d="M0 58h520v34H0z" />
    <path data-part="white" d="M34 68l10 7-10 7zM50 68l10 7-10 7zM74 71h92v8H74z" />
    <path
      data-part="trim"
      d="M60 38h60v20H60zM140 46h30v12h-30zM300 30h50v28h-50zM420 42h40v16h-40z"
    />
    <path
      data-part="wire"
      d="M36 134v196M120 134v196M204 134v196M288 134v196M36 184h252M36 232h252M36 280h252"
    />
    <path data-part="yellow" d={grid([44, 158], [6, 4], [42, 48], [30, 26], (i) => i % 4 !== 0)} />
    <path data-part="blue" d={grid([44, 162], [6, 4], [42, 48], [32, 22], (i) => i % 4 !== 1)} />
    <path
      data-part="pink"
      d={grid([46, 164], [6, 4], [42, 48], [24, 20], (i) => i % 4 !== 2 || i === 14)}
    />
    <path data-part="white" d={grid([44, 160], [6, 4], [42, 48], [28, 24], (i) => i % 4 !== 3)} />
    <path data-part="lamp" d="M70 118h54v5H70zM180 118h54v5h-54zM296 118h54v5h-54z" />
    <path data-part="gate" d="M384 150h108v180H384z" />
    <path
      data-part="line"
      d="M384 170h108M384 190h108M384 210h108M384 230h108M384 250h108M384 270h108M384 290h108M384 310h108M24 92v26M500 92v238"
    />
    <path data-part="awning" d="M376 138h124v12H376z" />
    <path
      data-part="dark"
      d="M392 138h12l-8 12h-12zM420 138h12l-8 12h-12zM448 138h12l-8 12h-12zM476 138h12l-8 12h-12z"
    />
    <path
      data-part="yellow"
      d="M312 286h34v28h-34zM318 262h4v26h-4zM342 262h4v26h-4zM316 258h32v5h-32z"
    />
    <path data-part="dark" d="M304 252h5v66h-5zM282 314h26v4h-26z" />
    <circle data-part="dark" cx="320" cy="320" r="9" />
    <circle data-part="dark" cx="342" cy="321" r="8" />
    <Person x={332} y={304} part="blue" />
  </Plot>
);

/** The dispatcher's room, high over the road, with the day of every driver on the wall. */
export const Office = ({ className }: Props) => (
  <Plot className={className}>
    <path data-part="wall" d="M150 20h250v310H150z" />
    <path data-part="shade" d="M372 20h28v310h-28z" />
    <path data-part="roof" d="M142 10h266v12H142z" />
    <path
      data-part="trim"
      d="M190-14h5v24h-5zM210-4h40v14h-40zM330-10h34v20h-34zM346-24h3v14h-3z"
    />
    <path data-part="glass" d="M60 92h370v116H60z" />
    <path data-part="shade" d="M60 92h370v10H60z" />
    <path data-part="trim" d="M52 84h386v9H52zM52 208h386v11H52z" />
    <path data-part="dark" d="M84 112h218v78H84z" />
    <path
      data-part="yellow"
      d="M92 120h44v11H92zM188 120h52v11h-52zM116 154h38v11h-38zM246 171h46v11h-46z"
    />
    <path data-part="blue" d="M142 120h38v11h-38zM92 137h60v11H92zM210 154h64v11h-64z" />
    <path data-part="white" d="M160 137h42v11h-42zM92 171h34v11H92z" />
    <path data-part="pink" d="M212 137h30v11h-30zM136 171h40v11h-40z" />
    <path data-part="lamp" d="M232 114h3v74h-3z" />
    <Person x={334} y={208} part="yellow" />
    <path data-part="door" d="M362 176h54v7h-54zM368 183h5v25h-5zM406 183h5v25h-5z" />
    <path data-part="dark" d="M376 154h30v20h-30zM389 174h4v3h-4z" />
    <path data-part="glass" d={grid([170, 36], [6, 1], [32, 0], [20, 30])} />
    <path
      data-part="glass"
      d={grid([170, 232], [6, 2], [32, 36], [20, 24], (i) => i === 8 || i === 9)}
    />
    <path
      data-part="line"
      d={`${grid([170, 48], [6, 1], [32, 0], [20, 0])}M150 226h222M150 262h222M152 92v116M246 192v16M430 92v116`}
    />
    <path data-part="door" d="M232 276h52v54h-52z" />
    <path data-part="glass" d="M238 282h18v48h-18zM260 282h18v48h-18z" />
    <path data-part="awning" d="M222 266h72v9h-72z" />
    <Palm x={462} high={112} />
    <path data-part="green" d="M96 330q-4-26 16-26 8-12 20 0 16 2 12 26z" />
  </Plot>
);

/** The motorway with the metro over it, and a board that says what the phone of the customer says. */
export const Motorway = ({ className, board }: Props & { board: string }) => (
  <Plot className={className}>
    <path data-part="shade" d="M330 330V92l12-26V22l5-22 5 22v44l12 26v238z" />
    <path data-part="glass" d="M334 330V96l10-22h6l10 22v234zM418 330V150q34 26 42 180z" />
    <path
      data-part="line"
      d={`${grid([334, 110], [1, 10], [0, 22], [26, 0])}M347 74v256M418 190h22M418 230h32M418 270h38`}
    />
    <path data-part="wall" d="M0 178h520v18H0z" />
    <path data-part="shade" d="M0 190h520v7H0z" />
    <path
      data-part="wall"
      d="M70 196h34l-8 14v120H78V210zM278 196h34l-8 14v120h-18V210zM466 196h34l-8 14v120h-18V210z"
    />
    <path data-part="blue" d="M96 140h226q20 0 26 22v10H96z" />
    <path data-part="white" d="M96 162h252v10H96z" />
    <path
      data-part="dark"
      d={`${grid([104, 146], [6, 1], [34, 0], [26, 13])}M312 146h14q8 2 12 13h-26z`}
    />
    <path data-part="line" d="M166 140v32M240 140v32" />
    <path data-part="wire" d="M140 330V236M254 330V236" />
    <path data-part="band" d="M122 222h150v62H122z" />
    <path
      data-part="white"
      d="M128 228h138v2H128zM128 276h138v2H128zM128 228h2v50h-2zM264 228h2v50h-2z"
    />
    <text x="197" y="261" textAnchor="middle" data-part="white">
      {board}
    </text>
    <Palm x={34} high={104} />
    <Palm x={400} high={90} />
    <path data-part="wall" d="M0 314h520v5H0z" />
    <path data-part="trim" d={grid([10, 319], [13, 1], [40, 0], [5, 11])} />
  </Plot>
);

/** The house of whoever waits. */
export const Villa = ({ className }: Props) => (
  <Plot className={className}>
    <path data-part="wall" d="M60 150h380v180H60zM140 62h210v92H140z" />
    <path data-part="wall" d="M366 40h52v112h-52z" />
    <path data-part="shade" d="M412 150h28v180h-28zM328 62h22v88h-22zM404 40h14v110h-14z" />
    <path data-part="roof" d="M48 140h404v14H48zM130 50h230v14H130zM360 30h64v12h-64z" />
    <path
      data-part="glass"
      d="M374 54h10v64h-10zM390 54h10v64h-10zM164 84h44v44h-44zM226 84h84v44h-84z"
    />
    <path data-part="glass" d="M88 186h70v66H88zM326 186h62v66h-62z" />
    <path
      data-part="trim"
      d="M82 252h82v7H82zM320 252h74v7h-74zM158 128h56v6h-56zM220 128h96v6h-96z"
    />
    <path
      data-part="line"
      d="M123 186v66M88 219h70M357 186v66M326 219h62M186 84v44M268 84v44M226 106h84M60 290h140M286 290h126M366 128h52"
    />
    <path data-part="awning" d="M196 176h98v12h-98z" />
    <path data-part="door" d="M212 204h66v126h-66z" />
    <path data-part="lamp" d="M218 210h26v114h-26zM184 208h8v14h-8zM298 208h8v14h-8z" />
    <path data-part="trim" d="M200 322h90v8h-90z" />
    <path
      data-part="green"
      d="M66 330q-6-30 18-32 14-16 30 0 22 2 18 32zM330 330q-4-24 16-26 14-12 28 2 16 2 14 24z"
    />
    <Palm x={478} high={146} />
    <Person x={258} y={324} part="pink" />
  </Plot>
);
