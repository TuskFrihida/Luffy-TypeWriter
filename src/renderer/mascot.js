'use strict';
/**
 * The mascot: an original straw-hat adventurer drawn as layered SVG so each part can move on its own
 * (body breathes, head bobs, hat sways, eyes blink/look around). Moods are switched with data-mood on the <svg>:
 *   idle | cheer | wow | oops
 * To swap in your own artwork, replace this one function; the rest of the app only uses mascotSVG() + data-mood.
 */
function mascotSVG(mood = 'idle') {
  const eyeX = [78, 122];
  const eyes = eyeX.map((x) => `<ellipse class="eye" cx="${x}" cy="118" rx="7.5" ry="10"/><circle class="hl" cx="${x + 2.4}" cy="113.5" r="2.8"/>`).join('');
  const happy = `<path class="happy" d="M69 121 Q78 108 87 121"/><path class="happy" d="M113 121 Q122 108 131 121"/>`;
  return `
<svg class="mascot" data-mood="${mood}" viewBox="0 0 200 230" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g class="sparkles">
    <path class="spark" d="M24 38 l2.5 6.5 6.5 2.5 -6.5 2.5 -2.5 6.5 -2.5 -6.5 -6.5 -2.5 6.5 -2.5z"/>
    <path class="spark s2" d="M176 50 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/>
    <path class="spark s3" d="M168 14 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z"/>
  </g>
  <g class="m-all">
    <g class="m-arms">
      <g class="m-arm l"><path class="ol" d="M54 200 C24 176 20 140 32 106"/><path class="sk" d="M54 200 C24 176 20 140 32 106"/><circle class="fist" cx="32" cy="104" r="12"/></g>
      <g class="m-arm r"><path class="ol" d="M146 200 C176 176 180 140 168 106"/><path class="sk" d="M146 200 C176 176 180 140 168 106"/><circle class="fist" cx="168" cy="104" r="12"/></g>
    </g>
    <g class="m-wave">
      <g class="m-hand"><path class="ol" d="M150 200 C168 176 176 150 172 118"/><path class="sk" d="M150 200 C168 176 176 150 172 118"/>
        <g class="palm"><ellipse class="fist" cx="172" cy="104" rx="14" ry="13"/>
          <ellipse class="fist" cx="160" cy="90" rx="4.6" ry="9"/><ellipse class="fist" cx="170" cy="86" rx="4.6" ry="10"/><ellipse class="fist" cx="180" cy="88" rx="4.6" ry="9.5"/><ellipse class="fist" cx="189" cy="95" rx="4.2" ry="8"/></g></g>
    </g>
    <g class="m-body">
      <path class="jacket" d="M32 232 C34 192 62 175 100 175 C138 175 166 192 168 232 Z"/>
      <path class="fold" d="M58 210 Q66 202 72 218 M142 210 Q134 202 128 218 M44 226 Q50 214 56 228"/>
      <path class="trim" d="M100 190 L100 232"/>
      <path class="neck" d="M84 150 h32 v28 q-16 12 -32 0z"/>
      <path class="scarf" d="M64 172 Q100 198 136 172 L142 188 Q100 216 58 188Z"/>
      <path class="scarf" d="M95 196 l-9 24 l14 -7 l14 7 l-9 -24z"/>
    </g>
    <g class="m-head">
      <ellipse class="skin" cx="49" cy="118" rx="8" ry="10"/><ellipse class="skin" cx="151" cy="118" rx="8" ry="10"/>
      <path class="skin" d="M50 104 C50 66 150 66 150 104 C153 142 128 162 100 162 C72 162 47 142 50 104Z"/>
      <path class="shade" d="M51 100 Q100 118 149 100 L150 110 Q100 128 50 110Z"/>
      <path class="cord" d="M54 86 Q42 130 68 158"/><path class="cord" d="M146 86 Q158 130 132 158"/>
      <path class="hair" d="M48 106 C42 84 56 70 70 78 L79 98 L91 77 L100 98 L111 77 L121 98 L130 78 C144 70 158 84 152 106 C141 94 128 91 100 91 C72 91 59 94 48 106Z"/>
      <path class="hl2" d="M62 90 L70 97 M104 85 L108 93 M132 88 L128 96"/>
      <ellipse class="blush" cx="64" cy="134" rx="9" ry="5"/><ellipse class="blush" cx="136" cy="134" rx="9" ry="5"/>
      <g class="freck"><circle cx="62" cy="131" r="1.4"/><circle cx="68" cy="135" r="1.4"/><circle cx="73" cy="131" r="1.4"/><circle cx="127" cy="131" r="1.4"/><circle cx="132" cy="135" r="1.4"/><circle cx="138" cy="131" r="1.4"/></g>
      <g class="brows"><path class="brow" d="M68 104 Q78 99 88 104"/><path class="brow" d="M112 104 Q122 99 132 104"/></g>
      <g class="eyes-open">${eyes}</g>
      <g class="eyes-happy">${happy}</g>
      <path class="nose" d="M97 127 q3 4 6 0"/>
      <path class="mouth-smile" d="M82 141 Q100 157 118 141"/>
      <g class="mouth-open"><path class="mo" d="M78 138 Q100 133 122 138 Q121 164 100 164 Q79 164 78 138Z"/><path class="teeth" d="M81 139 Q100 135 119 139 L118 145 Q100 141 82 145Z"/><path class="tongue" d="M90 158 Q100 148 110 158 Q100 165 90 158Z"/></g>
      <g class="mouth-o"><ellipse class="mo" cx="100" cy="150" rx="7" ry="9"/></g>
      <g class="m-hat">
        <ellipse class="straw" cx="100" cy="72" rx="84" ry="20"/>
        <ellipse class="weave" cx="100" cy="72" rx="64" ry="14"/><ellipse class="weave" cx="100" cy="72" rx="44" ry="9"/>
        <path class="straw" d="M58 72 C54 30 76 12 100 12 C124 12 146 30 142 72 Q100 88 58 72Z"/>
        <path class="weave" d="M66 44 Q100 56 134 44"/><path class="weave" d="M61 56 Q100 70 139 56"/><path class="weave" d="M80 22 Q100 30 120 22"/>
        <path class="band" d="M58.6 60 Q100 78 141.4 60 L142 73 Q100 90 58 73Z"/>
        <path class="stitch" d="M62 66 Q100 82 138 66"/>
      </g>
    </g>
  </g>
</svg>`;
}
