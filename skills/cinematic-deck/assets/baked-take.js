// Offline pre-rendered scene. Live projection uses the video decoder's clock;
// review seeks use the same media, one decoded frame per authored time.
globalThis.createBakedTake = function createBakedTake(src, framesPerSecond) {
  if (!Number.isFinite(framesPerSecond) || framesPerSecond <= 0) {
    throw new RangeError('The take needs its encoded frame rate');
  }
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  let serial = 0;
  let cancelSeek = null;
  let disposed = false;
  const mediaError = () => new Error(video.error?.message || 'The shot could not be decoded');
  let cancelLoad = null;
  const ready = new Promise((resolve, reject) => {
    const clear = () => {
      cancelLoad = null;
      video.removeEventListener('loadeddata', loaded);
      video.removeEventListener('error', failed);
    };
    function loaded() { clear(); resolve(video); }
    function failed() { clear(); reject(mediaError()); }
    cancelLoad = () => { clear(); resolve(null); };
    video.addEventListener('loadeddata', loaded);
    video.addEventListener('error', failed);
  });
  video.src = src;
  video.load();

  // Pending old callers receive false so they cannot paint a newer position by mistake.
  function pause() {
    serial++;
    if (cancelSeek) cancelSeek();
    video.pause();
  }
  async function seek(seconds) {
    if (!Number.isFinite(seconds)) throw new RangeError('Invalid shot time');
    if (disposed) throw new Error('The take has been released');
    pause();
    const ticket = serial;
    await ready;
    if (disposed || ticket !== serial) return false;
    const count = Math.max(1, Math.round(video.duration * framesPerSecond));
    const frame = Math.min(count - 1, Math.max(0, Math.floor(seconds * framesPerSecond + 1e-7)));
    const centre = Math.min(video.duration - .00001, (frame + .5) / framesPerSecond);
    if (!video.seeking && Math.floor(video.currentTime * framesPerSecond) === frame) return true;
    return new Promise((resolve, reject) => {
      function clear() {
        video.removeEventListener('error', failed);
        video.removeEventListener('seeked', moved);
        cancelSeek = null;
      }
      function moved() {
        if (video.seeking || Math.abs(video.currentTime - centre) > .2 / framesPerSecond) return;
        clear(); resolve(ticket === serial);
      }
      function failed() { clear(); reject(mediaError()); }
      cancelSeek = () => { clear(); resolve(false); };
      video.addEventListener('seeked', moved);
      video.addEventListener('error', failed);
      try { video.currentTime = centre; }
      catch (error) { clear(); reject(error); }
    });
  }
  async function playFrom(seconds=0) {
    const movement = seek(seconds);
    const ticket = serial;
    if (!await movement || ticket !== serial) return false;
    try { await video.play(); }
    catch (error) {
      if (ticket !== serial) return false;
      throw error;
    }
    return ticket === serial;
  }
  return {
    video, ready, seek, playFrom, pause,
    dispose() {
      if (disposed) return;
      disposed = true; pause();
      if (cancelLoad) cancelLoad();
      video.removeAttribute('src');
      video.load();
    }
  };
};
