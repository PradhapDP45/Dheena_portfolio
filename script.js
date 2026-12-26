(() => {
  const FRAME_COUNT = 121;
  const DAMPING = 10;

  const canvas = document.getElementById("scroll-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const frames = new Array(FRAME_COUNT).fill(null);

  let viewportWidth = 0;
  let viewportHeight = 0;
  let targetProgress = 0;
  let currentProgress = 0;
  let lastRenderedFrame = -1;
  let needsDraw = true;
  let lastTime = performance.now();

  function framePath(index) {
    const number = String(index + 1).padStart(3, "0");
    return `frames/ezgif-frame-${number}.jpg`;
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;

    canvas.width = Math.round(viewportWidth * dpr);
    canvas.height = Math.round(viewportHeight * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    targetProgress = getScrollProgress();
    needsDraw = true;
  }

  function getScrollProgress() {
    const scrollTop =
      window.scrollY ??
      document.documentElement.scrollTop ??
      document.body.scrollTop ??
      0;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) return 0;
    return Math.min(1, Math.max(0, scrollTop / maxScroll));
  }

  function drawCover(source, alpha) {
    if (!source) return;
    const srcW = source.width || source.naturalWidth;
    const srcH = source.height || source.naturalHeight;
    if (!srcW || !srcH) return;

    const scale = Math.max(viewportWidth / srcW, viewportHeight / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const offsetX = (viewportWidth - drawW) * 0.5;
    const offsetY = (viewportHeight - drawH) * 0.5;

    ctx.globalAlpha = alpha;
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  }

  function findNearestLoaded(index) {
    if (frames[index]) return frames[index];
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      if (index - offset >= 0 && frames[index - offset]) return frames[index - offset];
      if (index + offset < FRAME_COUNT && frames[index + offset]) return frames[index + offset];
    }
    return null;
  }

  function render(frameFloat) {
    const idxA = Math.min(FRAME_COUNT - 1, Math.max(0, Math.floor(frameFloat)));
    const idxB = Math.min(FRAME_COUNT - 1, idxA + 1);
    const blend = frameFloat - idxA;

    const frameA = findNearestLoaded(idxA);
    if (!frameA) return;

    drawCover(frameA, 1);

    const frameB = frames[idxB];
    if (frameB && idxB !== idxA && blend > 0.01) {
      drawCover(frameB, blend);
    }

    ctx.globalAlpha = 1;
  }

  function preloadFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = async () => {
        try {
          if (img.decode) {
            await img.decode();
          }
          if ("createImageBitmap" in window) {
            frames[index] = await createImageBitmap(img);
          } else {
            frames[index] = img;
          }
        } catch {
          frames[index] = img;
        }

        const activeIndex = Math.round(currentProgress * (FRAME_COUNT - 1));
        if (Math.abs(index - activeIndex) <= 2 || lastRenderedFrame === -1) {
          needsDraw = true;
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = framePath(index);
    });
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    const diff = targetProgress - currentProgress;
    if (Math.abs(diff) > 0.00005) {
      currentProgress += diff * (1 - Math.exp(-DAMPING * dt));
      needsDraw = true;
    } else if (currentProgress !== targetProgress) {
      currentProgress = targetProgress;
      needsDraw = true;
    }

    if (needsDraw) {
      const frameFloat = currentProgress * (FRAME_COUNT - 1);
      render(frameFloat);
      lastRenderedFrame = frameFloat;
      needsDraw = false;
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener(
    "scroll",
    () => {
      targetProgress = getScrollProgress();
    },
    { passive: true }
  );

  window.addEventListener("resize", resizeCanvas, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", resizeCanvas, { passive: true });
  }
  window.addEventListener(
    "load",
    () => {
      targetProgress = getScrollProgress();
      needsDraw = true;
    },
    { passive: true }
  );

  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(() => {
      targetProgress = getScrollProgress();
    });
    ro.observe(document.body);
  }

  const navToggle = document.querySelector(".nav-toggle");
  const mobileMenu = document.getElementById("mobile-menu");

  function setMenuOpen(isOpen) {
    if (!navToggle || !mobileMenu) return;
    navToggle.setAttribute("aria-expanded", String(isOpen));
    mobileMenu.hidden = !isOpen;
  }

  if (navToggle && mobileMenu) {
    navToggle.addEventListener("click", () => {
      const expanded = navToggle.getAttribute("aria-expanded") === "true";
      setMenuOpen(!expanded);
    });

    mobileMenu.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    });

    window.addEventListener(
      "resize",
      () => {
        if (window.innerWidth > 640) {
          setMenuOpen(false);
        }
      },
      { passive: true }
    );
  }

  resizeCanvas();
  targetProgress = getScrollProgress();
  currentProgress = targetProgress;

  // Load first frame immediately, then preload remaining frames.
  preloadFrame(0).then(() => {
    for (let i = 1; i < FRAME_COUNT; i++) {
      preloadFrame(i);
    }
  });

  requestAnimationFrame(tick);
})();
