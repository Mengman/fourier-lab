import { initHero } from './labs/hero.js';
import { initCh1 } from './labs/ch1_string.js';
import { initCh2 } from './labs/ch2_heat.js';
import { initCh3 } from './labs/ch3_transform.js';
import { initCh4 } from './labs/ch4_digital.js';
import { initCh5 } from './labs/ch5_audio.js';
import { initCh6 } from './labs/ch6_image.js';
import { initCh7 } from './labs/ch7_code.js';

initHero();
initCh1();
initCh2();
initCh3();
initCh4();
const ch5Api = initCh5();
initCh6();
initCh7(ch5Api);

// Active section highlight in sticky navigation
const navLinks = Array.from(document.querySelectorAll('.navlinks a[href^="#"]'));
const sections = navLinks
  .map((a) => document.querySelector(a.getAttribute('href')))
  .filter(Boolean);

if ('IntersectionObserver' in window && sections.length) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const id = `#${entry.target.id}`;
        navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
      }
    },
    { rootMargin: '-30% 0px -60% 0px' }
  );
  sections.forEach((sec) => observer.observe(sec));
}
