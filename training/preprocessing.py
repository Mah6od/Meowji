"""Meowji audio preprocessing. NumPy only, so every step can be ported to JavaScript."""
import numpy as np

CONFIG = {
    "version": "1.0",
    "sample_rate": 8000,
    "duration_s": 3.0,
    "num_samples": 24000,
    "resampler": {"type": "hann_windowed_sinc", "zero_crossings": 16, "rolloff": 0.95},
    "segmentation": "longer: earliest window of num_samples with maximum energy; "
                    "shorter: zero-pad, left = floor(missing / 2)",
    "dc_removal": "subtract mean of the segment before padding",
    "normalization": "divide the segment by its peak absolute value",
    "silence_peak_threshold": 1e-4,
    "n_fft": 512,
    "hop_length": 128,
    "window": "periodic_hann",
    "center_padding": False,
    "spectrum": "power",
    "n_mels": 64,
    "fmin": 50.0,
    "fmax": 4000.0,
    "mel_scale": "htk",
    "mel_filter_norm": None,
    "log": "10*log10(max(mel_power, 1e-10))",
    "amin": 1e-10,
    "top_db": 80.0,
    "scaling": "(max(db - max_db, -top_db) + top_db) / top_db",
    "input_shape": [1, 64, 184, 1],
    "input_layout": "batch, mel (low to high), time, channel",
    "dtype": "float32",
}


def to_mono(audio):
    """audio: (samples,) or (samples, channels)."""
    audio = np.asarray(audio, dtype=np.float64)
    return audio if audio.ndim == 1 else audio.mean(axis=1)


def resample(x, source_rate, target_rate=CONFIG["sample_rate"]):
    if source_rate == target_rate:
        return x
    zeros = CONFIG["resampler"]["zero_crossings"]
    cutoff = min(1.0, target_rate / source_rate) * CONFIG["resampler"]["rolloff"]
    half_width = zeros / cutoff                       # in input samples
    length = (len(x) * target_rate) // source_rate
    t = np.arange(length) * source_rate / target_rate
    first = np.ceil(t - half_width).astype(np.int64)
    out = np.zeros(length)
    for offset in range(int(2 * half_width) + 1):
        k = first + offset
        d = t - k
        valid = (k >= 0) & (k < len(x)) & (np.abs(d) <= half_width)
        h = cutoff * np.sinc(cutoff * d[valid]) * (0.5 + 0.5 * np.cos(np.pi * d[valid] / half_width))
        out[valid] += x[k[valid]] * h
    return out


def fix_length(x):
    n = CONFIG["num_samples"]
    if len(x) > n:
        energy = np.concatenate([[0.0], np.cumsum(x ** 2)])
        start = int(np.argmax(energy[n:] - energy[:-n]))
        x = x[start:start + n]
    x = x - x.mean()
    peak = np.abs(x).max()
    if peak < CONFIG["silence_peak_threshold"]:
        raise ValueError("Audio is silent or too quiet to analyse.")
    x = x / peak
    left = (n - len(x)) // 2
    return np.pad(x, (left, n - len(x) - left))


def hz_to_mel(f):
    return 2595.0 * np.log10(1.0 + np.asarray(f) / 700.0)


def mel_to_hz(m):
    return 700.0 * (10.0 ** (np.asarray(m) / 2595.0) - 1.0)


def mel_filterbank():
    """Triangular filters, shape (n_mels, n_fft // 2 + 1)."""
    c = CONFIG
    edges = mel_to_hz(np.linspace(hz_to_mel(c["fmin"]), hz_to_mel(c["fmax"]), c["n_mels"] + 2))
    freqs = np.arange(c["n_fft"] // 2 + 1) * c["sample_rate"] / c["n_fft"]
    lower, centre, upper = edges[:-2, None], edges[1:-1, None], edges[2:, None]
    rising = (freqs - lower) / (centre - lower)
    falling = (upper - freqs) / (upper - centre)
    return np.maximum(0.0, np.minimum(rising, falling))


def log_mel(segment):
    c = CONFIG
    window = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(c["n_fft"]) / c["n_fft"])
    starts = range(0, len(segment) - c["n_fft"] + 1, c["hop_length"])
    frames = np.stack([segment[s:s + c["n_fft"]] for s in starts])
    power = np.abs(np.fft.rfft(frames * window, axis=1)) ** 2
    mel = mel_filterbank() @ power.T
    db = 10.0 * np.log10(np.maximum(mel, c["amin"]))
    return (np.maximum(db - db.max(), -c["top_db"]) + c["top_db"]) / c["top_db"]


def preprocess(audio, source_rate):
    """Raw audio -> model input tensor of shape CONFIG['input_shape']."""
    segment = fix_length(resample(to_mono(audio), source_rate))
    return log_mel(segment).astype(np.float32)[None, :, :, None]
