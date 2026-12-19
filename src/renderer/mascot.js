'use strict';
/**
 * The mascot: "Ember", an original anime-style boy captain. Flame-tipped spiky hair, brass goggles, a nick through
 * one brow and a plaster on his cheek, open teal vest over a striped shirt, coral scarf, plum cargo shorts and boots.
 * Full body, bold ink lines, flat cel shading; every part is its own group so it can move by itself.
 *
 * Moods are switched with data-mood on the <svg>:  idle | cheer | wow | oops | wave
 * mascotSVG(mood, 'bust') frames the head and fists for small places (header, tutorial, app icon).
 * To use your own artwork, replace mascotSVG() (keep the data-mood values) and run `npm run icon`.
 *
 * Gradients live in ONE shared <defs> block (mascotDefs) injected once, so every mascot instance,
 * even ones inside hidden panels, can reference them.
 */
function mascotDefs() {
  return `
<svg class="defs-svg" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <radialGradient id="g-mane" gradientUnits="userSpaceOnUse" cx="100" cy="92" r="92"><stop offset=".4" stop-color="#5E1B22"/><stop offset=".66" stop-color="#A82F25"/><stop offset=".84" stop-color="#EE6A2A"/><stop offset="1" stop-color="#FFC24B"/></radialGradient>
  <linearGradient id="g-fringe" gradientUnits="userSpaceOnUse" x1="0" y1="46" x2="0" y2="106"><stop offset="0" stop-color="#7C2425"/><stop offset=".55" stop-color="#B43826"/><stop offset="1" stop-color="#F0742D"/></linearGradient>
  <linearGradient id="g-iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B3B4A"/><stop offset=".45" stop-color="#137F8C"/><stop offset="1" stop-color="#7DF0D8"/></linearGradient>
  <linearGradient id="g-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#D9962B"/></linearGradient>
  <linearGradient id="g-lens" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D9FBFF"/><stop offset=".5" stop-color="#63CFE8"/><stop offset="1" stop-color="#2E6FB5"/></linearGradient>
  <clipPath id="c-eye-l"><path d="M62 122 C62 107 69 102 78 102 C87 102 91 109 91 121 C91 132 85 137 77 137 C68 137 62 132 62 122Z"/></clipPath>
  <clipPath id="c-eye-r"><path d="M138 122 C138 107 131 102 122 102 C113 102 109 109 109 121 C109 132 115 137 123 137 C132 137 138 132 138 122Z"/></clipPath>
  <clipPath id="c-face"><path d="M50 104 C50 78 72 62 100 62 C128 62 150 78 150 104 C150 128 140 146 119 157 Q100 166 81 157 C60 146 50 128 50 104Z"/></clipPath>
  <clipPath id="c-shirt"><path d="M78 114 Q100 124 122 114 L125 168 Q100 174 75 168Z"/></clipPath>
</defs></svg>`;
}

function mascotSVG(mood = 'idle', frame = 'full') {
  const eye = (side) => {
    const l = side === 'l';
    const cx = l ? 78 : 122;
    return `<g class="eye">
        <path class="eye-white" d="${l ? 'M62 122 C62 107 69 102 78 102 C87 102 91 109 91 121 C91 132 85 137 77 137 C68 137 62 132 62 122Z' : 'M138 122 C138 107 131 102 122 102 C113 102 109 109 109 121 C109 132 115 137 123 137 C132 137 138 132 138 122Z'}"/>
        <g clip-path="url(#c-eye-${side})">
          <ellipse class="iris" cx="${cx}" cy="121" rx="9.6" ry="13"/>
          <ellipse class="pupil" cx="${cx}" cy="121" rx="4.6" ry="7"/>
          <path class="lid-shade" d="M${cx - 18} 98 h36 v10 q-18 -5 -36 0z"/>
          <ellipse class="hl" cx="${cx - 4}" cy="114" rx="3.8" ry="4.6"/>
          <circle class="hl" cx="${cx + 4.4}" cy="128" r="2.1"/>
        </g>
        <path class="lash" d="${l ? 'M60.5 119 C61 106 69 100.5 78 100.5 C86 100.5 91 105 92.5 113' : 'M139.5 119 C139 106 131 100.5 122 100.5 C114 100.5 109 105 107.5 113'}"/>
        <path class="underlash" d="${l ? 'M69 136 Q77 139.5 85 135.5' : 'M131 136 Q123 139.5 115 135.5'}"/>
      </g>`;
  };
  const happy = (cx) => `<path class="happy" d="M${cx - 14} 126 Q${cx} 104 ${cx + 14} 126"/>`;

  // limbs are an ink stroke with a skin stroke on top, plus a flat shade line
  const limb = (d, shade) => `<path class="ol" d="${d}"/><path class="arm" d="${d}"/><path class="arm-shade" d="${shade}"/>`;
  const fist = (x, y, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
      <path class="hand" d="M-12 6 C-15 -2 -14 -10 -8 -12 C-5 -15 0 -15 2 -13 C6 -15 10 -13 11 -9 C15 -7 14 2 12 7 C9 13 -8 14 -12 6Z"/>
      <path class="knuckle" d="M-5 -11.5 Q-6.5 -6 -5 -2 M2 -12.5 Q1 -7 2 -2 M8.5 -10.5 Q8 -6 8.5 -2"/>
      <path class="hand thumb" d="M-12 2 C-8 -2 2 -2 5 1 C7 4 4 7 0 6 C-4 6.5 -9 8 -12 6Z"/></g>`;
  const band = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect class="wrist" x="-9" y="-5" width="18" height="10" rx="2.5"/><path class="wrist-line" d="M-8 0 H8"/></g>`;

  return `
<svg class="mascot" data-mood="${mood}" data-frame="${frame}" viewBox="${frame === 'bust' ? '14 -6 172 160' : '0 -8 200 240'}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g class="sparkles">
    <path class="spark" d="M16 100 l3 7.5 7.5 3 -7.5 3 -3 7.5 -3 -7.5 -7.5 -3 7.5 -3z"/>
    <path class="spark s2" d="M184 108 l2.4 6 6 2.4 -6 2.4 -2.4 6 -2.4 -6 -6 -2.4 6 -2.400z"/>
    <path class="spark s3" d="M176 10 l1.8 4.6 4.6 1.8 -4.6 1.8 -1.8 4.6 -1.8 -4.6 -4.6 -1.8 4.6 -1.800z"/>
  </g>
  <ellipse class="ground" cx="100" cy="225" rx="50" ry="5"/>
  <g class="m-all">
    <!-- arms sit behind the body -->
    <g class="m-arm l arm-up-l">${limb('M72 128 C52 124 34 108 27 82', 'M66 131 C48 126 33 112 26 92')}${band(26, 76, -14)}${fist(24, 60)}</g>
    <g class="m-arm r arm-up-r">${limb('M128 128 C148 124 166 108 173 82', 'M134 131 C152 126 167 112 174 92')}${band(174, 76, 14)}${fist(176, 60, true)}</g>
    <g class="arm-hip-l">${limb('M72 128 C58 132 46 142 47 148 C49 156 60 160 72 163', 'M47 151 C50 159 60 163 70 166')}${band(62, 160, 108)}</g>
    <g class="arm-hip-r">${limb('M128 128 C142 132 154 142 153 148 C151 156 140 160 128 163', 'M153 151 C150 159 140 163 130 166')}${band(138, 160, 72)}</g>
    <g class="m-hand">${limb('M128 128 C148 124 166 108 172 84', 'M134 131 C152 126 167 112 173 94')}${band(173, 78, 12)}
      <path class="hand" d="M163 68 C158 64 153 58 155 55 C158 52 162 56 165 58 C162 49 160 41 164 40 C168 39 170 47 171 53 C171 44 172 35 176 35 C180 35 180 45 179 53 C181 46 184 39 188 41 C191 43 188 51 186 57 C189 53 193 51 194 54 C195 59 189 69 183 73 C176 77 168 74 163 68Z"/>
      <path class="knuckle" d="M169 64 Q175 68 182 63"/></g>

    <g class="m-body">
      <path class="tail" d="M112 119 C134 112 146 124 168 117 C162 125 164 131 172 137 C150 142 134 134 114 131Z"/>
      <!-- legs and boots -->
      <path class="skin" d="M77 188 H95 V207 H77Z M105 188 H123 V207 H105Z"/>
      <path class="skin-shade" d="M89 194 H94 V206 H89Z M117 194 H122 V206 H117Z"/>
      <path class="boot" d="M75 203 H97 V217 Q98 225 90 225 H66 C59 225 60 215 68 213 Q75 211 75 203Z"/>
      <path class="boot" d="M125 203 H103 V217 Q102 225 110 225 H134 C141 225 140 215 132 213 Q125 211 125 203Z"/>
      <path class="sole" d="M62 221.5 H97 M138 221.5 H103"/>
      <path class="boot-top" d="M73 201 H99 V208 H73Z M101 201 H127 V208 H101Z"/>
      <path class="shorts" d="M75 164 Q100 172 125 164 L132 193 Q118 199 103 195 L100 182 L97 195 Q82 199 68 193Z"/>
      <path class="shorts-shade" d="M112 170 L124 168 L130.5 192 Q124 195 117 195.5 Z M91 183 L99 184 L96 194 L88 195Z"/>
      <path class="hem" d="M68.5 190 Q82 196 97.5 191.5 M131.5 190 Q118 196 102.5 191.5"/>
      <path class="fold" d="M84 174 L80 182 M116 174 L119 183 M100 173 V182"/>
      <!-- striped shirt, open vest, belt, scarf -->
      <path class="shirt" d="M78 114 Q100 124 122 114 L125 168 Q100 174 75 168Z"/>
      <g clip-path="url(#c-shirt)"><path class="stripe" d="M70 136 Q100 144 130 136 M70 147 Q100 155 130 147 M70 158 Q100 166 130 158"/></g>
      <path class="vest" d="M82 113 C72 114 65 119 63 128 L68 138 L64 172 Q74 178 84 175 L91 122Z"/>
      <path class="vest" d="M118 113 C128 114 135 119 137 128 L132 138 L136 172 Q126 178 116 175 L109 122Z"/>
      <path class="vest-shade" d="M129 118 C134 121 136 124 137 128 L132 138 L136 172 Q131 175 126 175.5 L127 140Z M68 138 L73 141 L70 174 L64 172Z"/>
      <path class="vest-trim" d="M89.5 124 L82.5 173 M110.5 124 L117.5 173"/>
      <circle class="btn" cx="78" cy="143" r="2.5"/><circle class="btn" cx="76.5" cy="154" r="2.5"/><circle class="btn" cx="122" cy="143" r="2.5"/><circle class="btn" cx="123.5" cy="154" r="2.5"/>
      <path class="belt" d="M85 162.5 Q100 166 115 162.5 L115.5 170 Q100 174 84.5 170Z"/><rect class="btn" x="94" y="161.5" width="12" height="11" rx="2"/>
      <path class="scarf" d="M74 113 Q100 128 126 113 L127 122 Q115 133 100 133 Q85 133 73 122Z"/>
      <path class="fold" d="M82 121 Q90 126 97 127 M118 121 Q113 125 108 126"/>
    </g>

    <g class="m-head"><g transform="translate(19 -16) scale(.81)">
      <path class="mane" d="M50 122 Q38 124 27 116 Q38 112 41 104 Q26 103 13 90 Q28 90 35 83 Q22 72 20 55 Q32 64 45 61 Q37 46 43 28 Q52 42 64 44 Q64 30 76 16 Q80 30 91 34 Q98 20 118 14 Q114 27 121 36 Q132 24 150 24 Q142 34 145 47 Q160 42 174 49 Q161 56 161 67 Q174 68 187 80 Q171 82 166 90 Q172 100 181 106 Q168 109 160 106 Q160 117 168 124 Q156 125 148 120Z"/>
      <path class="mane-line" d="M47 65 Q55 66 62 72 M66 50 Q72 54 75 60 M124 42 Q122 50 124 56 M143 53 Q137 58 134 64 M158 71 Q150 72 146 77"/>
      <path class="skin" d="M53 112 C44 106 39 113 42 122 C45 131 52 134 57 130Z M147 112 C156 106 161 113 158 122 C155 131 148 134 143 130Z"/>
      <path class="ear-line" d="M47 116 Q51 119 50 125 M153 116 Q149 119 150 125"/>
      <path class="skin" d="M50 104 C50 78 72 62 100 62 C128 62 150 78 150 104 C150 128 140 146 119 157 Q100 166 81 157 C60 146 50 128 50 104Z"/>
      <g clip-path="url(#c-face)">
        <path class="skin-shade" d="M48 60 H152 V96 Q147 103 139 94 Q135 106 126 108 Q126 98 118 88 Q112 104 97 110 Q98 98 92 88 Q82 104 66 108 Q69 100 66 94 Q56 100 48 112Z"/>
        <path class="skin-shade" d="M152 100 C146 128 132 148 102 158 V168 H152Z"/>
      </g>
      <g class="eyes-open">${eye('l')}${eye('r')}</g>
      <g class="eyes-happy">${happy(77)}${happy(123)}</g>
      <path class="cheek" d="M65 140 l-3 5 M70.5 141 l-3 5"/>
      <path class="nose" d="M98 132 Q101 135.5 104 132"/>

      <g class="mouth-grin"><path class="mo" d="M80 141 Q100 147 121 139 Q119 157 101 158 Q84 157 80 141Z"/><path class="teeth" d="M81.5 142.5 Q100 148 119.5 140.8 L118.5 146 L113 147 L110.5 151 L107.5 148 Q94 149.5 83 147Z"/><path class="corner" d="M77.5 139 L81 142.5 M123 137 L120.5 140.5"/></g>
      <path class="mouth-smile" d="M86 149 Q93 143 100 148 Q107 153 114 147"/>
      <g class="mouth-open"><path class="mo" d="M74 138 Q100 144 126 138 Q126 161 100 162 Q74 161 74 138Z"/><path class="teeth" d="M76 139.8 Q100 145.5 124 139.8 L123.4 144.5 L118 146 L115 150.5 L112 147 Q94 149 76.6 144.500Z"/><path class="tongue" d="M85 157 Q100 147 115 157 Q100 163.5 85 157Z"/></g>
      <g class="mouth-o"><ellipse class="mo" cx="100" cy="149" rx="7" ry="8.5"/><path class="tongue" d="M95 153.5 Q100 149.5 105 153.5 Q100 158 95 153.500Z"/></g>

      <g transform="rotate(20 138 141)"><rect class="plaster" x="127" y="136.5" width="22" height="9" rx="3"/><rect class="plaster-pad" x="134.5" y="136.5" width="7" height="9"/></g>

      <path class="hair" d="M47 112 C40 74 62 46 100 46 C138 46 160 74 153 112 Q147 100 139 90 Q136 100 126 104 Q126 92 118 80 Q112 98 97 106 Q98 92 92 80 Q83 98 66 104 Q69 94 66 88 Q54 96 47 112Z"/>
      <path class="hair-hl" d="M60 84 Q63 78 68 74 M86 88 Q87 82 86 78 M110 88 Q113 82 113 78 M134 84 Q133 79 130 75"/>
      <g class="brows"><path class="brow" d="M61 94 Q75 89 92 98 L91 101.5 Q75 95 62 98.500Z"/><path class="brow" d="M139 94 Q125 89 108 98 L109 101.5 Q125 95 138 98.500Z"/><path class="nick" d="M129 90.5 L126 99.5"/></g>
      <path class="sweat" d="M160 84 Q167 95 160 102 Q153 95 160 84Z"/>
      <g class="m-hat">
        <path class="strap" d="M46 80 Q100 42 154 80"/><path class="strap-in" d="M46 80 Q100 42 154 80"/>
        <path class="g-bridge" d="M92 60 Q100 56 108 60"/>
        <circle class="g-frame" cx="77" cy="61" r="16"/><circle class="g-lens" cx="77" cy="61" r="11"/><path class="g-glint" d="M69.5 60 L77 52.5 M73 65.5 L83 55.5"/>
        <circle class="g-frame" cx="123" cy="61" r="16"/><circle class="g-lens" cx="123" cy="61" r="11"/><path class="g-glint" d="M115.5 60 L123 52.5 M119 65.5 L129 55.5"/>
      </g>
    </g></g>
  </g>
</svg>`;
}

// Inject the shared gradients once.
if (typeof document !== 'undefined' && !document.querySelector('.defs-svg')) {
  document.body.insertAdjacentHTML('afterbegin', mascotDefs());
}
