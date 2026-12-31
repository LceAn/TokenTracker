import React, { useLayoutEffect, useMemo, useState, useRef, useEffect } from "react";
import { copy } from "../../../lib/copy";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";


import { monthTicks } from "./HeatmapCalendar.jsx";
import { HeatmapDayDetail } from "./HeatmapDayDetail.jsx";

export const PALETTES = {
  ocean: {
    light: ["#e8eef4", "#c4def6", "#83bdf0", "#3e90e5", "#165fc6"],
    dark: ["#303842", "#284864", "#356f9f", "#59a9e7", "#a5e1ff"],
  },
  emerald: {
    light: ["#e7efec", "#bcebd8", "#76d5b4", "#2ab78e", "#047b64"],
    dark: ["#2b3735", "#1b524a", "#21866f", "#31bf99", "#8af1cd"],
  },
  neon: {
    light: ["#eeeaf4", "#ddcff9", "#baa1f1", "#9260df", "#6b31bb"],
    dark: ["#393443", "#4e3b70", "#7756ac", "#ac89f6", "#e4c3ff"],
  },
  amber: {
    light: ["#f1eeea", "#fae1ae", "#f9bc62", "#ed8b2a", "#be5211"],
    dark: ["#3d352e", "#694422", "#ae6527", "#f4a041", "#ffdc91"],
  },
};

function shadeColor(hex, factor) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const num = parseInt(m[1], 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  const c = (n) => Math.max(0, Math.min(255, Math.round(n * factor)));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

function rotatePoint(x, y, z, yaw, pitch) {
  // 1. 绕 Z 轴旋转 yaw (左右自转偏航)
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const x1 = x * cosY - y * sinY;
  const y1 = x * sinY + y * cosY;
  const z1 = z;

  // 2. 绕 X 轴旋转 pitch (上下俯仰)
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cosP - z1 * sinP;
  const z2 = y1 * sinP + z1 * cosP;

  return { x: x2, y: y2, z: z2 };
}

// Draw labels in screen pixels so they stay readable on a narrow dashboard
// and upright while orbiting. Skip overlapping ticks at oblique angles.
function paintMonths(ctx, ticks, scale, tx, ty, ratio, dark) {
  if (!ticks.length) return;
  ctx.resetTransform();
  ctx.font = `${10 * ratio}px "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = dark ? "#a0acbb" : "#667589";
  // Thin the whole axis at one cadence, rather than dropping an arbitrary
  // month when a long label happens to follow a four-week gap.
  let longest = 0;
  for (const tick of ticks) {
    longest = Math.max(longest, ctx.measureText(tick.label).width);
  }
  const span = Math.abs(ticks.at(-1).x - ticks[0].x) * scale;
  const stride = Math.max(1, Math.ceil((longest + 6 * ratio) * (ticks.length - 1) / Math.max(1, span)));
  for (let i = 0; i < ticks.length; i += stride) {
    const tick = ticks[i];
    const half = ctx.measureText(tick.label).width / 2;
    const px = tx + tick.x * scale;
    if (px < 0 || px > ctx.canvas.width) continue;
    const x = Math.min(ctx.canvas.width - half, Math.max(half, px));
    const y = ty + tick.y * scale + 5 * ratio;
    ctx.fillText(tick.label, x, y);
  }
}

function HeatmapCanvas({ cells, floor, ticks, isDark, view, hovered, onHover, onLeave, dragging }) {
  const ref = useRef(null);
  const transform = useRef(null);
  const [size, setSize] = useState(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const update = () => {
      const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      setSize((old) => old?.width === width && old.height === height ? old : { width, height, ratio });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!size?.width || !size.height) return;
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const { width, height } = size;
    const [x, y, w, h] = view;
    const space = ticks.length ? size.ratio * 19 : 0;
    const scale = Math.min(width / w, Math.max(1, height - space) / h);
    const tx = (width - w * scale) / 2 - x * scale;
    const ty = (height - space - h * scale) / 2 - y * scale;
    transform.current = { scale, tx, ty };
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, tx, ty);
    ctx.lineWidth = 0.6 * size.ratio / scale;
    ctx.lineJoin = "round";
    ctx.fillStyle = isDark ? "rgb(166 204 240 / 4%)" : "rgb(94 134 170 / 5%)";
    ctx.strokeStyle = isDark ? "rgb(191 218 249 / 17%)" : "rgb(94 134 170 / 22%)";
    ctx.fill(new Path2D(floor));
    ctx.stroke(new Path2D(floor));
    ctx.lineWidth = 0.24;
    const gradients = new Map();
    for (const cell of cells) {
      ctx.setTransform(scale, 0, 0, scale, tx + cell.origin.x * scale, ty + cell.origin.y * scale);
      for (const face of cell.renderedFaces) {
        let paint = face.fill;
        if (face.shade && ctx.createLinearGradient) {
          // Reuse the vertical side gradient for all columns of the same height.
          if (!gradients.has(face)) {
            const shade = ctx.createLinearGradient(0, cell.topY, 0, 0);
            shade.addColorStop(0, face.fill);
            shade.addColorStop(1, face.shade);
            gradients.set(face, shade);
          }
          paint = gradients.get(face);
        }
        ctx.fillStyle = ctx.strokeStyle = paint;
        ctx.fill(face.path);
        ctx.stroke(face.path);
        if (hovered === cell.key) {
          ctx.fillStyle = "rgb(255 255 255 / 15%)";
          ctx.fill(face.path);
        }
      }
    }
    paintMonths(ctx, ticks, scale, tx, ty, size.ratio, isDark);
    ctx.resetTransform();
  }, [size, view, cells, ticks, isDark, floor, hovered]);

  function inspect(event) {
    if (dragging.current || !transform.current || !size) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const { scale, tx, ty } = transform.current;
    const x = ((event.clientX - rect.left) * size.width / (rect.width || canvas.clientWidth) - tx) / scale;
    const y = ((event.clientY - rect.top) * size.height / (rect.height || canvas.clientHeight) - ty) / scale;
    const ctx = canvas.getContext("2d");
    // Reverse painter's order picks the front face at overlaps.
    for (let i = cells.length - 1; i >= 0; i--) {
      const cell = cells[i];
      const dx = x - cell.origin.x;
      const dy = y - cell.origin.y;
      if (Math.abs(dx) > cell.reach || Math.abs(dy) > cell.reach) continue;
      if (!cell.renderedFaces.some(face => ctx.isPointInPath(face.path, dx, dy))) continue;
      onHover(cell, (tx + cell.origin.x * scale) / size.ratio,
        (ty + (cell.origin.y + cell.topY) * scale) / size.ratio, (ty + cell.origin.y * scale) / size.ratio);
      return;
    }
    onLeave();
  }

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={copy("heatmap.iso.aria")}
      className="block h-full w-full"
      width={size?.width || 1}
      height={size?.height || 1}
      onMouseMove={inspect}
      onMouseLeave={onLeave}
    />
  );
}

export function ActivityHeatmap3D({
  weeks,
  palette = "auto",
  months,
  axis,
  inline = false,
  onExpand,
  isDark = false,
  interactive = false,
  autoRotateInit = false, // 默认是否自动缓缓旋转
  onResetViewRef = null,  // 外部句柄，用来重置视角
}) {
  const { formatTokensTooltip } = useTokenFormat();

  const selectedTheme = PALETTES[palette] || (palette === "auto" ? PALETTES.emerald : null);
  const colors = selectedTheme
    ? (isDark ? selectedTheme.dark : selectedTheme.light)
    : (Array.isArray(palette) ? palette : (isDark ? PALETTES.emerald.dark : PALETTES.emerald.light));
  const defaultYaw = 0.29;
  const defaultPitch = 1.02;

  const [angle, setAngle] = useState({ yaw: defaultYaw, pitch: defaultPitch });
  const [autoRotate, setAutoRotate] = useState(autoRotateInit);
  const [zoom, setZoom] = useState(1.0);
  const canvasMode = useMemo(() => interactive && typeof Path2D !== "undefined" &&
    typeof ResizeObserver !== "undefined" && Boolean(document.createElement("canvas").getContext("2d")), [interactive]);

  // 双向绑定重置视角句柄
  useEffect(() => {
    if (onResetViewRef) {
      onResetViewRef.current = {
        reset: () => {
          cancelAnimationFrame(rafRef.current);
          setHoveredCell(null);
          setAngle({ yaw: defaultYaw, pitch: defaultPitch });
          setAutoRotate(false);
          setZoom(1.0);
          // 触发波浪生长入场动画
          triggerGrowthWave();
        },
        toggleAutoRotate: (val) => {
          setAutoRotate(val);
        }
      };
    }
  }, [onResetViewRef]);

  // 2. 交互与物理惯性 refs

  const containerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  const angleStartRef = useRef({ yaw: defaultYaw, pitch: defaultPitch });
  const velocityRef = useRef({ x: 0, y: 0 });
  const lastMousePosRef = useRef({ x: 0, y: 0, time: 0 });
  const rafRef = useRef(null);
  const dragListeners = useRef(null);

  // 3. Voxel 高度波浪生长动画
  const [growthWave, setGrowthWave] = useState(0); // 范围 0 到 1
  // RAF handles tracked in refs so we can cancel on unmount / re-trigger.
  // Without these, rapid `interactive` toggles overlapped multiple RAF chains
  // all racing into setGrowthWave, and unmount could fire setState on a dead
  // component.
  const growthRafRef = useRef(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const triggerGrowthWave = () => {
    if (growthRafRef.current) cancelAnimationFrame(growthRafRef.current);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setGrowthWave(1);
      return;
    }
    setGrowthWave(0);
    const start = performance.now();
    const duration = 760;
    const anim = (now) => {
      if (!mountedRef.current) return;
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - progress, 3);
      setGrowthWave(ease);
      if (progress < 1) {
        growthRafRef.current = requestAnimationFrame(anim);
      } else {
        growthRafRef.current = null;
      }
    };
    growthRafRef.current = requestAnimationFrame(anim);
  };

  useEffect(() => {
    // 首次加载或在 interactive 改变时触发一次生长动画
    triggerGrowthWave();
    return () => {
      if (growthRafRef.current) cancelAnimationFrame(growthRafRef.current);
    };
  }, [interactive]);

  // 4. 自动旋转定时器 — pauses when tab is hidden or user prefers reduced
  // motion, so a backgrounded dashboard doesn't burn CPU re-rendering 365
  // voxels at 60fps.
  useEffect(() => {
    if (!autoRotate) return;
    if (typeof window === "undefined") return;
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;
    let animRaf;
    let lastFrame = performance.now();
    const tick = (now) => {
      const delta = Math.min(60, now - lastFrame);
      lastFrame = now;
      if (isDraggingRef.current || document.visibilityState === "hidden") {
        animRaf = requestAnimationFrame(tick);
        return;
      }
      setAngle((prev) => ({
        yaw: prev.yaw + delta * 0.00012,
        pitch: prev.pitch,
      }));
      animRaf = requestAnimationFrame(tick);
    };
    animRaf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animRaf);
  }, [autoRotate]);

  // 5. 拖拽事件监听器
  const handleStart = (clientX, clientY) => {
    if (!interactive) return;
    isDraggingRef.current = true;
    moved.current = false;
    setHoveredCell(null);
    dragStartRef.current = { x: clientX, y: clientY };
    angleStartRef.current = { yaw: angle.yaw, pitch: angle.pitch };
    velocityRef.current = { x: 0, y: 0 };
    lastMousePosRef.current = { x: clientX, y: clientY, time: performance.now() };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  };

  const handleMove = (clientX, clientY) => {
    if (!isDraggingRef.current) return;
    const dx = clientX - dragStartRef.current.x;
    const dy = clientY - dragStartRef.current.y;
    if (Math.hypot(dx, dy) > 4) moved.current = true;
    if (!moved.current) return;

    const now = performance.now();
    const dt = now - lastMousePosRef.current.time;
    if (dt > 0) {
      // 计算滑动速度，为物理阻尼提供初速度
      velocityRef.current = {
        x: (clientX - lastMousePosRef.current.x) / dt,
        y: (clientY - lastMousePosRef.current.y) / dt,
      };
    }
    lastMousePosRef.current = { x: clientX, y: clientY, time: now };

    // 拖动灵敏度：水平拖动改变 yaw，垂直拖动改变 pitch（取负以实现直观的“抓取”推拉方向）
    const sensitivity = inline ? 0.009 : 0.005;
    const newYaw = angleStartRef.current.yaw - dx * sensitivity;
    // 限制 pitch 角度范围，避免翻转穿帮
    const maxPitch = Math.PI / 2.3;
    const newPitch = Math.max(0.25, Math.min(maxPitch, angleStartRef.current.pitch - dy * sensitivity));

    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => setAngle({ yaw: newYaw, pitch: newPitch }));
  };

  const handleEnd = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (!moved.current) return;
    if (autoRotate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    if (performance.now() - lastMousePosRef.current.time > 100) return;
    // 开启带阻尼的惯性旋转
    let speedX = -Math.max(-1.5, Math.min(1.5, velocityRef.current.x)) * 8; // 加上负号，与手势拖动方向一致
    let speedY = -Math.max(-1.5, Math.min(1.5, velocityRef.current.y)) * 8;

    const friction = 0.91; // 阻尼系数
    const inertiaTick = () => {
      if (isDraggingRef.current) return;
      speedX *= friction;
      speedY *= friction;

      if (Math.abs(speedX) < 0.01 && Math.abs(speedY) < 0.01) {
        return; // 停止
      }

      setAngle((prev) => {
        const nextYaw = prev.yaw + speedX * 0.005;
        const maxPitch = Math.PI / 2.3;
        const nextPitch = Math.max(0.25, Math.min(maxPitch, prev.pitch + speedY * 0.005));
        return { yaw: nextYaw, pitch: nextPitch };
      });

      rafRef.current = requestAnimationFrame(inertiaTick);
    };
    rafRef.current = requestAnimationFrame(inertiaTick);
  };

  // 6. Hover 数据与精致 Tooltip 状态
  const [hoveredCell, setHoveredCell] = useState(null);
  const [tooltipPos, setTooltipPos] = useState(null);

  function inspect(cell, x, y, bottom) {
    if (isDraggingRef.current || cell.key === hoveredCell?.key) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = inline ? rect.left : 0;
    const dy = inline ? rect.top : 0;
    setHoveredCell(cell);
    setTooltipPos({ x: x + dx, y: y + dy, bottom: bottom + dy });
  }

  // Cancel a pending drag even when the chart unmounts mid-gesture.
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      dragListeners.current?.();
    };
  }, []);

  // 监听鼠标滚轮/触控板双指缩放手势，完全支持 Mac trackpad 双指 pinch-to-zoom
  useEffect(() => {
    // Keep normal page scrolling over the inline chart.
    if (!interactive || inline || !containerRef.current) return;

    const handleWheel = (e) => {
      // 阻止默认页面滚动行为，仅缩放 3D 热力图
      e.preventDefault();
      setHoveredCell(null);

      // 适配 Mac 触控板，双指捏合缩放时的 deltaY 绝对值较小，普通鼠标滚轮 deltaY 较大
      // deltaY < 0 向上滚动 -> 放大 (Zoom In)
      // deltaY > 0 向下滚动 -> 缩小 (Zoom Out)
      const delta = -e.deltaY * 0.0025;

      setZoom((prev) => {
        const nextZoom = prev + delta;
        // 限制缩放比例在 0.5 到 3.0 倍之间，避免缩放过小或过大溢出
        return Math.max(0.5, Math.min(3.0, nextZoom));
      });
    };

    const container = containerRef.current;
    // 使用 passive: false 允许 preventDefault 阻止页面滚动
    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      container.removeEventListener("wheel", handleWheel);
    };
  }, [interactive, inline]);

  // 7. 三维空间投影计算
  const cells = useMemo(() => {
    const out = [];
    weeks.forEach((week, weekIdx) => {
      (Array.isArray(week) ? week : []).forEach((cell, dayIdx) => {
        if (!cell || cell.future) return;
        out.push({
          key: cell.day || `${weekIdx}-${dayIdx}`,
          col: weekIdx,
          row: dayIdx,
          level: cell.level || 0,
          value: cell.value || 0,
          day: cell.day,
          missing: cell.missing,
          grain: cell.grain,
          models: cell.models || null,
        });
      });
    });
    // Keep the same colour thresholds as the calendar. Height adds detail
    // within each band. Quantization limits the number of cached face paths.
    const peak = out.reduce((max, cell) => Math.max(max, cell.value), 0);
    return out.map(cell => ({
      ...cell,
      height: cell.value > 0
        ? 4 + Math.round(Math.pow(cell.value / peak, 0.72) * Math.min(inline ? 68 : 54, weeks.length * 2 + 8))
        : 1.1,
    }));
  }, [weeks, inline]);

  const stepX = 10;
  const stepY = axis ? 10 : inline ? 16 : 13;
  const scene = useMemo(() => {
    const halfWidth = weeks.length * stepX / 2;
    const halfDepth = (axis ? weeks[0]?.length || 1 : 7) * stepY / 2;
    const project = (x, y, z = 0) => rotatePoint(x, y, z, angle.yaw, angle.pitch);
    const corners = [
      project(-halfWidth, -halfDepth), project(halfWidth, -halfDepth),
      project(halfWidth, halfDepth), project(-halfWidth, halfDepth),
    ];
    const polygon = points => `M${points.map(p => `${p.x},${p.y}`).join(" L")} Z`;
    const floor = polygon(corners);
    const near = Math.cos(angle.yaw) > 0 ? 1 : -1;
    const ticks = (axis || (months ? monthTicks(weeks, months) : [])).map(tick => ({
      ...project((tick.index + 0.5) * stepX - halfWidth, near * halfDepth),
      label: tick.label,
    }));

    // All columns have the same footprint in orthographic projection.
    // Pick the two visible walls once, then translate each cached shape.
    const x = stepX * 0.39;
    const y = stepY * 0.39;
    const base = [project(-x, -y), project(x, -y), project(x, y), project(-x, y)];
    const edges = [
      { a: 0, b: 1, normal: project(0, -1) },
      { a: 1, b: 2, normal: project(1, 0) },
      { a: 2, b: 3, normal: project(0, 1) },
      { a: 3, b: 0, normal: project(-1, 0) },
    ].filter(edge => edge.normal.z > 0.001);
    const shapes = new Map();
    const face = (points, fill, shade) => {
      const d = polygon(points);
      return { d, fill, shade, path: canvasMode ? new Path2D(d) : null };
    };

    let minY = Math.min(...corners.map(p => p.y));
    const columns = cells.map(cell => {
      const origin = project((cell.col + .5) * stepX - halfWidth, (cell.row + .5) * stepY - halfDepth);
      const delay = .35 * cell.col / weeks.length;
      const progress = Math.max(0, Math.min(1, (growthWave - delay) / .65));
      const height = progress === 1 ? cell.height : Math.round(cell.height * progress);
      const topY = -height * Math.sin(angle.pitch);
      // Frame for the final heights, so the camera stays still during entry.
      minY = Math.min(minY, origin.y - cell.height * Math.sin(angle.pitch) - stepY);
      const key = `${cell.level}:${height}`;
      if (!shapes.has(key)) {
        const color = colors[cell.level] || colors[0];
        const roof = base.map(p => ({ x: p.x, y: p.y + topY }));
        const faces = edges.map(({ a, b, normal }) => {
          const light = 0.88 + normal.x * 0.17;
          return face([base[a], base[b], roof[b], roof[a]],
            shadeColor(color, light), shadeColor(color, light * (isDark ? .69 : .84)));
        });
        faces.push(face(roof, shadeColor(color, isDark ? 1.16 : 1.04)));
        shapes.set(key, faces);
      }
      return { ...cell, origin, topY, reach: stepY + height, renderedFaces: shapes.get(key) };
    });
    // Footprints determine occlusion. Sorting by column centres lets tall
    // buildings at the back cover the tips of the ones in front.
    columns.sort((a, b) => a.origin.z - b.origin.z);

    const maxX = Math.max(...corners.map(p => p.x)) + 6;
    const maxY = Math.max(...corners.map(p => p.y)) + 4;
    minY -= 4;
    const width = 2 * maxX / zoom;
    const height = (maxY - minY) / zoom;
    return { columns, floor, ticks, view: [-width / 2, (minY + maxY - height) / 2, width, height] };
  }, [angle, axis, canvasMode, cells, colors, growthWave, isDark, months, stepY, weeks, zoom]);

  if (cells.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-oai-gray-500 dark:text-oai-gray-400">
        {copy("heatmap.empty")}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-glass-skip=""
      className={`relative select-none outline-none ${
        interactive
          ? "cursor-grab active:cursor-grabbing w-full h-full flex items-center justify-center"
          : "w-full overflow-hidden flex justify-center"
      }`}
      style={{ touchAction: inline ? "pan-y" : "none" }}
      onClick={onExpand ? () => { if (!moved.current) onExpand(); } : undefined}
      onMouseDown={(e) => {
        if (!interactive || e.button !== 0) return;
        handleStart(e.clientX, e.clientY);
        // 绑定 window 级别的拖拽以支持移出 SVG 拖拽
        const moveHandler = (me) => handleMove(me.clientX, me.clientY);
        dragListeners.current?.();
        const upHandler = () => {
          handleEnd();
          dragListeners.current?.();
        };
        dragListeners.current = () => {
          window.removeEventListener("mousemove", moveHandler);
          window.removeEventListener("mouseup", upHandler);
          window.removeEventListener("blur", upHandler);
          dragListeners.current = null;
        };
        window.addEventListener("blur", upHandler);
        window.addEventListener("mousemove", moveHandler);
        window.addEventListener("mouseup", upHandler);
      }}
      onTouchStart={(e) => {
        if (!interactive || e.touches.length === 0) return;
        handleStart(e.touches[0].clientX, e.touches[0].clientY);
      }}
      onTouchMove={(e) => {
        if (!interactive || e.touches.length === 0) return;
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }}
      onTouchCancel={handleEnd}
      onTouchEnd={() => {
        if (!interactive) return;
        handleEnd();
      }}
    >
      {canvasMode ? (
        <HeatmapCanvas
          cells={scene.columns}
          view={scene.view}
          floor={scene.floor}
          ticks={scene.ticks}
          isDark={isDark}
          dragging={isDraggingRef}
          hovered={hoveredCell?.key}
          onHover={inspect}
          onLeave={() => setHoveredCell(null)}
        />
      ) : (
        <svg
          viewBox={scene.view.join(" ")}
          width="100%"
          height={interactive ? "100%" : undefined}
          role="img"
          aria-label={copy("heatmap.iso.aria")}
        >
          {scene.columns.map(cell => (
            <g
              key={cell.key}
              transform={`translate(${cell.origin.x} ${cell.origin.y})`}
              onMouseEnter={event => {
                if (!interactive) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const host = containerRef.current.getBoundingClientRect();
                inspect(cell, rect.left + rect.width / 2 - host.left, rect.top - host.top, rect.bottom - host.top);
              }}
              onMouseLeave={() => setHoveredCell(null)}
              style={{ filter: hoveredCell?.key === cell.key ? "brightness(1.2)" : undefined }}
            >
              {!interactive && cell.day && (
                <title>{copy("heatmap.tooltip.tokens", { day: cell.day, value: formatTokensTooltip(cell.value) })}</title>
              )}
              {cell.renderedFaces.map((face, idx) => (
                <path key={idx} d={face.d} fill={face.fill} stroke={face.fill} strokeWidth={0.25} strokeLinejoin="round" />
              ))}
            </g>
          ))}
        </svg>
      )}
      {interactive && hoveredCell && (
        <HeatmapDayDetail cell={hoveredCell} colors={colors} anchor={tooltipPos} host={inline ? null : containerRef} />
      )}
    </div>
  );
}

export default ActivityHeatmap3D;
