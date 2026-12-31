// The courses' posters, for the card they're picked from (main.js): cut-paper pictures, one for each course, as SVG
// (200 wide, from -30 at the top to 250; the name goes over what's above 65). Chuck himself is a symbol in index.html, #chuck.
const him = (x, y, size, turn = 0, flip = false) => `<g transform="translate(${x} ${y}) rotate(${turn})${flip ? ' scale(-1 1)' : ''}"><use href="#chuck" x="${-size / 2}" y="${-size}" width="${size}" height="${size * 1.085}"/></g>`;
const shape = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, colour, wide, more = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${wide}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
// A fir, its foot at (x, y), the light on its right; snow: on its boughs.
const fir = (x, y, h, dark, light, snow = '#fff') => [0, 1, 2].map((i) => { const t = y - h * (0.08 + i * 0.26), w = h * (0.3 - i * 0.065), u = h * 0.42; return shape(`M${x - w} ${t}L${x} ${t - u}L${x + w} ${t}Q${x} ${t + h * 0.05} ${x - w} ${t}Z`, dark) + shape(`M${x} ${t - u}L${x + w} ${t}Q${x + w * 0.5} ${t + h * 0.03} ${x + w * 0.1} ${t}Z`, light) + (snow ? shape(`M${x} ${t - u}l${w * 0.42} ${u * 0.42}l${-w * 0.2} ${-u * 0.06}l${-w * 0.16} ${u * 0.12}l${-w * 0.24} ${-u * 0.1}l${-w * 0.24} ${u * 0.04}Z`, snow) : ''); }).join('');
// A peak: its top, how far it spreads, down to y; the light on its right, its snow running down in tongues.
const peak = (x, top, left, right, y, rock, lit, snow, shade) => { const h = y - top, s = h * 0.45, L = (k) => x - left * k, Q = (k) => x + right * k; return shape(`M${x - left} ${y}L${x} ${top}L${x + right} ${y}Z`, rock) + shape(`M${x} ${top}L${x + right} ${y}H${x + right * 0.12}L${x - left * 0.06} ${top + h * 0.55}Z`, lit) + shape(`M${x} ${top}L${L(s / h)} ${top + s}l${left * 0.11} ${-h * 0.09}l${left * 0.07} ${h * 0.16}L${x - left * 0.04} ${top + s * 0.8}Z`, shade) + shape(`M${x} ${top}L${Q(s / h)} ${top + s}l${-right * 0.12} ${-h * 0.05}l${-right * 0.06} ${h * 0.13}l${-right * 0.12} ${-h * 0.16}L${x - left * 0.04} ${top + s * 0.8}Z`, snow); };
const stars = (list) => list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('');

const ART = {
  'apex-line': () => shape('M0-30H200V250H0Z', '#70d7ee') + '<circle cx="143" cy="102" r="32" fill="#ffef98"/>'
    + peak(36, 88, 63, 83, 187, '#264579', '#4a79ad', '#fff', '#acd8ef') + peak(174, 112, 64, 60, 182, '#264579', '#4a79ad', '#fff', '#acd8ef')
    + shape('M0 145Q96 181 200 140V250H0Z', '#eefaff') + fir(182, 173, 45, '#133665', '#285588') + fir(14, 172, 29, '#133665', '#285588')
    + shape('M0 236Q68 227 104 188L125 194L140 250H0Z', '#a2d8f2') + shape('M0 236Q68 227 104 188L125 194Q77 241 0 250Z', '#fff')
    + line('M37 237Q80 223 108 193', '#58bcea', 3) + line('M83 197V153M135 211V167', '#16345e', 3)
    + shape('M82 152L53 145L60 158L53 165L82 172ZM136 166L165 159L158 172L165 179L136 186Z', '#ff503b')
    + line('M90 181Q101 152 117 143', '#fff', 3, 'stroke-dasharray="1 7"') + him(149, 148, 54, 29),
  // The wide open face, first thing in the morning, and the one big jump.
  'curmudgeon-run': () => shape('M0-30H200V250H0Z', '#f6b73c') + '<circle cx="152" cy="92" r="27" fill="#fff3cf"/>'
    + peak(52, 84, 80, 70, 190, '#a8485f', '#d2685f', '#fff6e3', '#e9b9a7') + peak(176, 112, 60, 60, 190, '#a8485f', '#d2685f', '#fff6e3', '#e9b9a7')
    + shape('M0 158Q60 142 112 160T200 168V250H0Z', '#fffaf0') + shape('M0 158Q34 149 62 150Q30 190 34 250H0Z', '#f1d3bd')
    + fir(14, 186, 34, '#4a1f3f', '#6f3152') + fir(33, 178, 24, '#4a1f3f', '#6f3152') + fir(190, 192, 30, '#4a1f3f', '#6f3152')
    + shape('M58 226Q84 224 104 202L128 205L134 232Q96 240 58 226Z', '#f1d3bd') + shape('M58 226Q84 224 104 202L128 205Q110 226 92 232Q70 232 58 226Z', '#ffffff')
    + line('M20 246Q62 236 100 206', '#e3b9a2', 2) + line('M27 249Q66 240 106 208', '#e3b9a2', 2) + line('M112 200Q124 184 138 178', '#fff', 2.5, 'stroke-dasharray="1 7"') + him(152, 188, 46, 14),
  // Between the cliffs, off a rock, into the powder.
  'grumble-gulch': () => shape('M0-30H200V250H0Z', '#7cc4c9') + peak(104, 74, 66, 70, 190, '#4d8a97', '#66a5ae', '#f4fbfb', '#bfe0e2')
    + shape('M52 150Q100 138 148 150L170 250H30Z', '#f7fcfc') + shape('M52 150Q74 145 88 144Q62 190 70 250H30Z', '#cfe6ea') + shape('M92 146Q104 170 96 198Q88 226 112 250H132Q108 222 116 196Q124 168 108 145Z', '#a6dbe6')
    + shape('M0 64L22 74L30 98L48 112L46 142L62 158L52 190L66 214L58 250H0Z', '#4b2c4a') + shape('M22 74L30 98L48 112L46 142L62 158L52 190L66 214L58 250H44L50 216L36 190L46 160L30 144L32 116L16 100Z', '#7a4a66') + shape('M0 64L22 74L30 98L12 88L0 90ZM30 98L48 112L46 118L28 108ZM46 142L62 158L58 164L44 154Z', '#fff')
    + shape('M200 78L176 88L168 116L150 126L156 152L140 166L150 196L136 216L146 250H200Z', '#3a213d') + shape('M200 78L176 88L168 116L184 104L200 102ZM168 116L150 126L152 134L170 126ZM156 152L140 166L144 174L160 164ZM150 196L136 216L142 222L154 206Z', '#e4f3f5')
    + fir(188, 84, 36, '#1f4b52', '#2f6a6d')
    + line('M140 166Q112 168 100 190', '#fff', 2.5, 'stroke-dasharray="1 7"') + him(92, 212, 44, 18) + shape('M66 236q8-14 16-6q6-10 14 0q10-10 16 2q10-4 12 8Z', '#fff'),
  // Cliffs right across it, one way through, and him going the other.
  'the-bad-idea': () => shape('M0-30H200V250H0Z', '#f4d93a') + shape('M0 250L22 150L58 92L96 66L128 84L158 118L186 170L200 250Z', '#fffdf2') + shape('M0 250L22 150L58 92L96 66L84 110L92 150L60 250Z', '#e3d9b4')
    + shape('M22 150L34 128L52 134L70 128L74 160L68 178L44 172L18 176ZM90 134L112 126L134 132L152 124L164 132L176 154L172 176L148 170L126 178L100 172L88 180L86 158Z', '#2f2a35') + shape('M34 128L52 134L50 172L44 172L40 146ZM112 126L134 132L132 175L126 178L122 150ZM152 124L164 132L166 174L148 170L156 148Z', '#57505f')
    + shape('M22 150L34 128L52 134L70 128L71 134L52 141L35 136ZM90 134L112 126L134 132L152 124L164 132L167 138L152 131L134 140L112 133L89 142Z', '#fffdf2')
    + shape('M8 222L36 210L60 218L84 208L88 236L50 232L4 244ZM116 214L146 206L188 216L196 240L160 232L120 240Z', '#2f2a35') + shape('M36 210L60 218L58 233L50 232ZM146 206L188 216L190 238L160 232Z', '#57505f') + shape('M8 222L36 210L60 218L84 208L85 214L60 225L37 217L7 229ZM116 214L146 206L188 216L190 222L146 213L116 221Z', '#fffdf2')
    + line('M79 122Q82 160 76 196Q80 222 102 244', '#d3242f', 2.5, 'stroke-dasharray="1 7"') + line('M81 124V104', '#23202b', 1.8) + shape('M81 104L95 109L81 114Z', '#d3242f')
    + line('M118 124Q128 104 142 108', '#23202b', 2, 'stroke-dasharray="1 6"') + him(152, 122, 42, 24),
  // A knife-edge, a glacier, a tunnel through the ice; and the snow above it about to come down.
  'the-groaner': () => shape('M0-30H200V250H0Z', '#123b52') + stars([[24, 86, 1], [52, 104, 1.4], [178, 88, 1.2], [150, 112, 1], [92, 90, 0.9]]) + '<circle cx="164" cy="98" r="15" fill="#d9f2f1"/><circle cx="157" cy="94" r="14" fill="#123b52"/>'
    + peak(78, 82, 96, 84, 200, '#1c5a75', '#2f7f98', '#e9f8f8', '#9fd0dc')
    + shape('M0 178L18 150L34 160L50 134L74 146L96 130L122 144L146 132L166 150L184 140L200 156V250H0Z', '#7fcbdc') + shape('M18 150L34 160L30 250H0V178ZM50 134L74 146L70 250H48ZM96 130L122 144L118 250H92ZM146 132L166 150L166 250H142Z', '#a9e0ea') + shape('M34 160L50 134L52 142L40 168ZM122 144L146 132L146 140L128 154ZM184 140L200 156V166L186 150Z', '#eafafb')
    + shape('M62 250V206Q64 166 104 166T146 206V250Z', '#0e4a68') + shape('M74 250V210Q76 178 104 178T134 210V250Z', '#0a3047') + shape('M84 250V214Q88 192 104 192T124 214V250Z', '#ffd98a')
    + ['76 184 3 18', '88 176 3 22', '101 174 3.5 16', '115 176 3 24', '128 183 3 17'].map((q) => { const [x, y, w, h] = q.split(' ').map(Number); return shape(`M${x - w} ${y}h${2 * w}l${-w} ${h}Z`, '#d8f4f8'); }).join('')
    + shape('M0 236Q50 220 104 228T200 232V250H0Z', '#f3fcfc') + shape('M0 236Q26 228 50 225L40 250H0Z', '#bfe0e8')
    + shape('M200 150Q158 142 150 156Q148 166 160 168Q168 180 200 178Z', '#fff') + shape('M150 156Q148 166 160 168Q168 180 200 178V170Q172 170 166 160Q156 160 150 156Z', '#b9dce6') + line('M176 146l4 9l-5 6l5 8', '#123b52', 1.8) + him(104, 240, 40, 4),
  // Banked all the way: a ribbon thrown down the hill.
  'the-bobbin': () => shape('M0-30H200V250H0Z', '#ef7a52') + peak(150, 82, 90, 70, 160, '#b9434a', '#d9584d', '#ffe9d6', '#f2b8a0') + peak(40, 96, 60, 80, 160, '#b9434a', '#d9584d', '#ffe9d6', '#f2b8a0')
    + shape('M0 148Q100 124 200 148V250H0Z', '#fff4e8') + shape('M0 148Q34 140 60 137Q36 190 60 250H0Z', '#f6d3bf')
    + [['#c75a4c', 0, 6], ['#8fd0e0', 0, 0], ['#d7f0f4', 0, -3.5]].map(([c, x, y], i) => line('M96 136Q150 142 146 156T70 172T58 194T150 212T176 250', c, 0, `transform="translate(${x} ${y})" style="stroke-width:${[26, 25, 13][i]}px"`)).join('')
    + line('M96 133Q144 140 140 153T68 168T60 188T148 206T170 250', '#fff', 3) + fir(22, 178, 32, '#5a2242', '#86355a') + fir(182, 176, 28, '#5a2242', '#86355a') + fir(118, 190, 20, '#5a2242', '#86355a') + fir(26, 238, 40, '#5a2242', '#86355a') + fir(104, 246, 30, '#5a2242', '#86355a')
    + him(142, 222, 42, 16),
  // Candy canes for rails.
  'candy-cane-park': () => shape('M0-30H200V250H0Z', '#f79bb0') + '<circle cx="44" cy="104" r="20" fill="#ffe3e6"/>' + peak(140, 88, 90, 80, 176, '#c9567c', '#e0718f', '#fff', '#f8cbd6')
    + shape('M0 162Q90 146 200 166V250H0Z', '#fff') + shape('M0 162Q30 156 52 155Q40 196 58 250H0Z', '#fbd9e0') + shape('M18 236Q40 232 54 214L76 216L82 240Z', '#fbd9e0') + shape('M18 236Q40 232 54 214L76 216Q60 238 18 236Z', '#fff')
    + line('M112 238V214M176 214V184', '#7b2d5e', 4) + line('M84 220L176 180Q192 172 188 160Q182 148 172 158', '#fff', 11) + line('M84 220L176 180Q192 172 188 160Q182 148 172 158', '#d8263b', 11, 'stroke-dasharray="8 9" stroke-linecap="butt" style="stroke-linecap:butt"')
    + fir(16, 184, 30, '#24705a', '#37936f') + fir(66, 170, 20, '#24705a', '#37936f')
    + line('M46 206Q62 176 92 178', '#d8263b', 2.5, 'stroke-dasharray="1 7"') + him(122, 206, 46, -20),
  // The half pipe, lit up at night.
  'neon-gully': () => shape('M0-30H200V250H0Z', '#1d1146') + stars([[20, 92, 1.3], [44, 110, 0.9], [70, 86, 1], [180, 100, 1.4], [158, 82, 1], [128, 94, 0.8], [190, 126, 0.9]])
    + peak(100, 98, 56, 60, 156, '#38246f', '#4b318c', '#cbb8ff', '#8f7ad6')
    + shape('M0 128L84 152H116L200 128V250H0Z', '#4a3aa6')
    // (Looking up it: a wall either side, curving down to the floor.)
    + shape('M0 156L84 157Q84 171 93 172L58 250H0Z', '#7f6fe2') + shape('M0 156L84 157Q84 165 87 168L0 226Z', '#5d4cc4') + shape('M200 156L116 157Q116 171 107 172L142 250H200Z', '#a99bf4') + shape('M200 156L116 157Q116 165 113 168L200 226Z', '#8778e6')
    + shape('M93 172H107L142 250H58Z', '#e4deff')
    + line('M0 156L84 157', '#ff3fa4', 5) + line('M200 156L116 157', '#26e0e6', 5) + line('M0 191L85.5 164M0 226L87 168', '#ff3fa4', 1.8, 'opacity=".8"') + line('M200 191L114.5 164M200 226L113 168', '#26e0e6', 1.8, 'opacity=".8"') + line('M84 157Q84 172 100 172T116 157', '#ffe14d', 2.5)
    + line('M66 240Q22 176 48 138Q66 112 92 124', '#fff', 2.5, 'stroke-dasharray="1 8"') + him(116, 122, 52, 158),
  // Seven Hoos, one gate.
  'the-hootenanny': () => { const hoo = (x, y, c, d, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">` + line('M-11 0H9q4 0 5-3', d, 2.6) + shape('M-7-1Q-8-17 0-17T7-1Z', c) + shape('M0-17Q7-17 7-1H1Z', d, 'opacity=".55"') + '<circle cx="0" cy="-21" r="5.5" fill="#ffd9b8"/>' + shape('M-6-23Q-3-40 9-41Q3-34 6-23Z', c) + '<circle cx="9" cy="-41" r="2.6" fill="#fff"/>' + line('M5-10L12 0M-5-10L-12 0', '#3a2146', 1.3) + '</g>'; return shape('M0-30H200V250H0Z', '#3f9fd0') + shape('M0 118q14-14 30-6q12-16 30-2q16-4 20 8H0ZM132 100q10-12 24-5q14-12 26 2q14-2 18 8H128Z', '#d9f1fb')
    + peak(100, 92, 96, 100, 182, '#2a6d9d', '#3a86b5', '#fff', '#c3e2f2') + shape('M0 172Q100 150 200 172V250H0Z', '#fff') + shape('M0 172Q24 166 44 163Q30 200 52 250H0Z', '#d3e9f4')
    + line('M34 222V148M166 222V148', '#f08a24', 5) + shape('M30 146H170V168H30Z', '#c5202f') + shape('M30 146H170V150H30ZM30 164H170V168H30Z', '#ffd45e') + [0, 1, 2, 3, 4, 5, 6].map((i) => shape(`M${40 + i * 18} 153h12l-6 9Z`, '#fff')).join('')
    + hoo(46, 206, '#f2b33d', '#c27a12', 0.85) + hoo(74, 200, '#d8405a', '#8d1b3c', 0.8) + hoo(126, 200, '#38a37c', '#1c6650', 0.8) + hoo(154, 206, '#8a5bc4', '#553083', 0.85) + hoo(34, 238, '#e76f2e', '#9c3f10', 1.1) + hoo(170, 238, '#2f7fd0', '#174b86', 1.1) + him(102, 240, 54, 0); },
  // It's behind him.
  'the-big-whoomph': () => { const puff = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`, under = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f3b9a4"/>`, P = [[14, 146, 30], [44, 118, 30], [84, 100, 30], [122, 106, 28], [158, 122, 30], [190, 146, 28], [60, 148, 32], [108, 140, 34], [150, 158, 26], [26, 176, 24], [84, 176, 24], [126, 180, 20]];
    return shape('M0-30H200V250H0Z', '#cf2f33') + peak(150, 74, 80, 70, 190, '#8e1c2f', '#a92734', '#ffd9c4', '#d9796a') + shape('M0 250V178Q60 160 200 214V250Z', '#ffeadb') + P.map(([x, y, r]) => under(x - 3, y + 6, r)).join('') + P.map(([x, y, r]) => puff(x, y, r)).join('') + [[44, 126, 24, 28], [104, 118, 26, 26], [158, 132, 22, 24], [72, 158, 22, 22], [122, 162, 20, 20]].map(([x, y, r]) => `<path d="M${x - r} ${y}A${r} ${r} 0 0 0 ${x + r} ${y}A${r * 1.25} ${r * 1.25} 0 0 1 ${x - r} ${y}Z" fill="#f8d0bf" transform="rotate(38 ${x} ${y})"/>`).join('')
    + shape('M0 250V196Q50 190 90 200Q150 214 200 244V250Z', '#fff7ef') + [[70, 214, 7], [112, 206, 5], [40, 220, 5], [96, 226, 4]].map(([x, y, r]) => under(x, y + 2, r) + puff(x, y, r)).join('') + line('M96 222L122 229M90 232L118 239', '#f3b9a4', 2.5) + him(148, 238, 48, 18); },
  // Off the end of the torches, into the dark; and the sky comes alive.
  'last-light': () => { const veil = (x, y, w, h, c, o) => shape(`M${x} ${y}Q${x + w * 0.25} ${y - 9} ${x + w * 0.5} ${y}T${x + w} ${y - 4}L${x + w * 1.06} ${y - h * 0.8}Q${x + w * 0.75} ${y - h * 1.05} ${x + w * 0.52} ${y - h * 0.86}T${x + w * 0.04} ${y - h}Z`, c, `opacity="${o}"`);
    const torch = (x, y, k) => line(`M${x} ${y}V${y - 15 * k}`, '#3a2018', 2.2 * k) + `<circle cx="${x}" cy="${y - 20 * k}" r="${11 * k}" fill="#ff9a2e" opacity=".28"/>` + shape(`M${x - 4 * k} ${y - 16 * k}Q${x - 6 * k} ${y - 22 * k} ${x} ${y - 30 * k}Q${x + 6 * k} ${y - 22 * k} ${x + 4 * k} ${y - 16 * k}Z`, '#ff8a1f') + shape(`M${x - 2 * k} ${y - 16 * k}Q${x - 3 * k} ${y - 20 * k} ${x} ${y - 24 * k}Q${x + 3 * k} ${y - 20 * k} ${x + 2 * k} ${y - 16 * k}Z`, '#ffe08a');
    return shape('M0-30H200V250H0Z', '#0b1033') + veil(-8, 128, 150, 62, '#6a35c9', 0.75) + veil(-4, 130, 140, 34, '#23c48e', 0.9) + veil(70, 108, 150, 52, '#8a44dd', 0.6) + veil(78, 110, 140, 27, '#4be3a4', 0.85) + stars([[22, 82, 1.1], [60, 72, 0.9], [118, 74, 1.2], [182, 70, 1], [150, 84, 0.8]])
    + peak(46, 118, 60, 56, 200, '#152a55', '#1d3b6b', '#7fd9c0', '#3c7f96') + peak(150, 108, 66, 66, 200, '#152a55', '#1d3b6b', '#7fd9c0', '#3c7f96')
    + shape('M60 250Q110 196 200 190V250Z', '#9be3d0') + shape('M60 250Q110 196 200 190V200Q130 206 96 250Z', '#d8fff0') + torch(160, 208, 0.45) + torch(140, 220, 0.6) + torch(170, 238, 0.8)
    + shape('M0 172Q34 166 62 178L70 186L62 192L66 206L56 214L60 250H0Z', '#10183c') + shape('M0 172Q34 166 62 178L70 186Q36 180 0 188Z', '#ffc27a') + torch(16, 172, 0.95) + torch(50, 175, 0.95)
    + shape('M104 176L196 140V216Z', '#fff1bd', 'opacity=".34"') + him(94, 200, 46, 10) + '<circle cx="103" cy="163" r="4.2" fill="#fff6cf"/>'; },
  // The giant, his head off and after him; and a bauble swinging over the pair of them.
  'the-rigmarole': () => { const round = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><path d="M${x + r * 0.35} ${y - r * 0.937}A${r} ${r} 0 1 1 ${x - r * 0.937} ${y + r * 0.35}A${r * 1.12} ${r * 1.12} 0 0 0 ${x + r * 0.35} ${y - r * 0.937}Z" fill="#c3e9de"/>`, coal = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0b3c40"/>`;
    return shape('M0-30H200V250H0Z', '#23a08c') + peak(36, 128, 56, 60, 210, '#0f6f66', '#1d887c', '#fff', '#c3e9de') + shape('M0 196Q90 168 200 186V250H0Z', '#fff') + shape('M0 196Q60 178 110 176Q60 206 40 250H0Z', '#d3f0e7')
    + line('M112 128L84 112M84 112L76 116M84 112L82 102M184 128L198 108', '#5b3a2c', 3.4) + round(148, 128, 25) + round(148, 172, 34) + shape('M130 204V180A18 18 0 0 1 166 180V204Z', '#0f6f66') + shape('M126 110Q148 122 170 110L172 118Q148 131 124 118Z', '#d8262c') + shape('M130 118L122 142L132 145L138 121Z', '#b01c26') + coal(146, 130, 2.8) + coal(146, 141, 2.8)
    + line('M30-30L58 88', '#0b4a4c', 2.6) + '<g transform="translate(61 104) rotate(-13)">' + '<circle r="17" fill="#d8262c"/>' + shape('M-16.4-4.500L-10 2L-4-4.500L2 2L8-4.500L16.4-4.500L16.4 5L-16.4 5Z', '#ffd258') + shape('M-4.500-21H4.500V-15.500H-4.500Z', '#ffd258') + '</g>'
    + '<g transform="translate(92 196) rotate(-24)">' + round(0, 0, 25) + coal(-9, -7, 3) + coal(8, -8, 3) + shape('M-2-1L-27 6L-1 6Z', '#ff7a1a') + [[-10, 12], [-3, 15], [5, 15], [12, 11]].map(([x, y]) => coal(x, y, 1.9)).join('') + '</g>'
    + line('M120 176L136 164M122 190L138 182', '#c3e9de', 3) + him(44, 236, 50, 12); },
  // A wall of snow coming over on one side of him, a dead tree on the other.
  tumbledown: () => { const block = (x, y, r, a) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${r})">` + shape('M-1-.6L.3-1L1-.2L.7.8L-.6 1Z', '#fff') + shape('M-1-.6L-.6 1L.7.8L.1.1Z', '#c9bdf0') + '</g>';
    const branch = (x, y, dx, dy) => line(`M${x} ${y}l${dx} ${dy}`, '#3c2a45', 2.6);
    return shape('M0-30H200V250H0Z', '#8d63d2') + '<circle cx="118" cy="112" r="25" fill="#ffd98a"/>' + peak(104, 122, 64, 62, 210, '#6a45b0', '#7f59c6', '#fff', '#d9cdf7')
    + shape('M0 188Q100 170 200 190V250H0Z', '#fff') + shape('M0 188Q60 176 100 178Q60 205 50 250H0Z', '#dcd2f8')
    + '<g transform="translate(6 236) rotate(24)">' + shape('M-34-128L-22-136L-6-131L10-138L26-132V0H-34Z', '#fff') + shape('M-34-128L-22-136L-20 0H-34Z', '#c9bdf0') + ['M-20-104Q4-110 26-102', 'M-20-82Q4-76 26-84', 'M-20-56Q4-62 26-54'].map((d) => line(d, '#c9bdf0', 3)).join('') + line('M-20-24L-8-30L0-20L10-29L18-19L26-25', '#4b2f8f', 3.4) + '</g>'
    + '<g transform="translate(196 214) rotate(-40)">' + shape('M-8 0L-3-128L3-128L8 0Z', '#5a4163') + shape('M-6.6-34L6.6-34L6-46L-6-46Z', '#ff7a1a') + branch(-3, -62, -18, -12) + branch(4, -74, 19, -13) + branch(-2, -90, -14, -10) + branch(3, -100, 13, -9) + '</g>'
    + block(72, 190, 7, 20) + block(56, 206, 5, 60) + block(82, 214, 4, -30) + block(66, 224, 8, 10) + him(112, 214, 50, 8); },
};
// The picture for a course (one it doesn't know gets Curmudgeon Run's).
export const poster = (id) => `<svg viewBox="0 -30 200 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${(ART[id] ?? ART['curmudgeon-run'])()}</svg>`;
// A medal on its ribbon (3 gold, 2 silver, 1 bronze).
export const medal = (n) => { const [face, dark, rim] = [[], ['#d08a55', '#a9643a', '#8a4c29'], ['#d5dde6', '#a9b6c4', '#7f8d9d'], ['#f7c04a', '#d9962a', '#ad701b']][n]; return `<svg viewBox="0 0 60 78" aria-hidden="true">` + shape('M12 0H27L35 34H22Z', '#d3242f') + shape('M48 0H33L25 34H38Z', '#a3182a') + `<circle cx="30" cy="51" r="25" fill="${rim}"/><circle cx="30" cy="50" r="22.5" fill="${face}"/>` + shape('M14 66A22.5 22.5 0 0 0 46 34Z', dark, 'opacity=".55"') + shape('M30 35L34.4 44.600L45 45.800L37 52.800L39.3 63.2L30 57.800L20.7 63.2L23 52.800L15 45.800L25.6 44.600Z', '#fff6e3') + '</svg>'; };
// Those with a sky so dark that the name on it has to be white.
export const dark = new Set(['the-groaner', 'neon-gully', 'the-big-whoomph', 'last-light', 'tumbledown', 'the-rigmarole']);
