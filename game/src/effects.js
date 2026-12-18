// effects.js — feel: synthesized sound (no audio files), drifting ember particles on the
// title and victory screens, and floating combat numbers over the board.
(function () {
  'use strict';
  var EF = (window.EF = window.EF || {});

  var audioCtx = null;
  var muted = false;

  // Browsers only allow audio after a gesture, so the context wakes on first input.
  EF.wakeAudio = function wakeAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return;
    }
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  };

  EF.toggleMute = function toggleMute() {
    muted = !muted;
    return muted;
  };
  EF.isMuted = function isMuted() { return muted; };

  function tone(freq, start, length, type, volume, slideTo) {
    if (!audioCtx || muted) return;
    var t = audioCtx.currentTime + start;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    gain.gain.setValueAtTime(volume || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  // One named cue per game beat; every sound is a few oscillators, nothing to download.
  EF.sound = function sound(cue) {
    if (!audioCtx || muted) return;
    switch (cue) {
      case 'draw': tone(620, 0, 0.09, 'triangle', 0.06, 880); break;
      case 'play': tone(220, 0, 0.16, 'triangle', 0.14, 440); tone(660, 0.05, 0.12, 'sine', 0.08); break;
      case 'spell': tone(900, 0, 0.22, 'sawtooth', 0.05, 300); tone(1350, 0.02, 0.18, 'sine', 0.07, 700); break;
      case 'attack': tone(160, 0, 0.14, 'square', 0.08, 70); break;
      case 'hurt': tone(300, 0, 0.16, 'sawtooth', 0.07, 140); break;
      case 'death': tone(420, 0, 0.3, 'triangle', 0.1, 60); break;
      case 'heal': tone(520, 0, 0.2, 'sine', 0.08, 780); tone(780, 0.1, 0.24, 'sine', 0.07, 1040); break;
      case 'turn': tone(440, 0, 0.1, 'triangle', 0.07); tone(587, 0.09, 0.14, 'triangle', 0.07); break;
      case 'error': tone(180, 0, 0.14, 'square', 0.06, 150); break;
      case 'win':
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.13, 0.34, 'triangle', 0.12); });
        break;
      case 'lose':
        [392, 330, 262, 196].forEach(function (f, i) { tone(f, i * 0.16, 0.36, 'triangle', 0.11); });
        break;
      default: break;
    }
  };

  // A rising field of embers on a full-screen canvas behind title / end screens.
  EF.emberField = function emberField(canvas) {
    var ctx = canvas.getContext('2d');
    var motes = [];
    var raf = 0;
    var running = true;

    function resize() {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    for (var i = 0; i < 90; i++) {
      motes.push({
        x: Math.random(), y: Math.random(),
        r: 0.8 + Math.random() * 2.4,
        rise: 0.0006 + Math.random() * 0.0016,
        sway: Math.random() * Math.PI * 2,
        warm: 18 + Math.random() * 30,
      });
    }

    function frame(now) {
      if (!running) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      motes.forEach(function (m) {
        m.y -= m.rise;
        if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        var x = (m.x + Math.sin(now / 1600 + m.sway) * 0.012) * canvas.width;
        var y = m.y * canvas.height;
        var glow = ctx.createRadialGradient(x, y, 0, x, y, m.r * 5);
        glow.addColorStop(0, 'hsla(' + m.warm + ', 100%, 68%, 0.9)');
        glow.addColorStop(1, 'hsla(' + m.warm + ', 100%, 50%, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, m.r * 5, 0, Math.PI * 2);
        ctx.fill();
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      stop: function stop() {
        running = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
      },
    };
  };

  // A combat number that floats up from an element and fades: -3 in red, +6 in green.
  EF.floatText = function floatText(anchorEl, text, kind) {
    if (!anchorEl) return;
    var rect = anchorEl.getBoundingClientRect();
    var el = document.createElement('div');
    el.className = 'float-text float-' + (kind || 'damage');
    el.textContent = text;
    el.style.left = (rect.left + rect.width / 2) + 'px';
    el.style.top = (rect.top + rect.height / 3) + 'px';
    document.body.appendChild(el);
    window.setTimeout(function () { el.remove(); }, 1150);
  };

  // A quick screen shake on the table when a hero takes a heavy hit.
  EF.shakeTable = function shakeTable(el) {
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth; // restart the animation
    el.classList.add('shake');
  };
})();
