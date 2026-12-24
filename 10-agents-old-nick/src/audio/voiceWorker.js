import { speak, VOICE_RATE } from './voice.js';
onmessage = e => { const { id, text, mood } = e.data; let pcm; try { pcm = speak(text, mood); } catch (err) { console.warn('[voice]', err); pcm = new Float32Array(2400); } postMessage({ id, pcm, rate: VOICE_RATE }, [pcm.buffer]); };
