<template>
  <div class="m3-bg" aria-hidden="true">
    <svg class="m3-shape s1" viewBox="0 0 200 200">
      <path d="M100 8C118 8 128 24 146 28C164 32 182 28 188 46C194 64 176 78 176 100C176 122 194 136 188 154C182 172 164 168 146 172C128 176 118 192 100 192C82 192 72 176 54 172C36 168 18 172 12 154C6 136 24 122 24 100C24 78 6 64 12 46C18 28 36 32 54 28C72 24 82 8 100 8Z" />
    </svg>
    <svg class="m3-shape s2" viewBox="0 0 200 200">
      <rect x="20" y="20" width="160" height="160" rx="58" />
    </svg>
    <svg class="m3-shape s3" viewBox="0 0 200 200">
      <path d="M100 12C132 12 146 42 170 62C194 82 192 118 170 138C148 158 132 188 100 188C68 188 52 158 30 138C8 118 6 82 30 62C54 42 68 12 100 12Z" />
    </svg>
    <svg class="m3-shape s4" viewBox="0 0 200 200">
      <rect x="18" y="54" width="164" height="92" rx="46" />
    </svg>
    <svg class="m3-shape s5" viewBox="0 0 200 200">
      <path d="M100 10C122 10 130 34 150 42C170 50 190 42 190 74C190 96 172 106 166 126C160 146 168 174 142 184C116 194 108 174 88 174C68 174 58 192 36 180C14 168 26 142 22 122C18 102 6 92 14 70C22 48 48 52 64 38C80 24 78 10 100 10Z" />
    </svg>
    <svg class="m3-shape s6" viewBox="0 0 200 200">
      <path d="M100 16C146 16 184 54 184 100V164C184 176 174 186 162 186H38C26 186 16 176 16 164V100C16 54 54 16 100 16Z" />
    </svg>
    <div class="m3-dot d1"></div>
    <div class="m3-dot d2"></div>
  </div>
</template>

<style scoped>
.m3-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  contain: strict;
}

.m3-shape {
  position: absolute;
  will-change: transform;
  transform-origin: center;
}

.s1 {
  width: clamp(280px, 42vw, 560px);
  top: -12%;
  left: -10%;
  fill: var(--shape-1);
  animation: driftA 26s ease-in-out infinite alternate;
}

.s2 {
  width: clamp(240px, 34vw, 440px);
  top: 8%;
  right: -9%;
  fill: var(--shape-2);
  animation: driftB 31s ease-in-out infinite alternate;
}

.s3 {
  width: clamp(220px, 30vw, 400px);
  bottom: -10%;
  left: 10%;
  fill: var(--shape-3);
  animation: driftC 29s ease-in-out infinite alternate;
}

.s4 {
  width: clamp(230px, 32vw, 430px);
  bottom: 12%;
  right: -6%;
  fill: var(--shape-4);
  animation: driftD 24s ease-in-out infinite alternate;
}

.s5 {
  width: clamp(160px, 22vw, 290px);
  top: 44%;
  left: -4%;
  fill: var(--shape-2);
  opacity: 0.72;
  animation: driftE 34s ease-in-out infinite alternate;
}

.s6 {
  width: clamp(150px, 20vw, 260px);
  top: 38%;
  right: 14%;
  fill: var(--shape-1);
  opacity: 0.52;
  animation: driftF 27s ease-in-out infinite alternate;
}

.m3-dot {
  position: absolute;
  border-radius: 50%;
  will-change: transform;
}

.d1 {
  width: 68px;
  height: 68px;
  top: 24%;
  left: 26%;
  background: var(--shape-3);
  animation: floatDot 14s ease-in-out infinite alternate;
}

.d2 {
  width: 48px;
  height: 48px;
  bottom: 28%;
  right: 28%;
  background: var(--shape-1);
  animation: floatDot 18s ease-in-out infinite alternate-reverse;
}

@keyframes driftA {
  0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
  50% { transform: translate3d(6vw, 5vh, 0) rotate(32deg) scale(1.06); }
  100% { transform: translate3d(2vw, 10vh, 0) rotate(68deg) scale(0.96); }
}

@keyframes driftB {
  0% { transform: translate3d(0, 0, 0) rotate(12deg) scale(1); }
  50% { transform: translate3d(-7vw, 6vh, 0) rotate(-24deg) scale(1.08); }
  100% { transform: translate3d(-3vw, 14vh, 0) rotate(-52deg) scale(0.94); }
}

@keyframes driftC {
  0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
  50% { transform: translate3d(8vw, -7vh, 0) rotate(40deg) scale(1.05); }
  100% { transform: translate3d(14vw, -2vh, 0) rotate(82deg) scale(0.95); }
}

@keyframes driftD {
  0% { transform: translate3d(0, 0, 0) rotate(-18deg) scale(1); }
  50% { transform: translate3d(-8vw, -8vh, 0) rotate(16deg) scale(1.07); }
  100% { transform: translate3d(-4vw, -14vh, 0) rotate(44deg) scale(0.96); }
}

@keyframes driftE {
  0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(0.95); }
  100% { transform: translate3d(10vw, -8vh, 0) rotate(-60deg) scale(1.08); }
}

@keyframes driftF {
  0% { transform: translate3d(0, 0, 0) rotate(18deg) scale(0.92); }
  100% { transform: translate3d(-6vw, 9vh, 0) rotate(-32deg) scale(1.06); }
}

@keyframes floatDot {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  100% { transform: translate3d(24px, -28px, 0) scale(1.25); }
}

@media (max-width: 640px) {
  .s5, .s6, .d1, .d2 {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .m3-shape, .m3-dot {
    animation: none !important;
  }
}
</style>
