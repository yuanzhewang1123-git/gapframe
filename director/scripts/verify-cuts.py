"""Verify the actual output of check-cuts.cjs with an independent decoder."""
import importlib.util
import json
import os
from fractions import Fraction
from pathlib import Path

import numpy as np


here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('verify_media', here / 'verify-media.py')
media = importlib.util.module_from_spec(spec)
spec.loader.exec_module(media)


def strip(path):
    # Ignore burnt captions and the editor's source tag. We want the actual action.
    video, _ = media.decode(
        path, '-map', '0:v:0', '-vf', 'scale=96:54:flags=area,format=gray',
        '-fps_mode', 'passthrough', '-f', 'rawvideo'
    )
    return np.frombuffer(video, dtype=np.uint8).reshape(-1, 54, 96)[:, 10:41].astype(np.float32)


def samples(path):
    data, _ = media.decode(path, '-map', '0:a:0', '-ac', '1', '-ar', '48000',
                           '-c:a', 'pcm_f32le', '-f', 'f32le')
    return np.frombuffer(data, dtype='<f4')


def music_offset(original, rendered, source, dest):
    # Compare high-frequency transients as well as the engine tone.
    radius, length = 4096, 4800
    ref = np.diff(original[source:source + length]).astype(np.float64)
    got = np.diff(rendered[dest-radius:dest+length+radius]).astype(np.float64)
    norm = np.sqrt((ref @ ref) * np.convolve(got*got, np.ones(len(ref)), 'valid'))
    scores = np.correlate(got, ref, 'valid') / np.maximum(norm, 1e-12)
    i = int(np.argmax(scores))
    return i-radius, float(scores[i])


def check(folder):
    movie, source = folder / 'film.mp4', here.parent.parent / 'media/films/Race-34s.mp4'
    seconds = Fraction(37, 2)
    summary = media.check_video(movie, (1920, 1080), seconds, 'aac')
    padding = media.track_lengths(movie.read_bytes(), seconds, 'aac')
    result_sound, audio = media.check_audio(movie, seconds, padding)
    summary.update(audio)
    summary.update(media.check_subtitles(folder/'film.srt', seconds))
    edit = json.loads((folder/'timeline.json').read_text(encoding='utf8'))
    assert edit['frames'] == 444
    recorded, result = strip(source), strip(movie)
    source_sound = samples(source)
    for old, new, count in [(144, 0, 192), (336, 372, 72)]:
        diff = np.abs(recorded[old+5:old+count-5] - result[new+5:new+count-5]).mean(axis=(1, 2))
        print('Frame', new, 'through', new+count-1, 'mean luma difference', round(float(diff.mean()), 3))
        assert diff.mean() < 4 and diff.max() < 11, 'recording cut shifted or replaced'
        for offset in (18000, 2000*count-30000):
            shift, similarity = music_offset(source_sound, result_sound, old*2000+offset, new*2000+offset)
            print('Sound sample offset', shift, 'correlation', round(similarity, 4))
            assert abs(shift) <= 4 and similarity > 0.65, 'recorded sound has drifted'
    assert np.abs(recorded[336:408] - result[192:264]).mean() > 7, 'no inserted explanation'
    print('PASS source video, inserted animation, original audio, AAC duration and SRT', summary)


if __name__ == '__main__':
    check(Path(os.environ.get('PROOF', 'tmp/footage')))
