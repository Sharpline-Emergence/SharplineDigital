/**
 * Sharpline Digital — Nav & Footer Includes
 * Fetches /nav.html and /footer.html and injects them into
 * placeholder divs, then wires up mobile toggle + (on hero pages)
 * the scroll-to-solid nav behavior.
 *
 * TO USE ON A PAGE:
 *   <link rel="stylesheet" href="/nav-footer.css">
 *   ...
 *   <div id="nav-placeholder"></div>
 *   ... page content ...
 *   <div id="footer-placeholder"></div>
 *   <script src="/includes.js"></script>
 *
 * FOR PAGES WITH A TRANSPARENT HERO (homepage, city landing pages):
 *   Add class="has-hero" to <body>. The nav will float transparent
 *   over the hero and solidify on scroll. Every other page gets a
 *   solid, sticky nav by default — no extra markup needed.
 * FOR CONVERSION-FOCUSED PAGES (e.g. quote.html) THAT WANT THE MINIMAL
 * "logo + back to home" NAV INSTEAD OF THE FULL 7-LINK NAV:
 *   <div id="nav-placeholder" data-nav="minimal"></div>
 *
 * Active-page highlighting: the nav link matching the current path
 * automatically gets class="active" — no per-page markup needed.
 */
// Leaves Peter's own visits out of Google Analytics, in any browser where he
// switched counting off at /sandbox/my-visits.html. This runs before Analytics
// loads, because every page waits until after 'load' to fetch it.
try {
  if (localStorage.getItem('sl-dont-count') === 'yes') window['ga-disable-G-SN2ZMHV0FJ'] = true;
} catch (e) { /* storage blocked: the visit is counted as normal */ }

(function () {
  function highlightActiveLink() {
    var path = window.location.pathname.replace(/\/$/, '') || '/';
    document.querySelectorAll('.nav-links a').forEach(function (link) {
      var linkPath = link.getAttribute('href');
      if (!linkPath) return;
      linkPath = linkPath.replace(/\/$/, '') || '/';
      if (linkPath === path) link.classList.add('active');
    });
  }

  function initNavBehavior() {
    highlightActiveLink();
    var nav = document.getElementById('mainNav');
    var toggle = document.getElementById('navToggle');
    var navLinks = document.getElementById('navLinks');

    // Mobile menu toggle — needed on every page
    if (toggle && navLinks) {
      toggle.addEventListener('click', function () {
        navLinks.classList.toggle('open');
      });
      navLinks.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () {
          navLinks.classList.remove('open');
        });
      });
    }

    // Smooth scroll for in-page anchors, with nav-height offset
    document.querySelectorAll('a[href^="#"], a[href^="/#"]').forEach(function (anchor) {
      anchor.addEventListener('click', function (e) {
        var hash = this.getAttribute('href').split('#')[1];
        var target = hash && document.getElementById(hash);
        if (target) {
          e.preventDefault();
          var top = target.getBoundingClientRect().top + window.scrollY - 72;
          window.scrollTo({ top: top, behavior: 'smooth' });
        }
      });
    });

    // Transparent-over-hero behavior — opt in via <body class="has-hero">
    if (nav && document.body.classList.contains('has-hero')) {
      window.addEventListener('scroll', function () {
        if (window.scrollY > 60) {
          nav.style.background = 'rgba(10,22,40,0.97)';
          nav.style.position = 'fixed';
          nav.style.backdropFilter = 'blur(8px)';
        } else {
          nav.style.background = 'transparent';
          nav.style.position = 'absolute';
          nav.style.backdropFilter = 'none';
        }
      }, { passive: true });
    }
  }

  // Loads the chat widget as a real script tag appended to the page.
  // (Scripts inside HTML injected via outerHTML/innerHTML never execute —
  // this is the workaround, and it also means the widget loads once,
  // site-wide, independent of the footer markup itself.)
  function loadChatWidget() {
    if (document.getElementById('sl-chat-widget-script')) return; // avoid double-loading
    var s = document.createElement('script');
    s.id = 'sl-chat-widget-script';
    s.src = '/sharpline-chat-widget.js';
    document.body.appendChild(s);
  }

  // Nav and footer are now inlined into every page's HTML at build time
  // (see build.py) instead of being fetched at runtime. This removes two
  // blocking network round-trips and the nav/footer pop-in on every load.
  function init() {
    initNavBehavior();
    // Chat widget isn't needed for the first view — load it once the page
    // has finished loading so it never competes with the important stuff.
    if (document.readyState === 'complete') {
      setTimeout(loadChatWidget, 1000);
    } else {
      window.addEventListener('load', function () { setTimeout(loadChatWidget, 1000); });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
