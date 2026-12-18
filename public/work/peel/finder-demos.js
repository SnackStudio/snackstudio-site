// Scene artwork and animation cues from filesunwrapped.com/home.js.
(function () {
  var W = 560;
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function fit() {
    document.querySelectorAll(".scene").forEach(function (s) {
      s.querySelector(".canvas").style.transform = "scale(" + (s.clientWidth / W) + ")";
    });
  }
  fit();
  window.addEventListener("resize", fit);

  function $(root, sel) { return root.querySelector(sel); }
  function cursorTo(sc, x, y, ms) {
    var c = $(sc, ".cursor"); if (!c) return;
    c.style.transition = ms ? "transform " + ms + "ms cubic-bezier(.45,0,.2,1)" : "none";
    c.style.transform = "translate(" + x + "px," + y + "px)";
    c._x = x; c._y = y;
  }
  function click(sc, alt) {
    var c = $(sc, ".cursor"); if (!c) return;
    c.classList.remove("press"); void c.offsetWidth; c.classList.add("press");
    var r = document.createElement("span");
    r.className = "ripple" + (alt ? " alt" : "");
    r.style.left = (c._x + 2) + "px"; r.style.top = (c._y + 2) + "px";
    $(sc, ".canvas").appendChild(r);
    setTimeout(function () { r.remove(); }, 600);
  }
  var COLORS = ["#ff8a3d", "#ffc23d", "#2f7a3a", "#f26b1d", "#ffd27a"];
  function sparkle(sc, x, y) {
    for (var i = 0; i < 10; i++) {
      var s = document.createElement("span");
      s.className = "spark";
      var a = i / 10 * Math.PI * 2, dist = 34 + Math.random() * 26;
      s.style.left = x + "px"; s.style.top = y + "px";
      s.style.background = COLORS[i % COLORS.length];
      s.style.setProperty("--dx", (Math.cos(a) * dist).toFixed(0) + "px");
      s.style.setProperty("--dy", (Math.sin(a) * dist).toFixed(0) + "px");
      $(sc, ".canvas").appendChild(s);
      setTimeout(function (n) { n.remove(); }, 750, s);
    }
  }
  function cls(sc, name, on) { sc.classList.toggle(name, on !== false); }
  function item(sc, key) { return $(sc, '.item[data-i="' + key + '"]'); }

  var SCENES = {
    open: {
      loop: 7200,
      reset: function (sc) {
        cls(sc, "opened", false);
        var z = item(sc, "zip"); z.classList.remove("sel", "pop");
        cursorTo(sc, 470, 300, 0);
      },
      still: function (sc) { cls(sc, "opened"); cursorTo(sc, 480, 310, 0); },
      steps: [
        [500, function (sc) { cursorTo(sc, 78, 110, 850); }],
        [1450, function (sc) { click(sc); item(sc, "zip").classList.add("sel"); }],
        [1650, function (sc) { click(sc); }],
        [1800, function (sc) { item(sc, "zip").classList.add("pop"); sparkle(sc, 80, 100); }],
        [2250, function (sc) { cls(sc, "opened"); }],
        [2700, function (sc) { cursorTo(sc, 480, 320, 900); }]
      ]
    },
    menu: {
      loop: 8200,
      reset: function (sc) {
        ["menu-open", "hud-on"].forEach(function (n) { cls(sc, n, false); });
        item(sc, "arc").classList.remove("sel");
        var out = item(sc, "out"); out.classList.remove("new"); out.classList.add("hidden");
        $(sc, '[data-i="peel"]').classList.remove("hit");
        $(sc, ".hud .pc").textContent = "0%";
        $(sc, ".hud .tx").textContent = "Peeling project-assets.7z";
        cursorTo(sc, 460, 300, 0);
      },
      still: function (sc) {
        var out = item(sc, "out"); out.classList.remove("hidden");
        cursorTo(sc, 480, 310, 0);
      },
      steps: [
        [400, function (sc) { cursorTo(sc, 78, 104, 800); }],
        [1300, function (sc) { click(sc, true); item(sc, "arc").classList.add("sel"); cls(sc, "menu-open"); }],
        [1900, function (sc) { cursorTo(sc, 150, 236, 650); }],
        [2500, function (sc) { $(sc, '[data-i="peel"]').classList.add("hit"); }],
        [2750, function (sc) { click(sc); }],
        [2900, function (sc) { cls(sc, "menu-open", false); cls(sc, "hud-on"); count(sc); }],
        [3200, function (sc) { cursorTo(sc, 470, 160, 900); }],
        [4800, function (sc) { $(sc, ".hud .tx").textContent = "Done"; }],
        [5000, function (sc) { var out = item(sc, "out"); out.classList.remove("hidden"); out.classList.add("new"); sparkle(sc, 204, 100); }],
        [5900, function (sc) { cls(sc, "hud-on", false); }]
      ]
    },
    look: {
      loop: 6200,
      reset: function (sc) { cls(sc, "ql-open", false); },
      still: function (sc) { cls(sc, "ql-open"); },
      steps: [
        [700, function (sc) { press(sc); cls(sc, "ql-open"); }],
        [4200, function (sc) { press(sc); cls(sc, "ql-open", false); }]
      ]
    },
    spot: {
      loop: 7200,
      reset: function (sc) { ["spot-open", "spot-found", "spot-pick"].forEach(function (n) { cls(sc, n, false); }); $(sc, ".spot-t").textContent = ""; },
      still: function (sc) { ["spot-open", "spot-found", "spot-pick"].forEach(function (n) { cls(sc, n); }); $(sc, ".spot-t").textContent = "front"; },
      steps: [
        [500, function (sc) { cls(sc, "spot-open"); }],
        [1000, function (sc) { typeInto(sc, ".spot-t", "front", 130); }],
        [1750, function (sc) { cls(sc, "spot-found"); }],
        [2900, function (sc) { cls(sc, "spot-pick"); }],
        [5600, function (sc) { cls(sc, "spot-open", false); }]
      ]
    },
    lock: {
      loop: 8600,
      reset: function (sc) {
        ["pw-open", "pw-done", "unlocked", "wrong", "shake"].forEach(function (n) { cls(sc, n, false); });
        item(sc, "arc").classList.remove("sel");
        var out = item(sc, "out"); out.classList.remove("new"); out.classList.add("hidden");
        $(sc, ".field").innerHTML = "";
        cursorTo(sc, 470, 300, 0);
      },
      still: function (sc) { var out = item(sc, "out"); out.classList.remove("hidden"); cursorTo(sc, 480, 310, 0); },
      steps: [
        [400, function (sc) { cursorTo(sc, 78, 104, 800); }],
        [1300, function (sc) { click(sc); item(sc, "arc").classList.add("sel"); }],
        [1480, function (sc) { click(sc); }],
        [1650, function (sc) { cls(sc, "pw-open"); }],
        [2150, function (sc) { type(sc, 5); }],
        [2500, function (sc) { cursorTo(sc, 372, 248, 700); }],
        [3300, function (sc) { okClick(sc); }],
        [3450, function (sc) { cls(sc, "shake"); cls(sc, "wrong"); }],
        [3950, function (sc) { cls(sc, "shake", false); $(sc, ".field").innerHTML = ""; }],
        [4150, function (sc) { type(sc, 9); }],
        [5300, function (sc) { cls(sc, "wrong", false); okClick(sc); }],
        [5450, function (sc) { cls(sc, "unlocked"); }],
        [6000, function (sc) { cls(sc, "pw-done"); }],
        [6300, function (sc) { var out = item(sc, "out"); out.classList.remove("hidden"); out.classList.add("new"); sparkle(sc, 204, 100); }],
        [6600, function (sc) { cursorTo(sc, 480, 320, 900); }]
      ]
    }
  };
  function press(sc) { var k = $(sc, ".key"); k.classList.add("down"); setTimeout(function () { k.classList.remove("down"); }, 180); }
  function typeInto(sc, sel, text, gap) {
    var el = $(sc, sel); el.textContent = "";
    text.split("").forEach(function (ch, i) { setTimeout(function () { el.textContent += ch; }, i * gap); });
  }
  function type(sc, n) {
    var f = $(sc, ".field");
    for (var i = 0; i < n; i++) setTimeout(function () { var d = document.createElement("i"); d.textContent = "•"; f.appendChild(d); }, i * 95);
  }
  function okClick(sc) { click(sc); var b = $(sc, ".ok"); b.classList.add("press"); setTimeout(function () { b.classList.remove("press"); }, 160); }
  function count(sc) {
    var pc = $(sc, ".hud .pc"), start = performance.now();
    (function tick(now) {
      var t = Math.min(1, (now - start) / 1700);
      pc.textContent = Math.round(100 * (1 - Math.pow(1 - t, 2))) + "%";
      if (t < 1) requestAnimationFrame(tick);
    })(start);
  }

  var controls = Array.from(document.querySelectorAll(".peel-demos-nav a"));
  var demos = new Map();
  document.querySelectorAll(".peel-stage .scene").forEach(function (sc) {
    var def = SCENES[sc.dataset.scene];
    var panel = sc.closest("article");
    var replay = panel.querySelector(".peel-replay");
    var timers = [];

    function showResult() {
      timers.forEach(clearTimeout);
      timers = [];
      sc.classList.remove("playing");
      replay.removeAttribute("aria-disabled");
      def.reset(sc);
      def.still(sc);
    }

    function play() {
      if (panel.hidden || motion.matches || timers.length) return;
      def.reset(sc);
      sc.classList.add("playing");
      replay.setAttribute("aria-disabled", "true");
      def.steps.forEach(function (step) {
        timers.push(setTimeout(function () { step[1](sc); }, step[0]));
      });
      timers.push(setTimeout(showResult, def.loop));
    }

    function updateMotion() {
      replay.hidden = motion.matches;
      showResult();
    }

    updateMotion();
    motion.addEventListener("change", updateMotion);
    replay.addEventListener("click", play);
    demos.set("#" + panel.id, { panel, play, showResult });
  });

  function selectDemo(hash, animate) {
    var active = demos.get(hash) || demos.get(controls[0].hash);
    for (var [key, demo] of demos) {
      var selected = demo === active;
      demo.panel.hidden = !selected;
      if (!selected) demo.showResult();
      var control = controls.find(function (link) { return link.hash === key; });
      if (selected) control.setAttribute("aria-current", "true");
      else control.removeAttribute("aria-current");
    }
    fit();
    if (animate) active.play();
  }

  selectDemo(location.hash, false);
  var entered = false;
  var stage = document.querySelector(".peel-guide");
  var observer = new IntersectionObserver(function (entries) {
    if (!entries[0].isIntersecting) return;
    entered = true;
    observer.disconnect();
    selectDemo(location.hash, true);
  });
  observer.observe(stage);
  controls.forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      selectDemo(link.hash, true);
    });
  });
  window.addEventListener("hashchange", function () {
    if (demos.has(location.hash) || location.hash === "#walkthrough") {
      selectDemo(location.hash, entered);
    }
  });
})();
