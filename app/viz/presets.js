'use strict'
// Butterchurn presets written by this project (decision 0015). Bass
// follows terminal output, mid follows tool calls, treble follows token
// rate and prompt chirps, as the synthesiser builds them. stardust and
// whirlpool recreate the look of two presets by Ryan Geiss from his
// screenshots named cosmic dust and vortex, with no line of the
// originals: a swarm of small green-gold dots in a slow dim vortex, and
// copper spiral arms wound from jagged white scribbles.
//
// Butterchurn applies a preset's warp once a frame it renders, so each
// step of a frame is scaled to the time since the frame drawn before,
// k = 60 dt, in frames of 1/60 s (decision 0036): the page sets
// VizStep.k before each render, dt bounded at 0.1 s as the page bounds
// it. A factor f a frame becomes f^k: the zoom and the stretch sx, sy,
// and the warp shader's fade. A term t a frame becomes k t: the
// rotation, the shift dx, dy, the warp's amplitude and the fade's
// subtraction. What is drawn into the feedback each frame, the waves,
// the custom waves' dots, shapes and borders, has its alpha times k, so
// that as much light a second goes in as fades out, until the alpha
// meets 1, where GL clamps it. The
// frame equations put k in q32, which the pixel equations and the warp
// shader read. Terms in time, and the warp's animation in time, need
// none.
//
// A preset's own warp shader replaces butterchurn's default one, the
// only code that reads decay, so the decay in baseVals does nothing here
// and the warp shader alone sets the fade.

window.VizStep = { k: 1 }

window.VizPresets = (function () {
  const K = "(typeof VizStep === 'object' ? VizStep.k : 1)"
  const STEP = `a.q32 = ${K};`
  // After the frame equations: what the frame draws into the feedback.
  const FEED = 'a.wave_a = a.wave_a*a.q32; a.ob_a = a.ob_a*a.q32; a.ib_a = a.ib_a*a.q32; a.mv_a = a.mv_a*a.q32;'
  // After the pixel equations: the warp of each vertex.
  const MOVE = 'a.zoom = Math.pow(a.zoom, a.q32); a.sx = Math.pow(a.sx, a.q32); a.sy = Math.pow(a.sy, a.q32); a.rot = a.rot*a.q32; a.dx = a.dx*a.q32; a.dy = a.dy*a.q32; a.warp = a.warp*a.q32;'
  // After a custom wave's or shape's frame equations: its alpha.
  const LIGHT = `a.a = a.a*${K};`
  const SHAPE = `a.a = a.a*${K}; a.a2 = a.a2*${K}; a.border_a = a.border_a*${K};`

  function shape (baseVals, frame) {
    return {
      baseVals: Object.assign({
        enabled: 1,
        sides: 32,
        additive: 1,
        thickoutline: 0,
        textured: 0,
        x: 0.5,
        y: 0.5,
        rad: 0.14,
        ang: 0,
        tex_ang: 0,
        tex_zoom: 1,
        r: 1,
        g: 1,
        b: 1,
        a: 0.1,
        r2: 0,
        g2: 0,
        b2: 0,
        a2: 0,
        border_r: 1,
        border_g: 1,
        border_b: 1,
        border_a: 0
      }, baseVals),
      init_eqs_str: '',
      frame_eqs_str: frame || ''
    }
  }

  function preset (baseVals, frame, pixel, extra) {
    const p = Object.assign({
      baseVals: Object.assign({ mv_a: 0, ob_a: 0, ib_a: 0 }, baseVals),
      shapes: [],
      waves: [],
      init_eqs_str: 'a.q1 = 0; a.q2 = 0; a.q3 = 0; a.q4 = 0.5; a.q5 = 0.5;',
      frame_eqs_str: frame,
      pixel_eqs_str: pixel || '',
      warp: 'shader_body {\nret = texture2D(sampler_main, uv).rgb;\nret -= 0.004*q32;\n}\n',
      comp: 'shader_body {\nret = texture2D(sampler_main, uv).rgb;\n}\n'
    }, extra || {})
    p.frame_eqs_str = STEP + p.frame_eqs_str + FEED
    p.pixel_eqs_str = p.pixel_eqs_str + MOVE
    p.waves = p.waves.map(w => Object.assign({}, w, { frame_eqs_str: (w.frame_eqs_str || '') + LIGHT }))
    p.shapes = p.shapes.map(s => Object.assign({}, s, { frame_eqs_str: (s.frame_eqs_str || '') + SHAPE }))
    // Butterchurn iterates all 4 customShapes slots when shapes is non-empty.
    while (p.shapes.length > 0 && p.shapes.length < 4) {
      p.shapes.push({ baseVals: { enabled: 0 }, init_eqs_str: '', frame_eqs_str: '' })
    }
    return p
  }

  // ---- Drift: bioluminescent stereo aurora silk -------------------------
  const drift = preset({
    decay: 0.98, gammaadj: 1.4, wave_mode: 2, additivewave: 1, wave_thick: 1,
    wave_a: 0.52, wave_scale: 1.55, wave_smoothing: 0.68,
    wave_r: 0.35, wave_g: 0.92, wave_b: 0.78,
    zoom: 1.012, warp: 0.24, warpscale: 1.8, warpanimspeed: 0.9,
    darken_center: 0, mv_a: 0, ob_size: 0.004, ob_a: 0.06, ob_r: 0.05, ob_g: 0.36, ob_b: 0.42
  },
  'a.q1 = 0.92*a.q1 + 0.08*a.mid_att;' +
  'a.q3 = 0.9*a.q3 + 0.1*a.bass_att;' +
  'a.zoom = 1.008 + 0.028*a.q3;' +
  'a.rot = 0.009*Math.sin(a.time*0.32) + 0.022*a.q1;' +
  'a.cx = 0.5 + 0.08*Math.sin(a.time*0.19);' +
  'a.cy = 0.5 + 0.07*Math.cos(a.time*0.15);' +
  'a.q4 = a.cx; a.q5 = a.cy;' +
  'a.q2 = a.time*0.045 + 0.25*a.q1;' +
  'a.wave_r = 0.36 + 0.36*Math.cos(6.2832*(a.q2 + 0.58));' +
  'a.wave_g = 0.62 + 0.28*Math.cos(6.2832*(a.q2 + 0.12));' +
  'a.wave_b = 0.66 + 0.26*Math.cos(6.2832*(a.q2 + 0.88));' +
  'a.warp = 0.16 + 0.42*a.mid_att;',
  'a.zoom = a.zoom + 0.018*a.rad*a.bass;' +
  'a.rot = a.rot + 0.014*Math.sin(a.ang*3 + a.time*0.8)*(0.3 + a.mid);',
  {
    waves: [
      {
        baseVals: { enabled: 1, samples: 160, usedots: 0, thick: 1, additive: 1, scaling: 1, smoothing: 0.5, r: 0.48, g: 0.88, b: 0.98, a: 0.34 },
        init_eqs_str: '',
        frame_eqs_str: 'a.a = 0.22 + 0.20*Math.min(1, a.bass_att + a.mid_att);' +
          'a.r = 0.42 + 0.42*Math.cos(a.time*0.37 + 1.2);' +
          'a.g = 0.68 + 0.26*Math.cos(a.time*0.31);' +
          'a.b = 0.82 + 0.16*Math.sin(a.time*0.23);',
        point_eqs_str: 'var u = a.sample;' +
          'var ang = u*6.2832 + a.time*0.35;' +
          'var env = Math.sin(u*3.1416);' +
          'var r1 = 0.26 + 0.14*Math.sin(u*12.566 - a.time*0.9) + 0.24*a.value1*env;' +
          'var r2 = 0.22 + 0.12*Math.cos(u*9.425 + a.time*0.7) + 0.22*a.value2*env;' +
          'a.x = 0.5 + r1*Math.cos(ang)*0.92;' +
          'a.y = 0.5 + r2*Math.sin(ang + 0.55*Math.sin(a.time*0.4))*1.15;' +
          'a.a = a.a*(0.2 + 0.8*env);'
      },
      {
        baseVals: { enabled: 1, samples: 110, usedots: 1, thick: 1, additive: 1, scaling: 1, smoothing: 0, r: 0.82, g: 1.0, b: 0.88, a: 0.34 },
        init_eqs_str: '',
        frame_eqs_str: 'a.a = 0.20 + 0.28*Math.min(1, a.treb_att + a.mid);',
        point_eqs_str: 'var k = a.sample*110;' +
          'var h1 = Math.sin(k*12.9898 + 4.1)*43758.5453; h1 -= Math.floor(h1);' +
          'var h2 = Math.sin(k*78.233 + 1.7)*43758.5453; h2 -= Math.floor(h2);' +
          'var t0 = a.time*0.18 + h1*6.2832;' +
          'var rr = 0.14 + 0.36*Math.sqrt(h2) + 0.06*Math.sin(t0*1.7);' +
          'a.x = 0.5 + rr*Math.cos(t0 + rr*2.4);' +
          'a.y = 0.5 + rr*Math.sin(t0 + rr*2.4)*1.1;' +
          'a.a = a.a*(0.35 + 0.65*Math.abs(Math.sin(a.time*1.8 + k)));'
      }
    ],
    warp: 'shader_body {\n' +
      'vec2 n1 = texture2D(sampler_noise_lq, uv*2.2 + vec2(time*0.03, -time*0.02)).xy - 0.5;\n' +
      'vec2 flow = vec2(n1.y, -n1.x)*0.0038*q32;\n' +
      'vec2 radial = (uv - 0.5)*0.0018*q32;\n' +
      'float r = texture2D(sampler_main, uv + flow + radial).r;\n' +
      'float g = texture2D(sampler_main, uv + flow).g;\n' +
      'float b = texture2D(sampler_main, uv + flow - radial).b;\n' +
      'ret = vec3(r, g, b);\n' +
      'ret = (ret - 0.0032*q32) * pow(0.980, q32);\n' +
      '}\n',
    comp: 'shader_body {\n' +
      'vec3 m = texture2D(sampler_main, uv).rgb;\n' +
      'vec3 b1 = texture2D(sampler_blur1, uv).rgb;\n' +
      'vec3 bg = mix(vec3(0.010, 0.028, 0.046), vec3(0.003, 0.008, 0.018), clamp(rad*1.15, 0.0, 1.0));\n' +
      'vec3 col = bg + m*vec3(0.90, 0.98, 1.04) + b1*vec3(0.45, 0.80, 0.92)*0.68;\n' +
      'col = col / (vec3(1.0) + col*0.72) * 1.24;\n' +
      'float vig = 1.0 - 0.36*smoothstep(0.38, 1.15, rad);\n' +
      'ret = col * vig;\n' +
      '}\n'
  })

  // ---- Rings: prismatic cathedral tunnel --------------------------------
  const rings = preset({
    decay: 0.96, gammaadj: 1.5, wave_mode: 0, additivewave: 1, wave_thick: 1,
    wave_a: 0.78, wave_scale: 0.82, wave_smoothing: 0.72,
    zoom: 0.965, rot: 0.016, warp: 0.04,
    echo_zoom: 1.035, echo_alpha: 0.26, echo_orient: 1,
    brighten: 0, mv_a: 0, ib_a: 0, ob_a: 0
  },
  'a.q1 = 0.9*a.q1 + 0.1*a.mid_att;' +
  'a.zoom = 0.962 + 0.030*a.bass_att;' +
  'a.rot = 0.018*Math.cos(a.time*0.28) + 0.030*a.q1;' +
  'a.q2 = a.time*0.06 + 0.22*a.q1;' +
  'a.wave_r = 0.62 + 0.36*Math.cos(6.2832*(a.q2 + 0.08));' +
  'a.wave_g = 0.54 + 0.38*Math.cos(6.2832*(a.q2 + 0.34));' +
  'a.wave_b = 0.68 + 0.30*Math.cos(6.2832*(a.q2 + 0.66));' +
  'a.cx = 0.5 + 0.065*Math.sin(a.time*0.23);' +
  'a.cy = 0.5 + 0.065*Math.cos(a.time*0.19);' +
  'a.q4 = a.cx; a.q5 = a.cy;',
  'a.dx = 0.0032*Math.sin(a.y*10 + a.time*1.1)*(0.25 + a.treb);' +
  'a.dy = 0.0032*Math.cos(a.x*10 + a.time*1.1)*(0.25 + a.treb);' +
  'a.rot = a.rot + 0.012*Math.sin(a.rad*9 - a.time*1.4)*a.mid;',
  {
    shapes: [
      // Crisp jewel outline at the vanishing point (low fill so no comet blowout)
      shape({ sides: 6, rad: 0.055, r: 1.0, g: 0.84, b: 0.54, a: 0.06, r2: 0.20, g2: 0.28, b2: 0.85, a2: 0.0, border_a: 0.16, border_r: 0.82, border_g: 0.94, border_b: 1.0 },
        'a.x = a.q4; a.y = a.q5;' +
        'a.rad = 0.048 + 0.025*a.bass_att;' +
        'a.ang = a.time*0.5;' +
        'a.a = 0.035 + 0.035*Math.min(1, a.bass_att);' +
        'a.border_a = 0.10 + 0.12*a.mid_att;')
    ],
    waves: [
      {
        baseVals: { enabled: 1, samples: 140, usedots: 0, thick: 1, additive: 1, scaling: 1, smoothing: 0.4, r: 0.45, g: 0.88, b: 1.0, a: 0.54 },
        init_eqs_str: '',
        frame_eqs_str: 'a.a = 0.30 + 0.26*Math.min(1, a.mid_att + a.treb_att);' +
          'a.r = 0.55 + 0.42*Math.cos(a.time*0.42 + 2.1);' +
          'a.g = 0.62 + 0.34*Math.cos(a.time*0.36 + 0.5);' +
          'a.b = 0.78 + 0.22*Math.cos(a.time*0.31 + 4.0);',
        point_eqs_str: 'var th = a.sample*6.2832 - a.time*0.42;' +
          'var petal = 0.22 + 0.055*Math.cos(th*6 + a.time*1.3) + 0.14*a.value1;' +
          'a.x = a.q4 + petal*Math.cos(th)*0.82;' +
          'a.y = a.q5 + petal*Math.sin(th)*1.12;'
      }
    ],
    warp: 'shader_body {\n' +
      'vec2 dir = (uv - 0.5)*0.0024*q32;\n' +
      'vec2 sw = vec2(-(uv.y - 0.5), uv.x - 0.5)*0.0012*q32;\n' +
      'float r = texture2D(sampler_main, uv + dir*1.2 + sw).r;\n' +
      'float g = texture2D(sampler_main, uv + sw).g;\n' +
      'float b = texture2D(sampler_main, uv - dir*1.2 - sw).b;\n' +
      'ret = vec3(r, g, b);\n' +
      'ret = (ret - 0.0034*q32) * pow(0.978, q32);\n' +
      '}\n',
    comp: 'shader_body {\n' +
      'vec3 m = texture2D(sampler_main, uv).rgb;\n' +
      'vec3 b1 = texture2D(sampler_blur1, uv).rgb;\n' +
      'vec2 d = uv - vec2(q4, 1.0 - q5);\n' +
      'float eye = exp(-dot(d, d)*42.0);\n' +
      'vec3 bg = mix(vec3(0.032, 0.022, 0.078), vec3(0.005, 0.007, 0.020), clamp(rad*1.2, 0.0, 1.0));\n' +
      'vec3 col = bg + m*1.04 + b1*vec3(0.84, 0.78, 1.08)*0.62 + vec3(0.95, 0.78, 0.55)*eye*(0.16 + 0.18*bass_att);\n' +
      'col = col / (vec3(1.0) + col*0.58) * 1.22;\n' +
      'float vig = 1.0 - 0.38*smoothstep(0.42, 1.15, rad);\n' +
      'ret = col * vig;\n' +
      '}\n'
  })

  // ---- Plasma: liquid dichroic nebula -----------------------------------
  const plasma = preset({
    decay: 0.975, gammaadj: 1.4, wave_mode: 2, additivewave: 1, wave_thick: 1,
    wave_a: 0.18, wave_scale: 1.4, wave_smoothing: 0.7,
    zoom: 1.004, warp: 0.62, warpscale: 2.6, warpanimspeed: 1.4,
    mv_a: 0, darken: 0, ob_a: 0, ib_a: 0
  },
  'a.q1 = 0.9*a.q1 + 0.1*a.mid_att;' +
  'a.q3 = 0.9*a.q3 + 0.1*a.bass_att;' +
  'a.warp = 0.42 + 0.85*a.q3;' +
  'a.zoom = 1.003 + 0.014*Math.sin(a.time*0.5) + 0.016*a.treb_att;' +
  'a.q2 = a.time*0.04 + 0.12*a.q1;' +
  'a.wave_r = 0.62 + 0.30*Math.cos(6.2832*a.q2);' +
  'a.wave_g = 0.32 + 0.28*Math.cos(6.2832*(a.q2 + 0.34));' +
  'a.wave_b = 0.78 + 0.22*Math.cos(6.2832*(a.q2 + 0.66));',
  'a.rot = 0.026*Math.sin(a.rad*5.5 - a.time*1.1)*(0.35 + a.mid);' +
  'a.sx = 1 + 0.015*Math.sin(a.ang*2 + a.time*0.7)*a.bass;' +
  'a.sy = 1 - 0.013*Math.sin(a.ang*2 + a.time*0.7)*a.bass;',
  {
    shapes: [
      // Gentle saturated pigment injectors (alpha tuned so feedback never clips white)
      shape({ sides: 32, rad: 0.15, r: 0.88, g: 0.14, b: 0.56, a: 0.055, r2: 0.22, g2: 0.03, b2: 0.42, a2: 0.0 },
        'a.x = 0.5 + 0.26*Math.sin(a.time*0.47);' +
        'a.y = 0.5 + 0.22*Math.cos(a.time*0.39);' +
        'a.rad = 0.12 + 0.06*a.bass_att;' +
        'a.a = 0.038 + 0.042*Math.min(1, a.bass_att + a.mid);'),
      shape({ sides: 32, rad: 0.14, r: 0.10, g: 0.66, b: 0.96, a: 0.055, r2: 0.03, g2: 0.16, b2: 0.52, a2: 0.0 },
        'a.x = 0.5 + 0.26*Math.cos(a.time*0.33 + 2.1);' +
        'a.y = 0.5 + 0.22*Math.sin(a.time*0.51 + 1.1);' +
        'a.rad = 0.12 + 0.06*a.mid_att;' +
        'a.a = 0.038 + 0.042*Math.min(1, a.mid_att + a.treb);'),
      shape({ sides: 32, rad: 0.12, r: 0.96, g: 0.56, b: 0.14, a: 0.048, r2: 0.52, g2: 0.12, b2: 0.06, a2: 0.0 },
        'a.x = 0.5 + 0.20*Math.sin(a.time*0.61 + 4.2);' +
        'a.y = 0.5 + 0.19*Math.cos(a.time*0.43 + 3.4);' +
        'a.rad = 0.09 + 0.05*a.treb_att;' +
        'a.a = 0.032 + 0.038*Math.min(1, a.treb_att + a.bass);')
    ],
    waves: [
      {
        baseVals: { enabled: 1, samples: 120, usedots: 0, thick: 1, additive: 1, scaling: 1, smoothing: 0.55, r: 0.96, g: 0.82, b: 0.68, a: 0.28 },
        init_eqs_str: '',
        frame_eqs_str: 'a.a = 0.16 + 0.20*Math.min(1, a.mid_att + a.treb);',
        point_eqs_str: 'var u = a.sample;' +
          'var ang = u*6.2832 + a.time*0.32;' +
          'var r = 0.20 + 0.13*Math.sin(u*9.425 + a.time*0.8) + 0.15*a.value1;' +
          'a.x = 0.5 + r*Math.cos(ang)*0.86;' +
          'a.y = 0.5 + r*Math.sin(ang)*1.12;'
      }
    ],
    warp: 'shader_body {\n' +
      'vec2 e = vec2(0.006, 0.0);\n' +
      'vec3 n0 = texture2D(sampler_noise_lq, uv*2.3 + vec2(time*0.028, time*0.019)).rgb;\n' +
      'float bx = dot(texture2D(sampler_blur1, uv + e.xy).rgb - texture2D(sampler_blur1, uv - e.xy).rgb, vec3(0.33));\n' +
      'float by = dot(texture2D(sampler_blur1, uv + e.yx).rgb - texture2D(sampler_blur1, uv - e.yx).rgb, vec3(0.33));\n' +
      'vec2 curl = (vec2(n0.y - 0.5, -(n0.x - 0.5))*0.0052 + vec2(-by, bx)*0.024)*q32;\n' +
      'vec3 c = texture2D(sampler_main, uv + curl).rgb;\n' +
      'ret = c;\n' +
      'ret = (ret - 0.0035*q32) * pow(0.976, q32);\n' +
      '}\n',
    comp: 'shader_body {\n' +
      'vec3 m = texture2D(sampler_main, uv).rgb;\n' +
      'vec3 b1 = texture2D(sampler_blur1, uv).rgb;\n' +
      'vec3 ridge = abs(m - b1);\n' +
      'float sheen = clamp(dot(ridge, vec3(1.2)) * 2.4, 0.0, 1.0);\n' +
      'vec3 irid = 0.5 + 0.5*cos(6.2832*(dot(b1, vec3(0.45, 0.35, 0.25)) + time*0.04 + vec3(0.0, 0.24, 0.56)));\n' +
      'vec3 bg = mix(vec3(0.026, 0.012, 0.052), vec3(0.006, 0.004, 0.016), clamp(rad*1.15, 0.0, 1.0));\n' +
      'vec3 col = bg + m*0.86 + b1*vec3(0.75, 0.58, 0.92)*0.68 + irid*sheen*0.44;\n' +
      'col = col / (vec3(1.0) + col*0.82) * 1.22;\n' +
      'float vig = 1.0 - 0.36*smoothstep(0.42, 1.18, rad);\n' +
      'ret = col * vig;\n' +
      '}\n'
  })

  // ---- Stardust: Geiss cosmic dust galaxy -------------------------------
  // Coherent logarithmic spiral streams of hashed stars with gentle drift;
  // core nebula mist lives in the comp shader so feedback never blows out.
  function spiralStars (samples, arms, twist, r, g, b, frame, thick, seed) {
    return {
      baseVals: { enabled: 1, samples, usedots: 1, thick, additive: 1, scaling: 1, smoothing: 0, r, g, b, a: 0.6 },
      init_eqs_str: '',
      frame_eqs_str: frame,
      point_eqs_str: `var id = a.sample*${samples} + ${seed};` +
        'var h1 = Math.sin(id*12.9898 + 1.3)*43758.5453; h1 -= Math.floor(h1);' +
        'var h2 = Math.sin(id*78.233 + 5.7)*43758.5453; h2 -= Math.floor(h2);' +
        'var h3 = Math.sin(id*39.425 + 2.9)*43758.5453; h3 -= Math.floor(h3);' +
        `var arm = Math.floor(h1*${arms})*(6.2832/${arms});` +
        'var rad = 0.04 + 0.56*Math.pow(h2, 0.72);' +
        `var ang = arm + rad*${twist} + (h3 - 0.5)*(0.48 + 0.95*rad) + a.time*(0.09 + 0.06*(1 - rad));` +
        'var jit = 0.008*Math.sin(a.time*2.1 + id);' +
        'a.x = a.q4 + (rad + jit)*Math.cos(ang)*0.88;' +
        'a.y = a.q5 + (rad + jit)*Math.sin(ang)*1.10;' +
        'a.a = a.a*(0.28 + 0.72*Math.pow(0.5 + 0.5*Math.sin(a.time*2.6 + id*3.7), 2));'
    }
  }

  const stardust = preset({
    decay: 0.96, gammaadj: 1.45, wave_a: 0, zoom: 1.005, warp: 0.35, warpscale: 2.2, warpanimspeed: 0.35,
    mv_a: 0, echo_zoom: 1, wrap: 1
  },
  'a.q1 = 0.94*a.q1 + 0.06*(a.bass_att + a.mid_att);' +
  'a.cx = 0.5 + 0.08*Math.sin(a.time*0.11);' +
  'a.cy = 0.5 + 0.07*Math.cos(a.time*0.083);' +
  'a.q4 = a.cx; a.q5 = a.cy;' +
  'a.warp = 0.24 + 0.42*a.mid_att;',
  'a.rot = 0.011 + 0.028*Math.max(0, 0.72 - a.rad)*(0.55 + a.q1);' +
  'a.zoom = a.zoom + 0.010*a.rad*a.bass;',
  {
    waves: [
      spiralStars(220, 2, 4.6, 0.92, 1.00, 0.54, 'a.a = 0.34 + 0.26*a.treb_att + 0.14*a.bass;', 1, 1.1),
      spiralStars(180, 3, 5.2, 0.52, 0.95, 0.78, 'a.a = 0.26 + 0.28*a.mid_att;', 0, 7.3),
      spiralStars(110, 2, 3.8, 1.00, 0.84, 0.58, 'a.a = 0.28 + 0.22*a.bass_att;', 1, 19.7),
      spiralStars(110, 3, 4.0, 0.52, 0.68, 1.00, 'a.a = 0.22 + 0.22*a.treb_att;', 0, 31.4)
    ],
    warp: 'shader_body {\n' +
      'vec2 n = (texture2D(sampler_noise_lq, uv*3.0 + vec2(time*0.02, -time*0.015)).xy - 0.5)*0.0018*q32;\n' +
      'vec3 c = texture2D(sampler_main, uv + n).rgb;\n' +
      'ret = c * pow(vec3(0.976, 0.985, 0.972), vec3(q32));\n' +
      'ret -= 0.0045*q32;\n' +
      '}\n',
    comp: 'shader_body {\n' +
      'vec3 m = texture2D(sampler_main, uv).rgb;\n' +
      'vec3 b1 = texture2D(sampler_blur1, uv).rgb;\n' +
      'vec2 d = uv - vec2(q4, 1.0 - q5);\n' +
      'float core = exp(-dot(d, d)*18.0);\n' +
      'vec3 bg = mix(vec3(0.012, 0.028, 0.032), vec3(0.003, 0.007, 0.012), clamp(rad*1.15, 0.0, 1.0));\n' +
      'vec3 nebula = b1*vec3(0.55, 0.86, 0.72)*0.82 + vec3(0.32, 0.55, 0.42)*core*(0.24 + 0.16*bass_att);\n' +
      'vec3 col = bg + m*vec3(1.04, 1.06, 0.94) + nebula;\n' +
      'col = col / (vec3(1.0) + col*0.42) * 1.20;\n' +
      'float vig = 1.0 - 0.34*smoothstep(0.45, 1.15, rad);\n' +
      'ret = col * vig;\n' +
      '}\n'
  })

  // ---- Whirlpool: molten copper baroque vortex --------------------------
  function scribble (phase) {
    return {
      baseVals: { enabled: 1, samples: 110, usedots: 0, thick: 0, additive: 1, scaling: 1, smoothing: 0, r: 1.0, g: 0.94, b: 0.86, a: 0.48 },
      init_eqs_str: '',
      frame_eqs_str: 'a.a = 0.32 + 0.32*Math.min(1, a.mid_att + a.treb);',
      point_eqs_str: `var o = a.time*0.78 + ${phase};` +
        'var env = Math.sin(a.sample*3.1416);' +
        'var d = (0.010 + 0.072*Math.abs(a.value1))*(0.35 + 0.65*env);' +
        'a.wx = 0.89*(a.sample > 0 ? (a.wx || 0) : 0) + d*(Math.random()*2 - 1);' +
        'a.wy = 0.89*(a.sample > 0 ? (a.wy || 0) : 0) + d*(Math.random()*2 - 1);' +
        'a.x = 0.5 + 0.075*Math.cos(o) + a.wx;' +
        'a.y = 0.5 + 0.095*Math.sin(o) + 1.25*a.wy;' +
        'a.a = a.a*(0.25 + 0.75*env);'
    }
  }

  const whirlpool = preset({
    decay: 0.94, gammaadj: 1.5, wave_a: 0, zoom: 1.022, warp: 0.09, mv_a: 0, echo_zoom: 1
  },
  'a.q1 = 0.9*a.q1 + 0.1*a.bass_att;' +
  'a.q2 = 0.9*a.q2 + 0.1*a.mid_att;' +
  'a.zoom = 1.016 + 0.012*a.q1;',
  'a.rot = 0.078*Math.max(0, 1 - 1.25*a.rad) + 0.010*(0.4 + a.q1);' +
  'a.zoom = a.zoom + 0.012*a.rad;',
  {
    waves: [
      scribble(0),
      scribble(3.1416),
      {
        baseVals: { enabled: 1, samples: 120, usedots: 1, thick: 0, additive: 1, scaling: 1, smoothing: 0, r: 1.0, g: 0.68, b: 0.36, a: 0.36 },
        init_eqs_str: '',
        frame_eqs_str: 'a.a = 0.22 + 0.28*Math.min(1, a.treb_att + a.bass_att);',
        point_eqs_str: 'var k = a.sample*120;' +
          'var h1 = Math.sin(k*17.3 + 2.1)*43758.5453; h1 -= Math.floor(h1);' +
          'var h2 = Math.sin(k*53.7 + 4.9)*43758.5453; h2 -= Math.floor(h2);' +
          'var arm = (k % 2 < 1 ? 0 : 3.1416);' +
          'var rr = 0.10 + 0.36*h1;' +
          'var th = arm + a.time*0.78 - rr*5.2 + (h2 - 0.5)*0.45;' +
          'a.x = 0.5 + rr*Math.cos(th)*0.88;' +
          'a.y = 0.5 + rr*Math.sin(th)*1.12;' +
          'a.a = a.a*(1 - rr*1.3);'
      }
    ],
    warp: 'shader_body {\n' +
      'vec2 n = (texture2D(sampler_noise_lq, uv*2.6 + vec2(time*0.025, time*0.018)).xy - 0.5)*0.0016*q32;\n' +
      'vec3 c = texture2D(sampler_main, uv + n).rgb;\n' +
      'ret = c * pow(vec3(0.988, 0.955, 0.902), vec3(q32));\n' +
      'ret -= 0.0045*q32;\n' +
      '}\n',
    comp: 'shader_body {\n' +
      'vec3 m = texture2D(sampler_main, uv).rgb;\n' +
      'vec3 b1 = texture2D(sampler_blur1, uv).rgb;\n' +
      'float core = max(0.0, 1.0 - rad*5.8);\n' +
      'vec3 bg = mix(vec3(0.028, 0.014, 0.011), vec3(0.006, 0.004, 0.005), clamp(rad*1.2, 0.0, 1.0));\n' +
      'vec3 ember = b1*vec3(1.06, 0.58, 0.30)*0.76;\n' +
      'vec3 eye = vec3(1.0, 0.86, 0.62)*core*core*(0.24 + 0.28*bass_att);\n' +
      'vec3 col = bg + m*1.04 + ember + eye;\n' +
      'col = col / (vec3(1.0) + col*0.44) * 1.22;\n' +
      'float vig = 1.0 - 0.36*smoothstep(0.42, 1.15, rad);\n' +
      'ret = col * vig;\n' +
      '}\n'
  })

  return { drift, rings, plasma, stardust, whirlpool }
})()
