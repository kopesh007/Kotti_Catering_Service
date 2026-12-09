export const LEAF_TOP_RIGHT_SVG = `<svg viewBox="0 0 220 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="kottiLeafTR" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#69b337"/>
      <stop offset="55%" stop-color="#3f8722"/>
      <stop offset="100%" stop-color="#225912"/>
    </linearGradient>
  </defs>
  <path d="M58 0 L220 0 L220 138 C178 108, 128 66, 58 0 Z" fill="url(#kottiLeafTR)"/>
  <path d="M72 0 C128 48, 178 90, 220 120" stroke="#a8d878" stroke-width="2.5" fill="none" opacity="0.85"/>
  <g stroke="#8bc956" stroke-width="1.4" opacity="0.55" fill="none">
    <path d="M96 18 L138 0"/>
    <path d="M114 34 L166 8"/>
    <path d="M132 50 L192 20"/>
    <path d="M150 66 L216 36"/>
    <path d="M168 82 L220 58"/>
    <path d="M186 96 L220 82"/>
    <path d="M108 30 L82 44"/>
    <path d="M136 56 L112 72"/>
    <path d="M164 80 L142 98"/>
    <path d="M192 104 L172 122"/>
  </g>
</svg>`;

export const LEAF_BOTTOM_LEFT_SVG = `<svg viewBox="0 0 180 125" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="kottiLeafBL" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#245c13"/>
      <stop offset="55%" stop-color="#438e24"/>
      <stop offset="100%" stop-color="#6cb73a"/>
    </linearGradient>
  </defs>
  <path d="M0 10 C55 44, 108 80, 152 125 L0 125 Z" fill="url(#kottiLeafBL)"/>
  <path d="M0 24 C48 54, 96 86, 138 125" stroke="#a8d878" stroke-width="2.2" fill="none" opacity="0.85"/>
  <g stroke="#8bc956" stroke-width="1.3" opacity="0.55" fill="none">
    <path d="M22 38 L42 16"/>
    <path d="M44 54 L66 30"/>
    <path d="M68 72 L92 48"/>
    <path d="M92 90 L116 68"/>
    <path d="M116 108 L138 88"/>
    <path d="M28 46 L4 66"/>
    <path d="M56 66 L24 94"/>
    <path d="M84 88 L50 118"/>
  </g>
</svg>`;

export const LEAF_BOTTOM_RIGHT_SVG = `<svg viewBox="0 0 180 125" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="kottiLeafBR" x1="100%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#245c13"/>
      <stop offset="55%" stop-color="#438e24"/>
      <stop offset="100%" stop-color="#6cb73a"/>
    </linearGradient>
  </defs>
  <path d="M180 10 C125 44, 72 80, 28 125 L180 125 Z" fill="url(#kottiLeafBR)"/>
  <path d="M180 24 C132 54, 84 86, 42 125" stroke="#a8d878" stroke-width="2.2" fill="none" opacity="0.85"/>
  <g stroke="#8bc956" stroke-width="1.3" opacity="0.55" fill="none">
    <path d="M158 38 L138 16"/>
    <path d="M136 54 L114 30"/>
    <path d="M112 72 L88 48"/>
    <path d="M88 90 L64 68"/>
    <path d="M64 108 L42 88"/>
    <path d="M152 46 L176 66"/>
    <path d="M124 66 L156 94"/>
    <path d="M96 88 L130 118"/>
  </g>
</svg>`;

export const TEMPLE_FOOTER_ART_SVG = `<svg viewBox="0 0 760 120" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g fill="#b59449" opacity="0.42">
    <rect x="40" y="108" width="680" height="8" rx="2"/>
    <rect x="70" y="102" width="620" height="6"/>
    <!-- Central Raja Gopuram -->
    <path d="M342 102 L348 54 L412 54 L418 102 Z"/>
    <path d="M351 54 L356 38 L404 38 L409 54 Z"/>
    <path d="M359 38 L364 24 L396 24 L401 38 Z"/>
    <path d="M367 24 L372 13 L388 13 L393 24 Z"/>
    <path d="M372 13 Q380 5 388 13 Z"/>
    <circle cx="380" cy="6" r="2.2"/>
    <rect x="373" y="70" width="14" height="32" fill="#fcf7eb"/>
    <rect x="356" y="64" width="6" height="12" fill="#fcf7eb"/>
    <rect x="398" y="64" width="6" height="12" fill="#fcf7eb"/>
    <!-- Gopuram tier lines -->
    <g stroke="#fcf7eb" stroke-width="1.2" opacity="0.85">
      <line x1="349" y1="54" x2="411" y2="54"/>
      <line x1="354" y1="45" x2="406" y2="45"/>
      <line x1="358" y1="38" x2="402" y2="38"/>
      <line x1="363" y1="30" x2="397" y2="30"/>
      <line x1="367" y1="24" x2="393" y2="24"/>
    </g>
    <!-- Side Mandapams -->
    <path d="M242 102 L242 74 L336 74 L336 102 Z"/>
    <path d="M254 74 L262 56 L278 46 L294 56 L302 74 Z"/>
    <path d="M424 102 L424 74 L518 74 L518 102 Z"/>
    <path d="M458 74 L466 56 L482 46 L498 56 L506 74 Z"/>
    <!-- Coconut Palms Left & Right -->
    <path d="M138 102 Q142 76 146 56 L151 56 Q147 76 144 102 Z"/>
    <path d="M148 56 Q128 44 114 54 Q130 48 148 58 Q126 58 118 70 Q132 60 148 58 Q166 44 180 54 Q164 48 148 58 Q168 60 176 72 Q162 60 148 58 Q144 38 154 32 Q148 44 148 56 Z"/>
    <path d="M188 102 Q190 82 193 66 L197 66 Q194 82 192 102 Z"/>
    <path d="M195 66 Q178 58 168 66 Q180 62 195 68 Q210 56 222 64 Q208 62 195 68 Q192 50 202 46 Q195 56 195 66 Z"/>
    <path d="M614 102 Q610 76 606 56 L611 56 Q615 76 620 102 Z"/>
    <path d="M608 56 Q588 44 574 54 Q590 48 608 58 Q586 58 578 70 Q592 60 608 58 Q626 44 640 54 Q624 48 608 58 Q628 60 636 72 Q622 60 608 58 Q604 38 614 32 Q608 44 608 56 Z"/>
    <path d="M566 102 Q564 82 561 66 L565 66 Q568 82 570 102 Z"/>
    <path d="M563 66 Q546 58 536 66 Q548 62 563 68 Q578 56 590 64 Q576 62 563 68 Q560 50 570 46 Q563 56 563 66 Z"/>
  </g>
</svg>`;
