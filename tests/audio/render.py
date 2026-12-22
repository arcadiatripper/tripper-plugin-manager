"""One Windows VST3 instance per process. Generate all input locally. No audio device or UI."""
import json
import os
import sys
from pathlib import Path

if os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted" or sys.platform != "win32":
    raise SystemExit("This test requires a disposable hosted Windows VM.")

import numpy as np
from pedalboard import load_plugin

module = Path(sys.argv[1]).resolve(strict=True)
if not module.is_relative_to(Path(os.environ["RUNNER_TEMP"]).resolve()) or module.suffix.lower() != ".vst3":
    raise ValueError("Expected the staged VST3")
instance = load_plugin(str(module))
instrument = instance.is_instrument
runs = []
for rate, block in [(44100, 64), (48000, 512), (96000, 127)]:
    if instrument:
        notes = [(bytes([0x90, key, 96]), start) for key, start in [(36, 0.05), (60, 0.24), (67, 0.41)]]
        notes += [(bytes([0x80, key, 0]), stop) for key, stop in [(36, 0.50), (60, 0.70), (67, 0.76)]]
        result = instance.process(notes, duration=1.0, sample_rate=rate, num_channels=2, buffer_size=block, reset=True)
        delta = None
    else:
        t = np.arange(rate, dtype=np.float32) / rate
        signal = np.stack([0.18*np.sin(2*np.pi*freq*t) for freq in (220, 331)]).astype(np.float32)
        signal[:, rate//2:] = 0
        # A sub-ceiling signal passes straight through a default clipper. Exercise
        # the clipping curve with an in-memory pulse, never routed to a device.
        signal[:, rate//5] = 1.7 if module.stem.lower() == "peakeater" else 0.89
        original = signal.copy()
        result = instance.process(signal, sample_rate=rate, buffer_size=block, reset=True)
        delta = float(np.max(np.abs(result-original[:, :result.shape[-1]]))) if result.size else 0
    if not result.size or not np.isfinite(result).all():
        raise ValueError("empty or non-finite audio")
    peak = float(np.max(np.abs(result)))
    if peak > 32:
        raise ValueError("unexpected peak")
    if peak < 1e-7 and module.stem.lower() != "flipper":
        raise ValueError("unexpected silence")
    runs.append({"hz":rate, "block":block, "channels":len(result), "frames":result.shape[-1],
                 "peak":round(peak, 7), "delta":None if delta is None else round(delta, 7)})
print("AUDIO_RESULT " + json.dumps({"kind":"instrument" if instrument else "effect", "runs":runs}), flush=True)
del instance
