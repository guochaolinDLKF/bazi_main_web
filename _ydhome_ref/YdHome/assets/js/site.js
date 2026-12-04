/* ==========================================================================
   易德八字 · 官网交互
   - 星空与二十四节气环
   - 顶栏滚动状态 / 移动端菜单 / 区块高亮
   - 界面预览 Tabs
   - 滚动显现
   - 下载版本解析（读取 OSS buildList.json，失败时保留静态回退）
   ========================================================================== */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var header = document.getElementById("siteHeader");
  var page = document.body.getAttribute("data-page");

  /* ---------------------------------------------------------------------
     Starfield + 二十四节气环
     --------------------------------------------------------------------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildStarfield() {
    var svg = document.getElementById("starfield");
    if (!svg) return;
    var NS = "http://www.w3.org/2000/svg";
    var rand = mulberry32(19900518);
    var frag = document.createDocumentFragment();
    var i, star, r, x, y;

    for (i = 0; i < 190; i++) {
      x = Math.round(rand() * 1600);
      y = Math.round(rand() * 900);
      r = 0.45 + rand() * 1.15;
      star = document.createElementNS(NS, i % 17 === 0 ? "circle" : "circle");
      star.setAttribute("cx", x);
      star.setAttribute("cy", y);
      star.setAttribute("r", r.toFixed(2));
      star.setAttribute("class", "star");
      star.setAttribute("opacity", (0.1 + rand() * 0.55).toFixed(2));
      if (i % 21 === 0) {
        star.classList.add("is-twinkle");
        star.style.animationDelay = (-rand() * 7).toFixed(2) + "s";
        star.style.animationDuration = (5 + rand() * 5).toFixed(2) + "s";
      }
      frag.appendChild(star);
    }

    // 北斗七星：勺身四点 + 斗柄三点
    var dipper = [
      [1082, 206], [1128, 262], [1194, 250], [1238, 300],
      [1298, 268], [1352, 282], [1412, 238]
    ];
    var line = document.createElementNS(NS, "polyline");
    line.setAttribute("points", dipper.map(function (p) { return p[0] + "," + p[1]; }).join(" "));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "rgba(244,239,227,.16)");
    line.setAttribute("stroke-width", "0.8");
    line.setAttribute("stroke-linejoin", "round");
    frag.appendChild(line);
    // 斗身闭合
    var bowl = document.createElementNS(NS, "polyline");
    bowl.setAttribute("points", dipper.slice(0, 4).concat([dipper[0]]).map(function (p) { return p[0] + "," + p[1]; }).join(" "));
    bowl.setAttribute("fill", "none");
    bowl.setAttribute("stroke", "rgba(244,239,227,.09)");
    bowl.setAttribute("stroke-width", "0.8");
    frag.appendChild(bowl);

    dipper.forEach(function (p, idx) {
      var halo = document.createElementNS(NS, "circle");
      halo.setAttribute("cx", p[0]);
      halo.setAttribute("cy", p[1]);
      halo.setAttribute("r", idx === 3 ? 5.5 : 3.6);
      halo.setAttribute("fill", "rgba(207,227,215,.07)");
      frag.appendChild(halo);

      var s = document.createElementNS(NS, "circle");
      s.setAttribute("cx", p[0]);
      s.setAttribute("cy", p[1]);
      s.setAttribute("r", idx === 3 ? 1.9 : 1.5);
      s.setAttribute("fill", "#E9E2D2");
      s.setAttribute("opacity", "0.86");
      frag.appendChild(s);
    });

    svg.appendChild(frag);
  }

  function buildTermRing() {
    var group = document.getElementById("termLabels");
    if (!group) return;
    var terms = [
      "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
      "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
      "立秋", "处暑", "白露", "秋分", "寒露", "霜降",
      "立冬", "小雪", "大雪", "冬至", "小寒", "大寒"
    ];
    var NS = "http://www.w3.org/2000/svg";
    var cx = 360, cy = 360;
    var frag = document.createDocumentFragment();

    terms.forEach(function (term, i) {
      var angle = (-90 + i * 15) * Math.PI / 180;
      var cos = Math.cos(angle);
      var sin = Math.sin(angle);

      var tick = document.createElementNS(NS, "line");
      tick.setAttribute("x1", (cx + cos * 300).toFixed(2));
      tick.setAttribute("y1", (cy + sin * 300).toFixed(2));
      tick.setAttribute("x2", (cx + cos * 309).toFixed(2));
      tick.setAttribute("y2", (cy + sin * 309).toFixed(2));
      tick.setAttribute("stroke", "rgba(244,239,227,.28)");
      tick.setAttribute("stroke-width", "1");
      frag.appendChild(tick);

      var dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", (cx + cos * 300).toFixed(2));
      dot.setAttribute("cy", (cy + sin * 300).toFixed(2));
      dot.setAttribute("r", "1.6");
      dot.setAttribute("class", "term-dot");
      frag.appendChild(dot);

      var text = document.createElementNS(NS, "text");
      text.setAttribute("x", (cx + cos * 326).toFixed(2));
      text.setAttribute("y", (cy + sin * 326).toFixed(2));
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "middle");
      text.textContent = term;
      frag.appendChild(text);
    });

    group.appendChild(frag);
  }

  /* ---------------------------------------------------------------------
     Header / menu
     --------------------------------------------------------------------- */
  var menu = document.getElementById("mobileMenu");
  var menuToggle = document.getElementById("menuToggle");
  var menuOpen = false;

  function updateHeader() {
    if (!header) return;
    var shouldBeSolid = window.scrollY > 24 || page === "legal" || menuOpen;
    header.classList.toggle("is-scrolled", shouldBeSolid);
  }

  function setMenu(open, restoreFocus) {
    if (!menu || !menuToggle) return;
    menuOpen = open;
    document.body.classList.toggle("menu-open", open);
    menu.classList.toggle("is-open", open);
    menu.setAttribute("aria-hidden", String(!open));
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
    header.classList.toggle("is-menu-open", open);
    updateHeader();
    if (open) {
      var first = menu.querySelector("a");
      if (first) first.focus({ preventScroll: true });
    } else if (restoreFocus) {
      menuToggle.focus({ preventScroll: true });
    }
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", function () { setMenu(!menuOpen, true); });
  }
  if (menu) {
    menu.addEventListener("click", function (event) {
      var link = event.target.closest("a");
      if (link) setMenu(false, false);
    });
  }
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && menuOpen) setMenu(false, true);
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth > 900 && menuOpen) setMenu(false, false);
  });

  /* ---------------------------------------------------------------------
     Scroll: header state + section highlight
     --------------------------------------------------------------------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".nav-link"));
  var spySections = navLinks.map(function (link) {
    var id = link.getAttribute("href");
    return id && id.charAt(0) === "#" ? document.querySelector(id) : null;
  });

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      updateHeader();
      if (page !== "legal") {
        var y = window.scrollY + 160;
        var current = "";
        spySections.forEach(function (section) {
          if (section && section.offsetTop <= y) current = section.id;
        });
        navLinks.forEach(function (link) {
          link.classList.toggle("is-active", link.getAttribute("href") === "#" + current);
        });
      }
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("load", updateHeader);
  window.addEventListener("pageshow", updateHeader);
  updateHeader();
  requestAnimationFrame(updateHeader);
  setTimeout(updateHeader, 120);
  setTimeout(updateHeader, 600);
  onScroll();

  /* ---------------------------------------------------------------------
     Interface tabs
     --------------------------------------------------------------------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  if (tabs.length) {
    var panels = tabs.map(function (tab) {
      return document.getElementById(tab.getAttribute("aria-controls"));
    });

    function activateTab(index, moveFocus) {
      tabs.forEach(function (tab, i) {
        var selected = i === index;
        tab.classList.toggle("is-active", selected);
        tab.setAttribute("aria-selected", String(selected));
        tab.setAttribute("tabindex", selected ? "0" : "-1");
        if (panels[i]) panels[i].hidden = !selected;
      });
      // Keep the decorative app sidebar in sync with the previewed panel.
      var appNav = document.querySelectorAll(".app-nav-item");
      var sidebarMap = [0, 2, 3];
      if (appNav.length === 4) {
        appNav.forEach(function (item, i) {
          item.classList.toggle("is-active", i === sidebarMap[index]);
        });
      }
      if (moveFocus) tabs[index].focus();
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener("click", function () { activateTab(index, false); });
      tab.addEventListener("keydown", function (event) {
        var next = null;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        if (next !== null) {
          event.preventDefault();
          activateTab(next, true);
        }
      });
    });
  }

  /* ---------------------------------------------------------------------
     Reveal on scroll
     --------------------------------------------------------------------- */
  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if (reveals.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      reveals.forEach(function (el) { el.classList.add("is-in"); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
      reveals.forEach(function (el) { io.observe(el); });
    }
  }

  /* ---------------------------------------------------------------------
     Download resolver
     --------------------------------------------------------------------- */
  var OSS = "https://oss.ydzz.cc";
  var PLATFORM_DIR = { android: "Android", windows: "Windows" };

  function formatBuildDate(value) {
    var match = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(value || "");
    if (!match) return "";
    var month = String(match[2]).padStart(2, "0");
    var day = String(match[3]).padStart(2, "0");
    return match[1] + "." + month + "." + day;
  }

  function setVersionText(version, date) {
    if (version) {
      var label = /^v/i.test(version) ? version : "v" + version;
      document.querySelectorAll("[data-version]").forEach(function (el) { el.textContent = label; });
    }
    if (date) {
      document.querySelectorAll("[data-build-date]").forEach(function (el) { el.textContent = date; });
    }
  }

  function resolveDownloads() {
    var entries = Object.keys(PLATFORM_DIR);
    Promise.allSettled(entries.map(function (key) {
      var dir = PLATFORM_DIR[key];
      var url = OSS + "/package/" + dir + "/official/Release/buildList.json";
      return fetch(url, { cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (data) {
          var info = data && data.curVersionInfo;
          var file = info && info.fileList && info.fileList[0] && info.fileList[0].fileName;
          if (!info || !info.buildVersion || !file) throw new Error("unexpected build list");
          var env = info.buildEnv || "Release";
          return {
            key: key,
            version: info.buildVersion,
            date: formatBuildDate(info.buildTime),
            url: OSS + "/package/" + dir + "/official/" + env + "/" + info.buildVersion + "/" + file
          };
        });
    })).then(function (results) {
      var resolved = results
        .filter(function (result) { return result.status === "fulfilled"; })
        .map(function (result) { return result.value; });
      if (!resolved.length) return;

      resolved.forEach(function (item) {
        document.querySelectorAll('[data-download="' + item.key + '"]').forEach(function (link) {
          link.setAttribute("href", item.url);
          link.setAttribute("rel", "noopener");
        });
      });

      var primary = resolved.filter(function (item) { return item.key === "android"; })[0] || resolved[0];
      setVersionText(primary.version, primary.date);
    }).catch(function () {
      /* 保持页面内的静态回退链接，不打断浏览 */
    });
  }

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */
  buildStarfield();
  buildTermRing();
  resolveDownloads();

  if (page === "legal") {
    header.classList.add("is-scrolled");
  }
})();
