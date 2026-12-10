// Inline in an offline HTML show or load as a classic script.
// Coordinates use +Y up. Yaw zero places the camera on +Z, facing the target.
globalThis.CinematicRail = (() => {
  const radians = Math.PI / 180;
  const mix = (from, to, t) => from + (to - from) * t;
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

  function compile(keys) {
    if (!keys.length) throw new Error('The camera rail needs at least one pose');
    const values = keys.map((k, i) => {
      if (!(Number.isFinite(k.t) && (!i || k.t > keys[i-1].t))) {
        throw new Error('Camera times must be finite and strictly increasing');
      }
      if (!(k.distance > 0 && k.fov > 0 && k.fov < 180 && Math.abs(k.pitch) < 90)) {
        throw new Error('Invalid camera distance, pitch or vertical field of view');
      }
      if (!Array.isArray(k.target) || k.target.length !== 3) throw new Error('Expected a 3D target');
      const channels = [...k.target, Math.log(k.distance), k.yaw, k.pitch, k.roll ?? 0, k.fov];
      if (!channels.every(Number.isFinite)) throw new Error('Camera coordinates must be finite');
      return channels;
    });

    // A monotone piecewise cubic preserves landmarks without stopping at each key.
    // A hold, reversal or explicitly held pose has zero speed in the affected channel.
    const times = keys.map(k => k.t);
    const slopes = values.map((v, i) => v.map((_, ch) => {
      if (i === 0 || i === values.length-1 || keys[i].stop) return 0;
      const h0 = times[i] - times[i-1], h1 = times[i+1] - times[i];
      const a = (v[ch]-values[i-1][ch])/h0, b = (values[i+1][ch]-v[ch])/h1;
      if (a*b <= 0) return 0;
      const w1 = 2*h1+h0, w2 = h1+2*h0;
      return (w1+w2) / (w1/a+w2/b);
    }));

    function sample(seconds) {
      if (!Number.isFinite(seconds)) throw new Error('Invalid camera time');
      const right = times.findIndex(t => t > seconds);
      let v;
      if (right === -1) v = values.at(-1);
      else if (right === 0) v = values[0];
      else {
        const left = right-1, dt = times[right]-times[left], u = (seconds-times[left])/dt;
        const u2 = u*u, u3 = u2*u;
        v = values[left].map((a, ch) =>
          mix(a, values[right][ch], 3*u2-2*u3)
          + dt*((u3-2*u2+u)*slopes[left][ch] + (u3-u2)*slopes[right][ch]));
      }
      const target = v.slice(0,3), distance = Math.exp(v[3]);
      const yaw = v[4]*radians, pitch = v[5]*radians, roll = v[6]*radians;
      const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
      const back = [sy*cp,sp,cy*cp], side = [cy,0,-sy], top = [-sy*sp,cp,-cy*sp];
      const cr = Math.cos(roll), sr = Math.sin(roll);
      return {
        target, distance, fov:v[7], roll:v[6], eye:target.map((x,i) => x+distance*back[i]),
        forward:back.map(x=>-x),
        right:side.map((x,i) => cr*x+sr*top[i]), up:top.map((x,i) => cr*x-sr*side[i])
      };
    }
    return sample;
  }

  // Pinhole projection for Canvas, labels or a framing check. Sort opaque layers
  // by depth when painting; use the renderer's depth buffer for intersecting geometry.
  function project(pose, point, width, height, near=0.001) {
    const delta = point.map((n,i)=>n-pose.eye[i]), depth = dot(delta,pose.forward);
    if (depth <= near) return null;
    const pixelsPerUnit = (height/2) / (Math.tan(pose.fov*radians/2)*depth);
    return {x:width/2+dot(delta,pose.right)*pixelsPerUnit,
            y:height/2-dot(delta,pose.up)*pixelsPerUnit, depth, pixelsPerUnit};
  }
  // Sample whether both ends of a recognizable feature fit in the frame.
  // Optional visibleAt() supplies the scene's own occlusion and activation state.
  function landmarkSpans({poseAt, landmarks, duration, width, height, sampleRate=12}) {
    if (![duration,width,height,sampleRate].every(n => Number.isFinite(n) && n > 0)) {
      throw new RangeError('Use a positive duration, frame size and sample rate');
    }
    if (new Set(landmarks.map(m => m.name)).size !== landmarks.length ||
        landmarks.some(m => !m.name || typeof m.endsAt !== 'function' ||
          !Number.isFinite(m.minPixels) || m.minPixels <= 0)) {
      throw new Error('Give each landmark a unique name, endpoints and a recognition size');
    }
    const spans = [];
    const ticks = Math.ceil(duration * sampleRate);
    for (let tick=0; tick<ticks; tick++) {
      const start = tick / sampleRate;
      const end = Math.min(duration,(tick + 1) / sampleRate);
      const time = (start + end) / 2;
      const pose = poseAt(time);
      const visible = landmarks.filter(marker => {
        if (marker.visibleAt && !marker.visibleAt(time,pose)) return false;
        const [first,last] = marker.endsAt(time).map(p => project(pose,p,width,height));
        const inFrame = p => p && p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
        return inFrame(first) && inFrame(last) &&
          Math.hypot(last.x-first.x,last.y-first.y) >= marker.minPixels;
      }).map(marker => marker.name);
      const previous = spans.at(-1);
      if (previous && visible.length === previous.visible.length &&
          visible.every((name,i) => name === previous.visible[i])) {
        previous.end = end;
      } else {
        spans.push({start,end,visible});
      }
    }
    return spans;
  }
  return {compile, project, landmarkSpans};
})();
