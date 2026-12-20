<template>
  <!-- 车轮接地点为 y=0，挂钩间距 111。车头和中间车共用同一套车体零件。 -->
  <defs>
    <!-- 将微小颗粒限制在单节车厢内，接近底图的细节密度与边缘锐度。 -->
    <filter id="rail-surface" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".67 .84" numOctaves="2" seed="3"/>
      <feColorMatrix values="0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 .15"/>
      <feComposite operator="in" in2="SourceGraphic"/>
      <feBlend in2="SourceGraphic"/>
      <feGaussianBlur stdDeviation=".36"/>
    </filter>
    <linearGradient id="rail-alloy" x2="0" y2="1">
      <stop stop-color="#87898b"/>
      <stop offset=".045" stop-color="#fffaf0"/>
      <stop offset=".12" stop-color="#dad8d4"/>
      <stop offset=".19" stop-color="#979ca3"/>
      <stop offset=".56" stop-color="#6c727b"/>
      <stop offset=".63" stop-color="#a7a9ac"/>
      <stop offset=".71" stop-color="#ece7df"/>
      <stop offset=".87" stop-color="#b0b0af"/>
      <stop offset=".96" stop-color="#62636b"/>
      <stop offset="1" stop-color="#34373d"/>
    </linearGradient>
    <linearGradient id="rail-tint" x2=".12" y2="1">
      <stop stop-color="#31363e"/>
      <stop offset=".22" stop-color="#596473"/>
      <stop offset=".57" stop-color="#838b93"/>
      <stop offset=".63" stop-color="#555d66"/>
      <stop offset="1" stop-color="#262a31"/>
    </linearGradient>
    <linearGradient id="rail-windscreen" x2=".34" y2="1">
      <stop stop-color="#1f252d"/>
      <stop offset=".31" stop-color="#47515c"/>
      <stop offset=".52" stop-color="#8493a3"/>
      <stop offset=".68" stop-color="#4f5966"/>
      <stop offset=".74" stop-color="#272b34"/>
      <stop offset="1" stop-color="#171b22"/>
    </linearGradient>
    <linearGradient id="rail-paint" x2="0" y2="1">
      <stop stop-color="#fff3c0"/>
      <stop offset=".18" stop-color="var(--accent)"/>
      <stop offset=".53" stop-color="var(--accent)"/>
      <stop offset="1" stop-color="#63482a"/>
    </linearGradient>
    <linearGradient id="rail-reflection" x1="0" y1="0" x2="1" y2=".08">
      <stop stop-color="#181a20" stop-opacity=".48"/>
      <stop offset=".07" stop-color="#e0e0e0" stop-opacity=".12"/>
      <stop offset=".25" stop-color="#201e1c" stop-opacity=".12"/>
      <stop offset=".43" stop-color="#fff9ee" stop-opacity=".22"/>
      <stop offset=".46" stop-color="#fcfaf5" stop-opacity=".06"/>
      <stop offset=".68" stop-color="#332d29" stop-opacity=".21"/>
      <stop offset=".85" stop-color="#fff9eb" stop-opacity=".14"/>
      <stop offset="1" stop-color="#17171d" stop-opacity=".43"/>
    </linearGradient>
    <linearGradient id="rail-skirt" x2="0" y2="1">
      <stop stop-color="#42464e"/>
      <stop offset=".24" stop-color="#777b82"/>
      <stop offset=".36" stop-color="#41454b"/>
      <stop offset="1" stop-color="#22232a"/>
    </linearGradient>
    <radialGradient id="rail-shadow">
      <stop stop-color="#1b1612" stop-opacity=".96"/>
      <stop offset=".72" stop-color="#211e1c" stop-opacity=".74"/>
      <stop offset="1" stop-color="#201f1e" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rail-headlight">
      <stop stop-color="#fffde1"/>
      <stop offset=".3" stop-color="#ffe4a3" stop-opacity=".64"/>
      <stop offset="1" stop-color="#ffce71" stop-opacity="0"/>
    </radialGradient>
    <pattern id="rail-louvres" width="1.7" height="3" patternUnits="userSpaceOnUse">
      <rect width="1.7" height="3" fill="#373a3f"/>
      <rect width=".7" height="3" fill="#a5a4a0"/>
    </pattern>

    <!-- 转向架、缓冲器与车底设备 -->
    <g id="rail-truck">
      <circle v-for="x in [-6,6]" :key="x" :cx="x" cy="-3.3" r="3.2" fill="#211f20"/>
      <path d="M-11-6H11L9-1H-9Z" fill="url(#rail-skirt)"/>
      <path d="M-8-3H-4M4-3H8" stroke="#85817a" stroke-width=".8"/>
    </g>
    <g id="rail-base">
      <ellipse cx="0" cy="-.3" rx="65" ry="3.3" fill="url(#rail-shadow)"/>
      <path d="M-54-9H48L44-5H-53Z" fill="#221f21"/>
      <path d="M-52-5H42L40-1.6H-45Z" fill="#29282b"/>
      <use href="#rail-truck" x="-36"/>
      <use href="#rail-truck" x="30"/>
      <path d="M-26-7H20V-3H-26Z" fill="url(#rail-skirt)"/>
      <path d="M-19-6V-3M-8-6V-3M7-6V-3" stroke="#202126"/>
      <path d="M-56.5-29H-51V-7H-56.5Z" fill="url(#rail-louvres)"/>
      <path d="M-54-30V-6" stroke="#252528" stroke-width="1.6"/>
    </g>

    <!-- 窗框、玻璃和山脊倒影 -->
    <g id="rail-window">
      <rect width="13.8" height="8.7" rx="1.3" fill="url(#rail-tint)" stroke="#191d23" stroke-width=".7"/>
      <path d="M7 .6V7.6" stroke="#252934" stroke-width=".5" opacity=".4"/>
      <path d="M1 8.6H12.5" stroke="#b6b9b8" stroke-width=".4"/>
    </g>
    <g id="rail-glazing">
      <use v-for="x in [-30,-14.7,.6]" :key="x" href="#rail-window" :x="x" y="-27.3"/>
      <path d="M-30-21.4-23-23-21-22-12-24-9-23-6-24-3-22 4-23 8-21 14-22V-19H-30Z" fill="#202630" opacity=".56"/>
      <path d="M-28-26H-22L-25-20H-29ZM-19-26H-17L-20-20H-22ZM3-26H11L7-21H1Z" fill="#e2e8eb" opacity=".18"/>
      <path d="M-17-20.2H-14M-5-21H-3M4-20H5" stroke="#ffe8b3" stroke-width=".6" opacity=".74"/>
    </g>
    <g id="rail-door">
      <rect x="-5.5" y="-28.5" width="11" height="21.4" rx=".8" fill="url(#rail-alloy)" stroke="#42454b" stroke-width=".7"/>
      <rect x="-4.2" y="-26.6" width="8.4" height="9.5" rx="1.2" fill="url(#rail-tint)" stroke="#23272c" stroke-width="1.1"/>
      <path d="M-5-14.2H5V-10H-5Z" fill="url(#rail-paint)"/>
      <path d="M0-28V-7M-5-8H5" stroke="#424447" stroke-width=".75"/>
      <path d="M-4-29.7H4" stroke="#ffedba" stroke-width=".8"/>
      <path d="M-4.3-15.5h2M2-15.5h2" stroke="#464348" stroke-width="1"/>
    </g>
    <g id="rail-vent">
      <path d="M-15-33 -12-36H10L15-33Z" fill="url(#rail-alloy)"/>
      <path d="M-11-34.4H9" stroke="#696967" stroke-dasharray="2 .6" stroke-width="1.2"/>
      <path d="M-16-33H14" stroke="#4d4e50" stroke-width=".7"/>
    </g>
    <rect id="rail-saloon" x="-53" y="-33.7" width="106" height="28" rx="3.4"/>
    <g id="rail-passenger">
      <use href="#rail-base"/>
      <path d="M53-29H56V-7H53Z" fill="#39383a"/>
      <use href="#rail-vent" x="-23"/>
      <use href="#rail-vent" x="21"/>
      <use href="#rail-saloon" fill="url(#rail-alloy)" stroke="#605e5a" stroke-width=".4"/>
      <path d="M-52.6-29.3H52.6V-16H-52.6Z" fill="#252932"/>
      <use href="#rail-glazing"/>
      <use href="#rail-window" x="15.9" y="-27.3"/>
      <path d="M-52-14.3H52V-9.8H-52Z" fill="url(#rail-paint)" opacity=".91"/>
      <path d="M-52-8H52M-51-31.6H51" stroke="#fff9ef" stroke-width=".72"/>
      <path d="M-16-16V-6M0-16V-6M16-16V-6" stroke="#383839" stroke-width=".46" opacity=".58"/>
      <use href="#rail-door" x="-37.6"/>
      <use href="#rail-door" x="37.6"/>
      <path d="M-51-26H-45V-18H-51ZM45-26H51V-18H45Z" fill="url(#rail-louvres)"/>
      <path d="M-50-12h5M44-12h5M6-9h8" stroke="#524c3d" stroke-width="1.25" stroke-dasharray="1 .6"/>
      <use href="#rail-saloon" fill="url(#rail-reflection)"/>
    </g>

    <!-- 流线型驾驶舱。侧窗、弧形风挡和车鼻各自反射不同角度的天光。 -->
    <path id="rail-shell" d="M-53-9V-30Q-53-33.7-49-33.7H9C22-33.7 26-31.4 36-25L52-15Q57-11 53-7L49-5.7H-50Q-53-6-53-9Z"/>
    <g id="rail-cab">
      <use href="#rail-base"/>
      <use href="#rail-vent" x="-22"/>
      <use href="#rail-shell" fill="url(#rail-alloy)" stroke="#605e5a" stroke-width=".45"/>
      <path d="M-52.8-29.3H18L31-22 18-16H-52.8Z" fill="#262b31"/>
      <use href="#rail-glazing"/>
      <path d="M-51-26H-45V-18H-51Z" fill="url(#rail-louvres)"/>
      <path d="M-52-14.3H11L23-17H42L50-14H32L14-9.8H-52Z" fill="url(#rail-paint)" opacity=".96"/>
      <path d="M-52-8H14L33-12H50M-50-31.5H10" fill="none" stroke="#fff9ef" stroke-width=".74"/>
      <use href="#rail-door" x="-37.6"/>
      <path d="M16-30Q25-31 34-25L47-17H33L20-18Z" fill="url(#rail-windscreen)" stroke="#2e3138" stroke-width=".85"/>
      <path d="M19-29 26-27 35-20H22Z" fill="#353c45"/>
      <path d="M26-30 32-27 44-18H41Z" fill="#e6eefb" opacity=".44"/>
      <path d="M29-27 38-18" stroke="#20252d" stroke-width="1.1"/>
      <path d="M15-31 20-16 13-7M-16-16V-6M0-16V-6" fill="none" stroke="#26282e" stroke-width=".6" opacity=".65"/>
      <path d="M21-33Q29-31 34-27L51-15 45-17 31-26Z" fill="#fffdf3"/>
      <path d="M22-7 32-12 54-13 51-7 46-4H22Z" fill="url(#rail-skirt)"/>
      <path d="M25-9 37-11H54L52-8H38Z" fill="#22252a"/>
      <path d="M-23-12h6M-49-12h5M-10-9h8" stroke="#524c3d" stroke-width="1.3" stroke-dasharray="1 .5"/>
      <use href="#rail-shell" fill="url(#rail-reflection)"/>
      <path d="M38-11.4 53-12.1 51-10 42-10Z" fill="#fffae4"/>
      <ellipse cx="51" cy="-11" rx="9" ry="4.3" fill="url(#rail-headlight)"/>
    </g>
    <clipPath id="rail-cab-clip"><use href="#rail-shell"/></clipPath>
    <clipPath id="rail-passenger-clip"><use href="#rail-saloon"/></clipPath>
  </defs>
</template>
