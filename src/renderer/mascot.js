'use strict';
/**
 * The mascot: an original anime-style adventurer, drawn as layered SVG so each part can move on its own
 * (body breathes, head bobs, hat sways, ribbon flutters, eyes blink and glance around).
 *
 * Moods are switched with data-mood on the <svg>:  idle | cheer | wow | oops | wave
 * To use your own artwork, replace mascotSVG() (keep the data-mood values) and run `npm run icon`.
 *
 * Gradients live in ONE shared <defs> block (mascotDefs) injected once, so every mascot instance,
 * even ones inside hidden panels, can reference them.
 */
function mascotDefs() {
  return `
<svg class="defs-svg" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="g-skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF0E4"/><stop offset="1" stop-color="#FFD6BC"/></linearGradient>
  <linearGradient id="g-hair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A56A8"/><stop offset=".5" stop-color="#26397E"/><stop offset="1" stop-color="#18235A"/></linearGradient>
  <linearGradient id="g-iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A1F66"/><stop offset=".38" stop-color="#C2437A"/><stop offset=".72" stop-color="#FF9A5C"/><stop offset="1" stop-color="#FFE08A"/></linearGradient>
  <linearGradient id="g-straw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFEDB0"/><stop offset="1" stop-color="#F3BE4E"/></linearGradient>
  <linearGradient id="g-jacket" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EBDCC6"/></linearGradient>
  <linearGradient id="g-band" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#37E0CC"/><stop offset="1" stop-color="#13968B"/></linearGradient>
  <linearGradient id="g-scarf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A80"/><stop offset="1" stop-color="#E5486A"/></linearGradient>
  <radialGradient id="g-blush"><stop offset="0" stop-color="#FF7E9C" stop-opacity=".85"/><stop offset="1" stop-color="#FF7E9C" stop-opacity="0"/></radialGradient>
  <clipPath id="c-eye-l"><ellipse cx="77" cy="120" rx="12.5" ry="14.5"/></clipPath>
  <clipPath id="c-eye-r"><ellipse cx="123" cy="120" rx="12.5" ry="14.5"/></clipPath>
</defs></svg>`;
}

function mascotSVG(mood = 'idle') {
  // one anime eye: white, layered iris + pupil, two highlights, heavy lash line with an outer flick
  const eye = (side) => {
    const l = side === 'l';
    const cx = l ? 77 : 123;
    const dir = l ? -1 : 1; // outer corner direction
    const lash = l
      ? 'M62 119 C62 107 74 102 91 108'
      : 'M138 119 C138 107 126 102 109 108';
    const flick = l ? 'M62.5 117 Q57 115.5 54.5 110' : 'M137.5 117 Q143 115.5 145.5 110';
    const lower = l ? 'M66 133 Q77 138 89 133' : 'M111 133 Q123 138 134 133';
    return `<g class="eye">
        <ellipse class="eye-white" cx="${cx}" cy="120" rx="12.5" ry="14.5"/>
        <g clip-path="url(#c-eye-${side})">
          <ellipse class="iris" cx="${cx}" cy="121" rx="10.4" ry="14"/>
          <ellipse class="iris-shade" cx="${cx}" cy="110" rx="12" ry="6"/>
          <ellipse class="pupil" cx="${cx}" cy="122" rx="4.6" ry="7.2"/>
          <ellipse class="hl" cx="${cx + dir * -3.6}" cy="114" rx="3.7" ry="4.6"/>
          <circle class="hl" cx="${cx + dir * 4.2}" cy="127" r="1.9"/>
          <path class="iris-ring" d="M${cx - 8} 126 Q${cx} 136 ${cx + 8} 126"/>
        </g>
        <path class="lash" d="${lash}"/><path class="lash flick" d="${flick}"/>
        <path class="lower-lash" d="${lower}"/>
      </g>`;
  };
  const happy = (cx, dir) => `<path class="happy" d="M${cx - 12} 124 Q${cx} 106 ${cx + 12} 124"/><path class="happy flick" d="M${cx + dir * -12} 124 L${cx + dir * -16} 120"/>`;
  return `
<svg class="mascot" data-mood="${mood}" viewBox="0 0 200 230" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g class="sparkles">
    <path class="spark" d="M22 40 l3 7.5 7.5 3 -7.5 3 -3 7.5 -3 -7.5 -7.5 -3 7.5 -3z"/>
    <path class="spark s2" d="M178 52 l2.4 6 6 2.4 -6 2.4 -2.4 6 -2.4 -6 -6 -2.4 6 -2.4z"/>
    <path class="spark s3" d="M170 14 l1.8 4.6 4.6 1.8 -4.6 1.8 -1.8 4.6 -1.8 -4.6 -4.6 -1.8 4.6 -1.8z"/>
  </g>
  <g class="m-all">
    <g class="m-arms">
      <g class="m-arm l"><path class="ol" d="M54 202 C26 178 22 142 34 108"/><path class="sleeve" d="M54 202 C26 178 22 142 34 108"/><circle class="hand" cx="34" cy="104" r="12"/><path class="cuff" d="M25 116 Q34 122 43 116"/></g>
      <g class="m-arm r"><path class="ol" d="M146 202 C174 178 178 142 166 108"/><path class="sleeve" d="M146 202 C174 178 178 142 166 108"/><circle class="hand" cx="166" cy="104" r="12"/><path class="cuff" d="M157 116 Q166 122 175 116"/></g>
    </g>
    <g class="m-wave">
      <g class="m-hand"><path class="ol" d="M150 202 C168 178 176 150 172 118"/><path class="sleeve" d="M150 202 C168 178 176 150 172 118"/>
        <g class="palm"><ellipse class="hand" cx="172" cy="104" rx="14" ry="13"/>
          <ellipse class="hand" cx="160" cy="90" rx="4.6" ry="9"/><ellipse class="hand" cx="170" cy="86" rx="4.6" ry="10"/><ellipse class="hand" cx="180" cy="88" rx="4.6" ry="9.5"/><ellipse class="hand" cx="189" cy="95" rx="4.2" ry="8"/></g></g>
    </g>
    <g class="m-body">
      <path class="hair-back" d="M46 104 C34 130 36 164 52 188 C57 174 62 168 69 164 L71 182 C79 172 87 168 92 164 L100 186 L108 164 C113 168 121 172 129 182 L131 164 C138 168 143 174 148 188 C164 164 166 130 154 104Z"/>
      <path class="jacket" d="M34 232 C36 196 62 178 100 178 C138 178 164 196 166 232Z"/>
      <path class="rim" d="M40 224 C42 200 60 184 84 180"/>
      <path class="fold" d="M58 212 Q66 204 72 220 M142 212 Q134 204 128 220"/>
      <path class="neck" d="M87 154 h26 v26 q-13 9 -26 0z"/><path class="neck-shade" d="M87 154 h26 v8 q-13 8 -26 0z"/>
      <path class="collar" d="M74 180 L100 212 L126 180 L136 188 L100 226 L64 188Z"/>
      <path class="scarf" d="M74 182 Q100 198 126 182 L100 216Z"/>
      <path class="knot" d="M92 197 Q100 192 108 197 L106 206 Q100 210 94 206Z"/>
    </g>
    <g class="m-head">
      <ellipse class="skin" cx="53" cy="121" rx="6" ry="9"/><ellipse class="skin" cx="147" cy="121" rx="6" ry="9"/>
      <path class="skin face" d="M54 106 C54 80 74 66 100 66 C126 66 146 80 146 106 C146 128 136 148 118 158 Q100 168 82 158 C64 148 54 128 54 106Z"/>
      <path class="cel" d="M146 106 C146 128 136 148 118 158 Q111 161 104 162 C124 148 134 128 134 100Z"/>
      <path class="cel brow-shadow" d="M57 102 Q100 118 143 102 L143 108 Q100 124 57 108Z"/>
      <ellipse class="blush-fill" cx="66" cy="137" rx="12" ry="7"/><ellipse class="blush-fill" cx="134" cy="137" rx="12" ry="7"/>
      <path class="blush-lines" d="M59 136 l3.4 -4.6 M64 138.5 l3.4 -4.6 M69 141 l3.4 -4.6 M131 141 l3.4 -4.6 M136 138.5 l3.4 -4.6 M141 136 l3.4 -4.6"/>
      <g class="brows"><path class="brow" d="M63 104 Q75 97 89 101"/><path class="brow" d="M111 101 Q125 97 137 104"/></g>
      <g class="eyes-open">${eye('l')}${eye('r')}</g>
      <g class="eyes-happy">${happy(77, -1)}${happy(123, 1)}</g>
      <path class="nose" d="M100 133 q1.8 2.4 4 .6"/>
      <path class="mouth-smile" d="M91 143 Q100 151 109 143"/>
      <g class="mouth-open"><path class="mo" d="M88 140 Q100 137 112 140 Q111 156 100 157 Q89 156 88 140Z"/><path class="teeth" d="M90.4 141 Q100 138.4 109.6 141 L109 144.6 Q100 142.6 91 144.6Z"/><path class="tongue" d="M93.5 152.5 Q100 146 106.5 152.5 Q100 158 93.5 152.5Z"/></g>
      <g class="mouth-o"><ellipse class="mo" cx="100" cy="149" rx="5.6" ry="7.2"/></g>
      <path class="sweat" d="M148 92 Q153 101 148 107 Q143 101 148 92Z"/>
      <!-- hair: side locks, then the fringe -->
      <path class="hair lock" d="M50 106 C46 124 49 142 58 156 C61 142 62 126 64 110Z"/>
      <path class="hair lock" d="M150 106 C154 124 151 142 142 156 C139 142 138 126 136 110Z"/>
      <path class="hair" d="M50 110 C45 76 66 54 100 54 C134 54 155 76 150 110 C148 100 145 92 141 86 L135 104 L129 84 L122 103 L115 83 L108 102 L100 80 L92 102 L85 83 L78 103 L71 84 L65 104 L59 86 C55 92 52 100 50 110Z"/>
      <path class="hair-shine" d="M62 78 Q100 60 138 78 Q100 70 62 78Z"/>
      <path class="hair-hl" d="M72 66 Q86 60 100 61 M112 61 Q126 62 136 72 M84 88 L86 97 M116 88 L114 97 M101 88 L101 96"/>
      <g class="m-hat">
        <ellipse class="straw" cx="100" cy="62" rx="82" ry="17"/>
        <ellipse class="weave" cx="100" cy="62" rx="62" ry="12"/><ellipse class="weave" cx="100" cy="62" rx="42" ry="8"/>
        <path class="straw" d="M60 62 C58 26 76 9 100 9 C124 9 142 26 140 62 Q100 76 60 62Z"/>
        <path class="straw-shade" d="M126 14 C138 24 142 42 140 62 Q130 66 120 68 C128 50 130 30 126 14Z"/>
        <path class="weave" d="M68 38 Q100 48 132 38"/><path class="weave" d="M64 49 Q100 60 136 49"/><path class="weave" d="M80 19 Q100 27 120 19"/>
        <path class="band" d="M60.6 53 Q100 68 139.4 53 L140 65 Q100 79 60 65Z"/>
        <path class="stitch" d="M64 60 Q100 74 136 60"/>
        <path class="star" d="M100 57 L102.6 63 L109 63.6 L104.2 67.8 L105.7 74 L100 70.7 L94.3 74 L95.8 67.8 L91 63.6 L97.4 63Z"/>
        <path class="tail" d="M139 58 C152 58 161 68 160 84 L153 77 L149 90 C148 78 144 70 137 66Z"/>
        <path class="tail t2" d="M138 62 C146 68 148 78 144 88 C142 78 140 72 136 68Z"/>
      </g>
    </g>
  </g>
</svg>`;
}

// Inject the shared gradients once.
if (typeof document !== 'undefined' && !document.querySelector('.defs-svg')) {
  document.body.insertAdjacentHTML('afterbegin', mascotDefs());
}
