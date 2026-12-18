(() => {
  const canvas = document.getElementById("stage");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function rand(seed) {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function normalize(v) {
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / len, y: v.y / len, z: v.z / len };
  }

  function cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x,
    };
  }

  function tangentBasis(n) {
    const up = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const u = normalize(cross(up, n));
    const v = cross(n, u);
    return { u, v };
  }

  function offsetOnSphere(n, basis, du, dv) {
    return normalize({
      x: n.x + basis.u.x * du + basis.v.x * dv,
      y: n.y + basis.u.y * du + basis.v.y * dv,
      z: n.z + basis.u.z * du + basis.v.z * dv,
    });
  }

  let W = 0;
  let H = 0;
  let dpr = 1;
  let cx = 0;
  let cy = 0;
  let R = 0;
  let R_SPLIT = 0;

  const TILT_X = 0.2;
  const cosTilt = Math.cos(TILT_X);
  const sinTilt = Math.sin(TILT_X);
  let rotY = 0.42;

  // 34 dense, 4-level fractal Graph Databases distributed across the unit sphere
  const CLUSTER_COUNT = 34;
  const clusters = [];
  const surfaceDust = [];
  const meridianRings = [];

  function initSphereData() {
    clusters.length = 0;
    surfaceDust.length = 0;
    meridianRings.length = 0;

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let c = 0; c < CLUSTER_COUNT; c++) {
      const y = 1 - ((c + 0.5) / CLUSTER_COUNT) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * c;
      const hubPos = normalize({
        x: Math.cos(theta) * rad,
        y: y * 0.95,
        z: Math.sin(theta) * rad,
      });
      const basis = tangentBasis(hubPos);
      const seed = (c + 1) * 163;

      const isMajor = c % 2 === 0;
      const spread = isMajor ? 1.0 : 0.78;

      const subHubs = [];     // Level 1
      const leaves = [];      // Level 2
      const twigs = [];       // Level 3
      const filaments = [];   // Level 4 capillary web
      const webLinks = [];    // Intra-cluster Level-2 cross-links
      const twigLinks = [];   // Intra-cluster Level-3 cross-links

      const subCount = isMajor
        ? 16 + Math.floor(rand(seed + 1) * 7)
        : 11 + Math.floor(rand(seed + 1) * 5);

      for (let s = 0; s < subCount; s++) {
        const a = (s / subCount) * Math.PI * 2 + (rand(seed + s * 5) - 0.5) * 0.34;
        const d = (0.08 + Math.pow(rand(seed + s * 7 + 1), 0.78) * 0.22) * spread;
        const subPos = offsetOnSphere(hubPos, basis, Math.cos(a) * d, Math.sin(a) * d);

        const bend = (rand(seed + s * 11) - 0.5) * 0.055 * spread;
        const midPos = offsetOnSphere(
          hubPos,
          basis,
          Math.cos(a) * (d * 0.52) - Math.sin(a) * bend,
          Math.sin(a) * (d * 0.52) + Math.cos(a) * bend
        );

        const subIdx = subHubs.length;
        subHubs.push({
          p: subPos,
          mid: midPos,
          size: rand(seed + s * 13) > 0.58 ? 2.4 : 1.7,
          energy: 0,
          proj: { x: 0, y: 0, z: 0 },
          midProj: { x: 0, y: 0, z: 0 },
        });

        const leafCount = (isMajor ? 4 : 3) + Math.floor(rand(seed + s * 19) * 3);
        const subBasis = tangentBasis(subPos);
        const subLeafIndices = [];

        for (let l = 0; l < leafCount; l++) {
          const la = (l / leafCount) * Math.PI * 2 + rand(seed + s * 31 + l) * 0.75;
          const ld = (0.022 + rand(seed + s * 37 + l * 3) * 0.062) * spread;
          const leafPos = offsetOnSphere(subPos, subBasis, Math.cos(la) * ld, Math.sin(la) * ld);
          const leafIdx = leaves.length;
          subLeafIndices.push(leafIdx);

          leaves.push({
            p: leafPos,
            subIdx,
            size: rand(seed + s * 41 + l) > 0.68 ? 1.65 : 1.2,
            matched: 0,
            proj: { x: 0, y: 0, z: 0 },
          });

          if (rand(seed + s * 53 + l * 7) > 0.28) {
            const twigCount = 2 + Math.floor(rand(seed + s * 59 + l * 11) * 3);
            const leafBasis = tangentBasis(leafPos);
            const localTwigIds = [];

            for (let tw = 0; tw < twigCount; tw++) {
              const ta =
                la +
                (tw / Math.max(1, twigCount - 1) - 0.5) * 2.2 +
                (rand(seed + s * 71 + l * 13 + tw) - 0.5) * 0.5;
              const td = (0.011 + rand(seed + s * 79 + l * 17 + tw * 3) * 0.028) * spread;
              const twigPos = offsetOnSphere(leafPos, leafBasis, Math.cos(ta) * td, Math.sin(ta) * td);
              const twigIdx = twigs.length;
              localTwigIds.push(twigIdx);

              twigs.push({
                p: twigPos,
                leafIdx,
                size: 1.05,
                proj: { x: 0, y: 0, z: 0 },
              });

              if (rand(seed + s * 97 + l * 23 + tw * 5) > 0.35) {
                const filCount = 2 + Math.floor(rand(seed + s * 101 + l * 29 + tw) * 2);
                const twigBasis = tangentBasis(twigPos);
                for (let f = 0; f < filCount; f++) {
                  const fa =
                    ta +
                    (f / Math.max(1, filCount - 1) - 0.5) * 1.9 +
                    (rand(seed + s * 107 + l * 31 + tw * 7 + f) - 0.5) * 0.6;
                  const fd = (0.006 + rand(seed + s * 113 + l * 37 + tw * 11 + f) * 0.015) * spread;
                  filaments.push({
                    p: offsetOnSphere(twigPos, twigBasis, Math.cos(fa) * fd, Math.sin(fa) * fd),
                    twigIdx,
                    leafIdx,
                    proj: { x: 0, y: 0, z: 0 },
                  });
                }
              }
            }

            if (localTwigIds.length >= 2 && rand(seed + s * 127 + l) > 0.48) {
              twigLinks.push([localTwigIds[0], localTwigIds[1]]);
            }
          }
        }

        if (subLeafIndices.length >= 2 && rand(seed + s * 83) > 0.35) {
          webLinks.push([subLeafIndices[0], subLeafIndices[1]]);
        }
        if (subLeafIndices.length >= 4 && rand(seed + s * 89) > 0.45) {
          webLinks.push([subLeafIndices[2], subLeafIndices[3]]);
        }
      }

      for (let i = 0; i < leaves.length; i += 3) {
        let bestJ = -1;
        let bestD = 0.052 * spread;
        const pa = leaves[i].p;
        for (let j = i + 1; j < leaves.length; j++) {
          if (leaves[j].subIdx === leaves[i].subIdx) continue;
          const pb = leaves[j].p;
          const d = Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
          if (d < bestD) {
            bestD = d;
            bestJ = j;
          }
        }
        if (bestJ !== -1) {
          webLinks.push([i, bestJ]);
        }
      }

      const directCount = isMajor ? 10 : 6;
      for (let k = 0; k < directCount; k++) {
        const a = rand(seed + 400 + k * 5) * Math.PI * 2;
        const d = (0.045 + rand(seed + 400 + k * 9) * 0.21) * spread;
        leaves.push({
          p: offsetOnSphere(hubPos, basis, Math.cos(a) * d, Math.sin(a) * d),
          subIdx: -1,
          size: 1.1,
          matched: 0,
          proj: { x: 0, y: 0, z: 0 },
        });
      }

      clusters.push({
        id: c,
        isMajor,
        p: hubPos,
        proj: { x: 0, y: 0, z: 0 },
        subHubs,
        leaves,
        twigs,
        filaments,
        webLinks,
        twigLinks,
        energy: 0,
        retEnergy: 0,
        offscreen: false,
      });
    }

    for (let i = 0; i < 480; i++) {
      const u = rand(900 + i * 3);
      const v = rand(900 + i * 3 + 1);
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      surfaceDust.push({
        p: {
          x: Math.sin(phi) * Math.cos(theta),
          y: Math.cos(phi),
          z: Math.sin(phi) * Math.sin(theta),
        },
        size: rand(900 + i * 3 + 2) > 0.78 ? 1.3 : 0.9,
      });
    }

    for (let m = 0; m < 12; m++) {
      const lon = (m / 12) * Math.PI * 2;
      const pts = [];
      const steps = 54;
      for (let s = 0; s <= steps; s++) {
        const lat = -Math.PI / 2 + (s / steps) * Math.PI;
        pts.push({
          x: Math.cos(lat) * Math.cos(lon),
          y: Math.sin(lat),
          z: Math.cos(lat) * Math.sin(lon),
        });
      }
      meridianRings.push(pts);
    }
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isMobile = W < 760;
    if (isMobile) {
      R = Math.max(H * 0.56, W * 0.72);
      cx = W * 0.38 + R;
      cy = H * 0.5;
    } else {
      R = Math.max(H * 0.68, W * 0.55);
      cx = W * 0.49 + R;
      cy = H * 0.5;
    }
    R_SPLIT = R * 1.052;
  }

  function project3D(p, out) {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);

    const x1 = p.x * cosY + p.z * sinY;
    const z1 = -p.x * sinY + p.z * cosY;
    const y1 = p.y;

    const y2 = y1 * cosTilt - z1 * sinTilt;
    const z2 = y1 * sinTilt + z1 * cosTilt;

    const persp = 1 / (1 - z2 * 0.14);
    out.x = cx + x1 * R * persp;
    out.y = cy + y2 * R * persp;
    out.z = z2;
    return out;
  }

  function updateProjections() {
    for (const c of clusters) {
      project3D(c.p, c.proj);
      if (c.proj.x > W + 380 || c.proj.y < -360 || c.proj.y > H + 360) {
        c.offscreen = true;
        continue;
      }
      c.offscreen = false;
      for (const sub of c.subHubs) {
        project3D(sub.p, sub.proj);
        project3D(sub.mid, sub.midProj);
      }
      for (const lf of c.leaves) {
        project3D(lf.p, lf.proj);
      }
      if (c.proj.z > -0.45) {
        for (const tw of c.twigs) {
          project3D(tw.p, tw.proj);
        }
      }
      if (c.proj.z > -0.15) {
        for (const fl of c.filaments) {
          project3D(fl.p, fl.proj);
        }
      }
    }
  }

  function quadPt(p0, p1, p2, t) {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    };
  }

  function drawCurvedComet(p0, p1, p2, tHead, tailSpan, rgb, lineWidth, headSize) {
    const segments = 10;
    const tStart = Math.max(0, tHead - tailSpan);
    if (tHead <= tStart) return;

    for (let s = 0; s < segments; s++) {
      const f0 = s / segments;
      const f1 = (s + 1) / segments;
      const ta = tStart + (tHead - tStart) * f0;
      const tb = tStart + (tHead - tStart) * f1;
      const pa = quadPt(p0, p1, p2, ta);
      const pb = quadPt(p0, p1, p2, tb);

      ctx.strokeStyle = `rgba(${rgb}, ${(f1 * f1 * 0.94).toFixed(3)})`;
      ctx.lineWidth = lineWidth * (0.4 + f1 * 0.6);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    if (tHead <= 1) {
      const head = quadPt(p0, p1, p2, tHead);
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.fillRect(head.x - headSize * 0.5, head.y - headSize * 0.5, headSize, headSize);
    }
  }

  function splitPointAtY(y) {
    const dy = Math.max(-R_SPLIT * 0.85, Math.min(R_SPLIT * 0.85, y - cy));
    const dx = Math.sqrt(Math.max(1, R_SPLIT * R_SPLIT - dy * dy));
    return { x: cx - dx, y: cy + dy };
  }

  const jobs = [];
  const splitFlashes = [];
  const TARGET_CONCURRENT = 3;

  function spawnJob() {
    const visible = clusters.filter(
      (c) =>
        !c.offscreen &&
        c.proj.z > 0.08 &&
        c.proj.x > cx - R * 0.96 &&
        c.proj.x < W - 40 &&
        c.proj.y > 60 &&
        c.proj.y < H - 60
    );

    if (visible.length < 2) return;

    let anchor = visible[Math.floor(Math.random() * visible.length)];
    for (let attempt = 0; attempt < 8; attempt++) {
      const cand = visible[Math.floor(Math.random() * visible.length)];
      if (!jobs.some((j) => Math.abs(j.y - cand.proj.y) < 76)) {
        anchor = cand;
        break;
      }
    }

    const neighbors = visible
      .filter((c) => c !== anchor)
      .map((c) => ({
        c,
        dist: Math.hypot(c.proj.x - anchor.proj.x, c.proj.y - anchor.proj.y),
      }))
      .sort((a, b) => a.dist - b.dist);

    const extraCount = Math.min(neighbors.length, Math.random() < 0.45 ? 1 : 2);
    const chosen = [anchor, ...neighbors.slice(0, extraCount).map((n) => n.c)];

    const avgY = chosen.reduce((acc, c) => acc + c.proj.y, 0) / chosen.length;
    const laneY = Math.max(H * 0.14, Math.min(H * 0.86, avgY));

    const branches = chosen.map((cl, idx) => {
      const subIds = [];
      for (let i = 0; i < Math.min(4, cl.subHubs.length); i++) {
        subIds.push(Math.floor(Math.random() * cl.subHubs.length));
      }
      const leafIds = [];
      for (let l = 0; l < cl.leaves.length; l++) {
        if (subIds.includes(cl.leaves[l].subIdx) && leafIds.length < 6) {
          leafIds.push(l);
        }
      }
      return {
        cluster: cl,
        subIds,
        leafIds,
        bendSign: idx % 2 === 0 ? 1 : -1,
      };
    });

    jobs.push({
      stage: "arrive",
      t: 0,
      y: laneY,
      branches,
      speedMul: 0.9 + Math.random() * 0.25,
    });
  }

  function drawGlobeShell() {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 0.65;
    const tmp = { x: 0, y: 0, z: 0 };
    for (const ring of meridianRings) {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < ring.length; i++) {
        project3D(ring[i], tmp);
        if (tmp.z > -0.25 && tmp.x <= W + 20) {
          if (!started) {
            ctx.moveTo(tmp.x, tmp.y);
            started = true;
          } else {
            ctx.lineTo(tmp.x, tmp.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, R_SPLIT, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, R_SPLIT, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawSurfaceDust() {
    const tmp = { x: 0, y: 0, z: 0 };
    for (const d of surfaceDust) {
      project3D(d.p, tmp);
      if (tmp.x < -8 || tmp.x > W + 8 || tmp.y < -8 || tmp.y > H + 8) continue;
      const depth = (tmp.z + 1) * 0.5;
      const alpha = 0.04 + depth * depth * 0.22;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.fillRect(tmp.x, tmp.y, d.size, d.size);
    }
  }

  function drawClusters() {
    const ordered = clusters.filter((c) => !c.offscreen).sort((a, b) => a.proj.z - b.proj.z);

    for (const c of ordered) {
      const depth = (c.proj.z + 1) * 0.5;
      const baseAlpha = c.proj.z < -0.05 ? 0.11 + depth * 0.18 : 0.26 + depth * depth * 0.72;

      if (c.proj.z > -0.15) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.15).toFixed(3)})`;
        ctx.lineWidth = 0.34;
        ctx.beginPath();
        for (const fl of c.filaments) {
          const parent = c.twigs[fl.twigIdx].proj;
          ctx.moveTo(parent.x, parent.y);
          ctx.lineTo(fl.proj.x, fl.proj.y);
        }
        for (const [ta, tb] of c.twigLinks) {
          const pa = c.twigs[ta].proj;
          const pb = c.twigs[tb].proj;
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
        }
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.34).toFixed(3)})`;
        for (const fl of c.filaments) {
          ctx.fillRect(fl.proj.x - 0.4, fl.proj.y - 0.4, 0.85, 0.85);
        }
      }

      if (c.proj.z > -0.45) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.23).toFixed(3)})`;
        ctx.lineWidth = 0.44;
        ctx.beginPath();
        for (const tw of c.twigs) {
          const parent = c.leaves[tw.leafIdx].proj;
          ctx.moveTo(parent.x, parent.y);
          ctx.lineTo(tw.proj.x, tw.proj.y);
        }
        for (const [ia, ib] of c.webLinks) {
          const pa = c.leaves[ia].proj;
          const pb = c.leaves[ib].proj;
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
        }
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.48).toFixed(3)})`;
        for (const tw of c.twigs) {
          ctx.fillRect(tw.proj.x - 0.5, tw.proj.y - 0.5, tw.size, tw.size);
        }
      }

      ctx.strokeStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.34).toFixed(3)})`;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      for (const lf of c.leaves) {
        const origin = lf.subIdx === -1 ? c.proj : c.subHubs[lf.subIdx].proj;
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(lf.proj.x, lf.proj.y);
      }
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.54).toFixed(3)})`;
      ctx.lineWidth = 0.68;
      ctx.beginPath();
      for (const sub of c.subHubs) {
        if (sub.energy <= 0.08 || c.proj.z <= -0.1) {
          ctx.moveTo(c.proj.x, c.proj.y);
          ctx.quadraticCurveTo(sub.midProj.x, sub.midProj.y, sub.proj.x, sub.proj.y);
        }
      }
      ctx.stroke();

      for (const sub of c.subHubs) {
        if (sub.energy > 0.08 && c.proj.z > -0.1) {
          ctx.strokeStyle = `rgba(131, 255, 137, ${Math.min(0.95, 0.38 + sub.energy * 0.62).toFixed(3)})`;
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(c.proj.x, c.proj.y);
          ctx.quadraticCurveTo(sub.midProj.x, sub.midProj.y, sub.proj.x, sub.proj.y);
          ctx.stroke();
        }
      }

      ctx.fillStyle = `rgba(255, 255, 255, ${(baseAlpha * 0.68).toFixed(3)})`;
      for (const lf of c.leaves) {
        if (lf.matched <= 0.06 || c.proj.z <= -0.1) {
          ctx.fillRect(lf.proj.x - lf.size * 0.5, lf.proj.y - lf.size * 0.5, lf.size, lf.size);
        }
      }

      for (let li = 0; li < c.leaves.length; li++) {
        const lf = c.leaves[li];
        if (lf.matched > 0.06 && c.proj.z > -0.1) {
          const origin = lf.subIdx === -1 ? c.proj : c.subHubs[lf.subIdx].proj;
          ctx.strokeStyle = `rgba(131, 255, 137, ${(lf.matched * 0.9).toFixed(3)})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(origin.x, origin.y);
          ctx.lineTo(lf.proj.x, lf.proj.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(131, 255, 137, ${(lf.matched * 0.62).toFixed(3)})`;
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          for (const tw of c.twigs) {
            if (tw.leafIdx === li) {
              ctx.moveTo(lf.proj.x, lf.proj.y);
              ctx.lineTo(tw.proj.x, tw.proj.y);
            }
          }
          if (c.proj.z > -0.15) {
            for (const fl of c.filaments) {
              if (fl.leafIdx === li) {
                const parent = c.twigs[fl.twigIdx].proj;
                ctx.moveTo(parent.x, parent.y);
                ctx.lineTo(fl.proj.x, fl.proj.y);
              }
            }
          }
          ctx.stroke();

          ctx.fillStyle = `rgba(131, 255, 137, ${lf.matched.toFixed(3)})`;
          ctx.fillRect(lf.proj.x - 1.5, lf.proj.y - 1.5, 3, 3);
          ctx.strokeStyle = `rgba(131, 255, 137, ${(lf.matched * 0.58).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.strokeRect(lf.proj.x - 3.5, lf.proj.y - 3.5, 7, 7);
        }
      }

      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, baseAlpha * 0.9).toFixed(3)})`;
      for (const sub of c.subHubs) {
        if (sub.energy <= 0.12 || c.proj.z <= -0.1) {
          ctx.fillRect(sub.proj.x - sub.size * 0.5, sub.proj.y - sub.size * 0.5, sub.size, sub.size);
        }
      }
      for (const sub of c.subHubs) {
        if (sub.energy > 0.12 && c.proj.z > -0.1) {
          ctx.fillStyle = `rgba(131, 255, 137, ${Math.min(1, 0.45 + sub.energy * 0.55).toFixed(3)})`;
          ctx.fillRect(sub.proj.x - 1.4, sub.proj.y - 1.4, 2.8, 2.8);
        }
      }

      const isGreen = c.retEnergy > 0.12 && c.proj.z > -0.1;
      const frameSz = c.isMajor ? 10 : 7.5;

      ctx.strokeStyle = isGreen
        ? `rgba(131, 255, 137, ${Math.min(1, baseAlpha + 0.25).toFixed(3)})`
        : `rgba(255, 255, 255, ${(baseAlpha * 0.65).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.strokeRect(
        Math.round(c.proj.x - frameSz / 2) + 0.5,
        Math.round(c.proj.y - frameSz / 2) + 0.5,
        frameSz,
        frameSz
      );

      ctx.fillStyle = isGreen
        ? "#83ff89"
        : `rgba(255, 255, 255, ${Math.min(1, baseAlpha + 0.15).toFixed(3)})`;
      const coreSz = c.isMajor ? 3.5 : 2.5;
      ctx.fillRect(c.proj.x - coreSz * 0.5, c.proj.y - coreSz * 0.5, coreSz, coreSz);
    }
  }

  function drawCohesionTraces(splitPt, branches, rgb, alpha, maxProgress = 1) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.8;

    for (const br of branches) {
      const hub = br.cluster.proj;
      const ctrl = {
        x: splitPt.x + (hub.x - splitPt.x) * 0.48,
        y: splitPt.y + (hub.y - splitPt.y) * 0.25 + br.bendSign * 14,
      };

      ctx.beginPath();
      if (maxProgress >= 1) {
        ctx.moveTo(splitPt.x, splitPt.y);
        ctx.quadraticCurveTo(ctrl.x, ctrl.y, hub.x, hub.y);
      } else {
        const steps = 12;
        for (let s = 0; s <= steps; s++) {
          const pt = quadPt(splitPt, ctrl, hub, (s / steps) * maxProgress);
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();
    }

    ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 1.8).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.strokeRect(splitPt.x - 3.5, splitPt.y - 3.5, 7, 7);
    ctx.restore();
  }

  function updateAndDrawJobs(dt) {
    for (let i = jobs.length - 1; i >= 0; i--) {
      const job = jobs[i];
      const splitPt = splitPointAtY(job.y);
      const sx = splitPt.x;
      const ay = splitPt.y;
      const spd = dt * job.speedMul;

      if (job.stage === "arrive") {
        job.t += spd * 1.12;
        const p = Math.min(1.22, job.t);
        const tailLen = Math.min(130, sx * 0.3);
        const headX = Math.min(sx, sx * p);
        const tailX = Math.max(0, sx * p - tailLen);

        if (tailX < sx) {
          const grad = ctx.createLinearGradient(tailX, ay, headX, ay);
          grad.addColorStop(0, "rgba(255, 255, 255, 0)");
          grad.addColorStop(1, "rgba(255, 255, 255, 0.96)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(tailX, ay + 0.5);
          ctx.lineTo(headX, ay + 0.5);
          ctx.stroke();

          if (p <= 1.0) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(headX - 1.8, ay - 1.3, 3.6, 3.6);
          }
        }

        if (job.t >= 1.0 && !job.splitTriggered) {
          job.splitTriggered = true;
          splitFlashes.push({ x: sx, y: ay, rgb: "255, 255, 255", life: 1 });
          job.stage = "fanout";
          job.t = 0;
        }
      } else if (job.stage === "fanout") {
        job.t += spd * 1.2;
        const p = job.t;

        drawCohesionTraces(splitPt, job.branches, "255, 255, 255", 0.24, Math.min(1, p));

        for (const br of job.branches) {
          const hub = br.cluster.proj;
          const ctrl = {
            x: sx + (hub.x - sx) * 0.48,
            y: ay + (hub.y - ay) * 0.25 + br.bendSign * 14,
          };
          drawCurvedComet(splitPt, ctrl, hub, Math.min(1.26, p), 0.34, "255, 255, 255", 1.35, 3.2);

          if (p > 0.85) {
            br.cluster.energy = Math.max(br.cluster.energy, 1);
          }
        }

        if (job.t >= 1.24) {
          job.stage = "compute";
          job.t = 0;
        }
      } else if (job.stage === "compute") {
        job.t += spd * 1.4;
        const p = Math.min(1, job.t);

        drawCohesionTraces(splitPt, job.branches, "255, 255, 255", 0.24, 1);

        for (const br of job.branches) {
          const cl = br.cluster;
          cl.energy = Math.max(cl.energy, 0.85);
          cl.retEnergy = Math.max(cl.retEnergy, p);
          for (const sId of br.subIds) {
            cl.subHubs[sId].energy = Math.max(cl.subHubs[sId].energy, 1);
          }
          if (p > 0.2) {
            for (const lId of br.leafIds) {
              cl.leaves[lId].matched = Math.max(cl.leaves[lId].matched, 1);
            }
          }
        }

        if (job.t >= 1) {
          job.stage = "converge";
          job.t = 0;
        }
      } else if (job.stage === "converge") {
        job.t += spd * 1.25;
        const p = job.t;

        drawCohesionTraces(splitPt, job.branches, "131, 255, 137", 0.26, 1);

        for (const br of job.branches) {
          const hub = br.cluster.proj;
          const ctrl = {
            x: sx + (hub.x - sx) * 0.48,
            y: ay + (hub.y - ay) * 0.25 + br.bendSign * 14,
          };
          drawCurvedComet(hub, ctrl, splitPt, Math.min(1.26, p), 0.36, "131, 255, 137", 1.45, 3.4);
        }

        if (job.t >= 1.0 && !job.mergeTriggered) {
          job.mergeTriggered = true;
          splitFlashes.push({ x: sx, y: ay, rgb: "131, 255, 137", life: 1 });
          job.stage = "return";
          job.t = 0;
        }
      } else if (job.stage === "return") {
        job.t += spd * 1.08;
        const p = job.t;

        if (p < 0.55) {
          drawCohesionTraces(splitPt, job.branches, "131, 255, 137", 0.24 * (1 - p / 0.55), 1);
        }

        const tailLen = Math.min(150, sx * 0.35);
        const rawHeadX = sx * (1 - p);
        const headX = Math.max(-10, rawHeadX);
        const tailX = Math.min(sx, rawHeadX + tailLen);

        if (tailX > 0) {
          const grad = ctx.createLinearGradient(headX, ay, tailX, ay);
          grad.addColorStop(0, "rgba(131, 255, 137, 0.98)");
          grad.addColorStop(1, "rgba(131, 255, 137, 0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(headX, ay + 0.5);
          ctx.lineTo(tailX, ay + 0.5);
          ctx.stroke();

          if (rawHeadX > -4) {
            ctx.fillStyle = "#83ff89";
            ctx.fillRect(headX - 2, ay - 1.5, 4, 4);
          }
        }

        if (tailX <= 0) {
          jobs.splice(i, 1);
        }
      }
    }

    for (let i = splitFlashes.length - 1; i >= 0; i--) {
      const f = splitFlashes[i];
      f.life -= dt * 2.3;
      if (f.life <= 0) {
        splitFlashes.splice(i, 1);
        continue;
      }
      const sz = 6 + (1 - f.life) * 16;
      ctx.strokeStyle = `rgba(${f.rgb}, ${(f.life * 0.85).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.strokeRect(f.x - sz / 2, f.y - sz / 2, sz, sz);
      ctx.fillStyle = `rgba(${f.rgb}, ${f.life.toFixed(3)})`;
      ctx.fillRect(f.x - 1.8, f.y - 1.8, 3.6, 3.6);
    }
  }

  let last = performance.now();
  let spawnCooldown = 0;

  function renderStatic() {
    updateProjections();
    ctx.clearRect(0, 0, W, H);
    drawGlobeShell();
    drawSurfaceDust();
    drawClusters();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    rotY += dt * 0.056;

    for (const c of clusters) {
      c.energy = Math.max(0, c.energy - dt * 0.9);
      c.retEnergy = Math.max(0, c.retEnergy - dt * 0.85);
      for (const sub of c.subHubs) {
        sub.energy = Math.max(0, sub.energy - dt * 0.95);
      }
      for (const lf of c.leaves) {
        lf.matched = Math.max(0, lf.matched - dt * 0.7);
      }
    }

    updateProjections();

    spawnCooldown -= dt;
    if (jobs.length < TARGET_CONCURRENT && spawnCooldown <= 0) {
      spawnJob();
      spawnCooldown = 0.95 + Math.random() * 0.65;
    }

    ctx.clearRect(0, 0, W, H);
    drawGlobeShell();
    drawSurfaceDust();
    drawClusters();
    updateAndDrawJobs(dt);

    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", () => {
    resize();
    if (prefersReducedMotion) renderStatic();
  });

  initSphereData();
  resize();
  if (prefersReducedMotion) {
    renderStatic();
  } else {
    updateProjections();
    spawnJob();
    requestAnimationFrame(loop);
  }
})();
