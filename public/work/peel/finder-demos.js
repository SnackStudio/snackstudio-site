// Finder scenes adapted from filesunwrapped.com.
// Scene artwork and animation cues from filesunwrapped.com/home.js.
(function () {
  var W = 560;
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function fit() {
    document.querySelectorAll(".scene").forEach(function (s) {
      s.querySelector(".canvas").style.transform = "scale(" + s.clientWidth / W + ")";
    });
  }
  fit();
  window.addEventListener("resize", fit);

  function $(root, sel) {
    return root.querySelector(sel);
  }
  function cursorTo(sc, x, y, ms) {
    var c = $(sc, ".cursor");
    if (!c) return;
    c.style.transition = ms ? "transform " + ms + "ms cubic-bezier(.45,0,.2,1)" : "none";
    c.style.transform = "translate(" + x + "px," + y + "px)";
    c._x = x;
    c._y = y;
  }
  function click(sc, alt) {
    var c = $(sc, ".cursor");
    if (!c) return;
    c.classList.remove("press");
    void c.offsetWidth;
    c.classList.add("press");
    var r = document.createElement("span");
    r.className = "ripple" + (alt ? " alt" : "");
    r.style.left = c._x + 2 + "px";
    r.style.top = c._y + 2 + "px";
    $(sc, ".canvas").appendChild(r);
    setTimeout(function () {
      r.remove();
    }, 600);
  }
  var COLORS = ["#ff8a3d", "#ffc23d", "#2f7a3a", "#f26b1d", "#ffd27a"];
  function sparkle(sc, x, y) {
    for (var i = 0; i < 10; i++) {
      var s = document.createElement("span");
      s.className = "spark";
      var a = (i / 10) * Math.PI * 2,
        dist = 34 + Math.random() * 26;
      s.style.left = x + "px";
      s.style.top = y + "px";
      s.style.background = COLORS[i % COLORS.length];
      s.style.setProperty("--dx", (Math.cos(a) * dist).toFixed(0) + "px");
      s.style.setProperty("--dy", (Math.sin(a) * dist).toFixed(0) + "px");
      $(sc, ".canvas").appendChild(s);
      setTimeout(
        function (n) {
          n.remove();
        },
        750,
        s,
      );
    }
  }
  function cls(sc, name, on) {
    sc.classList.toggle(name, on !== false);
  }
  function item(sc, key) {
    return $(sc, '.item[data-i="' + key + '"]');
  }

  var SCENES = {
    open: {
      loop: 7200,
      reset: function (sc) {
        cls(sc, "opened", false);
        var z = item(sc, "zip");
        z.classList.remove("sel", "pop");
        cursorTo(sc, 470, 300, 0);
      },
      still: function (sc) {
        cls(sc, "opened");
        cursorTo(sc, 480, 310, 0);
      },
      steps: [
        [
          500,
          function (sc) {
            cursorTo(sc, 78, 110, 850);
          },
        ],
        [
          1450,
          function (sc) {
            click(sc);
            item(sc, "zip").classList.add("sel");
          },
        ],
        [
          1650,
          function (sc) {
            click(sc);
          },
        ],
        [
          1800,
          function (sc) {
            item(sc, "zip").classList.add("pop");
            sparkle(sc, 80, 100);
          },
        ],
        [
          2250,
          function (sc) {
            cls(sc, "opened");
          },
        ],
        [
          2700,
          function (sc) {
            cursorTo(sc, 480, 320, 900);
          },
        ],
      ],
    },
    look: {
      loop: 6200,
      reset: function (sc) {
        cls(sc, "ql-open", false);
      },
      still: function (sc) {
        cls(sc, "ql-open");
      },
      steps: [
        [
          700,
          function (sc) {
            press(sc);
            cls(sc, "ql-open");
          },
        ],
        [
          4200,
          function (sc) {
            press(sc);
            cls(sc, "ql-open", false);
          },
        ],
      ],
    },
  };
  function press(sc) {
    var k = $(sc, ".key");
    k.classList.add("down");
    setTimeout(function () {
      k.classList.remove("down");
    }, 180);
  }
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
        timers.push(
          setTimeout(function () {
            step[1](sc);
          }, step[0]),
        );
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
  });
})();

const tabs = [...document.querySelectorAll("nav button")],
  panels = [...document.querySelectorAll("article")],
  copy = document.querySelector("#copy"),
  drop = copy.querySelector(".drop"),
  label = drop.querySelector("span"),
  ghost = copy.querySelector(".drag");
let timer;
function reset() {
  clearTimeout(timer);
  copy.classList.remove("done");
  label.textContent = "Desktop";
  ghost.style.animation = "none";
}
function send() {
  reset();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    copy.classList.add("done");
    label.textContent = "Copied · 25 bytes";
    return;
  }
  void ghost.offsetWidth;
  ghost.style.animation = "copyfile .58s ease both";
  timer = setTimeout(
    () => {
      copy.classList.add("done");
      label.textContent = "Copied · 25 bytes";
    },
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 580,
  );
}
drop.onclick = send;
copy.querySelector(".peel-replay").onclick = send;
drop.ondragover = (e) => e.preventDefault();
drop.ondrop = (e) => {
  e.preventDefault();
  send();
};
copy.querySelector(".pick").ondragstart = (e) => {
  reset();
  e.dataTransfer.setData("text/plain", "Launch notes.txt");
};
function select(i, play) {
  tabs.forEach((b, k) => {
    b.setAttribute("aria-pressed", i === k);
    panels[k].hidden = i !== k;
  });
  reset();
  window.dispatchEvent(new Event("resize"));
  if (play) panels[i].querySelector(".peel-replay").click();
}
tabs.forEach((b, i) => (b.onclick = () => select(i, true)));
select(0, false);

new ResizeObserver(
  () => frameElement && (frameElement.style.height = document.querySelector("main").offsetHeight + "px"),
).observe(document.querySelector("main"));
