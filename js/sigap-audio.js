// One instance per staff tab. Menu navigation never destroys this context.
export function createAlarm(onState) {
    let ctx, speech, speechTimer, repeat, next = 0, lastGood = -Infinity;
    let ids = new Set(), nodes = [], closed = false;
    const synth = window.speechSynthesis;
    function silence() {
        clearTimeout(speechTimer);
        for (const node of nodes) {
            try { node.stop(); } catch {}
        }
        nodes = [];
        if (speech) {
            speech.onend = speech.onerror = null;
            speech = null;
            synth.cancel();
        }
    }
    function announce() {
        if (!ids.size || !synth || closed) return;
        try {
            const voice = new SpeechSynthesisUtterance(
                "Perhatian, terdapat laporan darurat dari warga. Segera periksa SIGAP."
            );
            voice.lang = "id-ID";
            const available = synth.getVoices();
            const local = available.filter(v => /^id([-_]|$)/i.test(v.lang));
            if (available.length && !local.length) return;
            if (local.length) voice.voice = local.find(v => /gadis|indah|female/i.test(v.name)) || local[0];
            voice.onend = voice.onerror = () => { if (speech === voice) speech = null; };
            speech = voice;
            synth.speak(voice);
        } catch { speech = null; }
    }
    function check() {
        clearTimeout(repeat);
        if (closed || !ids.size || ctx?.state !== "running") return;
        const now = performance.now();
        if (now < next) {
            repeat = setTimeout(check, next - now);
            return;
        }
        // Allow one missed poll, but never repeat indefinitely on stale status.
        if (now - lastGood > 20000) return;
        silence();
        next = now + 15000;
        for (let i = 0; i < 6; i++) {
            const t = ctx.currentTime + 0.02 + i * 0.5;
            const tone = ctx.createOscillator(), gain = ctx.createGain();
            tone.frequency.value = i % 2 ? 660 : 880;
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.12, t + 0.03);
            gain.gain.setValueAtTime(0.12, t + 0.41);
            gain.gain.linearRampToValueAtTime(0, t + 0.48);
            tone.connect(gain);
            gain.connect(ctx.destination);
            tone.start(t);
            tone.stop(t + 0.49);
            nodes.push(tone);
            tone.onended = () => { nodes = nodes.filter(n => n !== tone); };
        }
        speechTimer = setTimeout(announce, 3100);
        repeat = setTimeout(check, 15000);
    }
    function unlock() {
        if (closed || ctx?.state === "running") return;
        try {
            if (!ctx) {
                const Context = window.AudioContext || window.webkitAudioContext;
                ctx = new Context();
                ctx.onstatechange = () => { onState(); check(); };
            }
            if (ctx.state !== "running") ctx.resume().then(() => { onState(); check(); }).catch(onState);
            else check();
        } catch { onState(); }
    }
    function update(rows) {
        const fresh = rows.some(row => !ids.has(row.id));
        lastGood = performance.now();
        ids = new Set(rows.map(row => row.id));
        if (!ids.size) {
            clearTimeout(repeat);
            next = 0;
            silence();
        } else {
            // A second report must not cut off a warning already in progress.
            if (fresh && !speech && !nodes.length) next = 0;
            check();
        }
    }
    return { unlock, update, ready: () => ctx?.state === "running",
        close() {
            closed = true;
            update([]);
            if (ctx) { ctx.onstatechange = null; ctx.close().catch(() => {}); }
        }
    };
}
